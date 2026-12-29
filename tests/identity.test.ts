import { before, after, test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { generateKeyPair, SignJWT } from "jose";
import { Pool } from "pg";
import { identity, AccessDenied } from "../src/identity.ts";

assert.match(process.env.PC_DISPOSABLE ?? "", /^pc01-test-\d+$/);
const admin = new Pool();
const servicePassword = randomUUID();
const pool = new Pool({ user: "service", password: servicePassword, max: 2 });
const site = randomUUID(),
  branch = randomUUID(),
  record = randomUUID(),
  other = randomUUID();
const holder = randomUUID(),
  actor = randomUUID();
const a = { host: "a.example", site, branch },
  b = { ...a, host: "b.example" };
const tenA = randomUUID(),
  tenB = randomUUID();
const issuer = "https://issuer.example";
const pair = await generateKeyPair("RS256");
const sent: string[] = [];
const service = identity({
  pool,
  keys: new Map([[issuer, async () => pair.publicKey]]),
  deliver: async (tenant, handle, secret) => {
    assert.equal(tenant, tenA);
    assert.equal(handle, "destination-A");
    sent.push(secret);
  },
});
const jwt = (aud = "a.example", amr = ["mfa"], expires = "4m") =>
  new SignJWT({ amr, role: "administrator" })
    .setProtectedHeader({ alg: "RS256", typ: "at+jwt" })
    .setIssuer(issuer)
    .setAudience(aud)
    .setSubject("staff")
    .setIssuedAt()
    .setExpirationTime(expires)
    .sign(pair.privateKey);
const yes = async () => true;
const migrate = await readFile("migrations/001_identity.sql", "utf8");
const rollback = await readFile("migrations/001_rollback.sql", "utf8");
before(async () => {
  await admin.query(migrate);
  await admin.query(rollback);
  await admin.query(migrate);
  await admin.query(
    "CREATE ROLE service LOGIN IN ROLE pc_runtime PASSWORD '" +
      servicePassword +
      "'",
  );
  for (const [tenant, host] of [
    [tenA, a.host],
    [tenB, b.host],
  ] as const) {
    await admin.query("INSERT INTO pc.organisations VALUES ($1,$2,$3,$2)", [
      tenant,
      host,
      issuer,
    ]);
    await admin.query(
      "INSERT INTO pc.sites VALUES ($1,$2,'Australia/Melbourne')",
      [tenant, site],
    );
    await admin.query("INSERT INTO pc.branches VALUES ($1,$2,$3)", [
      tenant,
      site,
      branch,
    ]);
    for (const id of [record, other])
      await admin.query(
        "INSERT INTO pc.bindings VALUES ($1,$2,$3,$4,$5,$6,$7)",
        [
          tenant,
          site,
          branch,
          id,
          holder,
          id === record ? "A-014" : "A-015",
          tenant === tenA ? "destination-A" : "destination-B",
        ],
      );
    await admin.query("INSERT INTO pc.staff VALUES ($1,$2,'staff')", [
      tenant,
      actor,
    ]);
    await admin.query(
      "INSERT INTO pc.grants(tenant,site,branch,actor,role,expires) VALUES ($1,$2,$3,$4,'assessor',now()+interval '1 hour')",
      [tenant, site, branch, actor],
    );
    await admin.query(
      "INSERT INTO pc.assignments VALUES ($1,$2,$3,$4,$5,'assessor',now()+interval '1 hour')",
      [tenant, site, branch, record, actor],
    );
  }
});
after(async () => {
  await pool.end();
  await admin.end();
});

test("MFA, expiry, audience and current grant required even when token claims admin", async () => {
  for (const bearer of [
    "invalid",
    await jwt("a.example", []),
    await jwt("a.example", ["mfa"], "-1s"),
    await jwt("b.example"),
  ])
    await assert.rejects(
      service.staff(a, bearer, "review", record, yes),
      AccessDenied,
    );
  const bearer = await jwt();
  for (const action of [
    "issue",
    "decide",
    "assist",
    "validate",
    "audit",
    "configure",
    "toString",
    "",
  ])
    await assert.rejects(
      service.staff(a, bearer, action, null, yes),
      AccessDenied,
    );
  for (const scope of [
    b,
    { ...a, host: "unknown.example" },
    { ...a, site: randomUUID() },
    { ...a, branch: randomUUID() },
  ])
    await assert.rejects(
      service.staff(scope, bearer, "review", record, yes),
      AccessDenied,
    );
  await assert.rejects(
    service.staff(a, bearer, "review", other, yes),
    AccessDenied,
  );
  assert.equal(await service.staff(a, bearer, "review", record, yes), true);
});

test("tenant filtering on reused connections, including identical record and branch IDs", async () => {
  const [ta, tb] = await Promise.all([jwt(), jwt(b.host)]);
  await Promise.all(
    Array.from({ length: 12 }, async (_, i) => {
      const [s, t, tenant] =
        i % 2 ? ([a, ta, tenA] as const) : ([b, tb, tenB] as const);
      await service.staff(s, t, "review", record, async (db, p) => {
        assert.equal(p.tenant, tenant);
        assert.deepEqual(
          (await db.query("SELECT DISTINCT tenant FROM pc.bindings")).rows,
          [{ tenant }],
        );
      });
    }),
  );
  assert.equal((await pool.query("SELECT * FROM pc.bindings")).rowCount, 0);
});

test("same tenant sibling branch is filtered even for unqualified queries", async () => {
  const sibling = randomUUID();
  await admin.query("INSERT INTO pc.branches VALUES ($1,$2,$3)", [
    tenA,
    site,
    sibling,
  ]);
  await service.staff(a, await jwt(), "review", record, async (db) => {
    assert.deepEqual((await db.query("SELECT branch FROM pc.branches")).rows, [
      { branch },
    ]);
  });
  await assert.rejects(
    service.staff(
      { ...a, branch: sibling },
      await jwt(),
      "review",
      record,
      yes,
    ),
    AccessDenied,
  );
});

test("one-time challenge, cooldown and accountless record-only session", async () => {
  await service.challenge(a, "unknown");
  assert.equal(sent.length, 0);
  await Promise.all([
    service.challenge(a, "A-014"),
    service.challenge(a, "A-014"),
  ]);
  assert.equal(sent.length, 1);
  const secret = sent[0]!;
  await assert.rejects(service.redeem(b, secret), AccessDenied);
  const results = await Promise.allSettled([
    service.redeem(a, secret),
    service.redeem(a, secret),
  ]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  const session = results.find((r) => r.status === "fulfilled")!.value;
  await assert.rejects(service.applicant(a, secret, record, yes), AccessDenied);
  await assert.rejects(
    service.applicant(b, session, record, yes),
    AccessDenied,
  );
  await assert.rejects(service.applicant(a, session, other, yes), AccessDenied);
  assert.equal(
    await service.applicant(a, session, record, async (_, p) => p.actor),
    holder,
  );
  await service.logout(a, session);
  await assert.rejects(
    service.applicant(a, session, record, yes),
    AccessDenied,
  );
  assert.ok(
    !JSON.stringify(
      (await admin.query("SELECT * FROM pc.audit")).rows,
    ).includes(secret),
  );
});

test("binding change invalidates access and expired challenge fails", async () => {
  await service.challenge(a, "A-015");
  const s = await service.redeem(a, sent.at(-1)!);
  await admin.query(
    "UPDATE pc.bindings SET contact_handle='changed' WHERE record=$1 AND tenant=$2",
    [other, tenA],
  );
  await assert.rejects(service.applicant(a, s, other, yes), AccessDenied);
  await admin.query(
    "UPDATE pc.bindings SET contact_handle='destination-A' WHERE record=$1 AND tenant=$2",
    [other, tenA],
  );
  await assert.rejects(service.applicant(a, s, other, yes), AccessDenied);
  await admin.query(
    "UPDATE pc.tokens SET created=now()-interval '2 minutes' WHERE record=$1",
    [record],
  );
  await service.challenge(a, "A-014");
  await admin.query("UPDATE pc.tokens SET expires=now()-interval '1 minute'");
  await assert.rejects(service.redeem(a, sent.at(-1)!), AccessDenied);
});

test("audit is append-only for runtime and accepted work rolls back atomically", async () => {
  const bearer = await jwt();
  for (const sql of [
    "DELETE FROM pc.audit",
    "UPDATE pc.audit SET action=action",
    "TRUNCATE pc.audit",
  ])
    await assert.rejects(pool.query(sql), { code: "42501" });
  const count = async () =>
    Number(
      (
        await admin.query(
          "SELECT count(*) FROM pc.audit WHERE reason='allowed'",
        )
      ).rows[0].count,
    );
  const n = await count();
  await assert.rejects(
    service.staff(a, bearer, "review", record, async () => {
      throw Error("rollback");
    }),
    /rollback/,
  );
  assert.equal(await count(), n);
  assert.ok(
    (await admin.query("SELECT * FROM pc.audit WHERE reason='denied'"))
      .rowCount,
  );
});

test("assignment, self-approval, expiry and revocation checked at use", async () => {
  const bearer = await jwt();
  await admin.query(
    "UPDATE pc.bindings SET holder=$1 WHERE tenant=$2 AND record=$3",
    [actor, tenA, record],
  );
  await admin.query(
    "INSERT INTO pc.grants(tenant,site,branch,actor,role,expires) VALUES ($1,$2,$3,$4,'approver',now()+interval '1 hour')",
    [tenA, site, branch, actor],
  );
  await admin.query(
    "INSERT INTO pc.assignments VALUES ($1,$2,$3,$4,$5,'approver',now()+interval '1 hour')",
    [tenA, site, branch, record, actor],
  );
  await assert.rejects(
    service.staff(a, bearer, "issue", record, yes),
    AccessDenied,
  );
  await admin.query("UPDATE pc.grants SET revoked=now() WHERE tenant=$1", [
    tenA,
  ]);
  await assert.rejects(
    service.staff(a, bearer, "review", record, yes),
    AccessDenied,
  );
  await admin.query(
    "UPDATE pc.grants SET starts=now()-interval '2 days',expires=now()-interval '1 day' WHERE tenant=$1",
    [tenB],
  );
  await assert.rejects(
    service.staff(b, await jwt(b.host), "review", record, yes),
    AccessDenied,
  );
});

test("migration rollback refuses populated schema", async () => {
  const db = await admin.connect();
  try {
    await assert.rejects(db.query(rollback), /retention-aware/);
  } finally {
    await db.query("ROLLBACK");
    db.release();
  }
});

test("role matrix permits only the explicitly granted task and assigned record", async () => {
  const bearer = await jwt("b.example");
  await admin.query("UPDATE pc.grants SET revoked=now() WHERE tenant=$1", [
    tenB,
  ]);
  const actions = [
    "review",
    "assist",
    "decide",
    "issue",
    "validate",
    "configure",
    "audit",
  ];
  for (const [role, allowed] of Object.entries({
    assessor: ["review"],
    agent: ["assist"],
    approver: ["decide", "issue"],
    validator: ["validate"],
    administrator: ["configure"],
    auditor: ["audit"],
  })) {
    const args = [tenB, site, branch, actor, role];
    await admin.query(
      "INSERT INTO pc.grants(tenant,site,branch,actor,role,expires) VALUES ($1,$2,$3,$4,$5,now()+interval '1 hour') ON CONFLICT (tenant,site,branch,actor,role) DO UPDATE SET expires=excluded.expires,revoked=NULL",
      args,
    );
    if (["agent", "approver"].includes(role)) {
      await admin.query(
        "INSERT INTO pc.assignments(tenant,site,branch,actor,role,record,expires,consent_ref) VALUES ($1,$2,$3,$4,$5,$6,now()+interval '1 hour',gen_random_uuid())",
        [...args, record],
      );
    }
    for (const action of actions) {
      const target = ["review", "assist", "decide", "issue"].includes(action)
        ? record
        : null;
      const result = service.staff(b, bearer, action, target, yes);
      if (allowed.includes(action)) {
        assert.equal(await result, true);
        if (target)
          await assert.rejects(
            service.staff(b, bearer, action, other, yes),
            AccessDenied,
          );
      } else await assert.rejects(result, AccessDenied);
    }
    await admin.query(
      "UPDATE pc.grants SET revoked=now() WHERE tenant=$1 AND site=$2 AND branch=$3 AND actor=$4 AND role=$5",
      args,
    );
  }
});
