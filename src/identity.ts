import { createHash, randomBytes, randomUUID } from "node:crypto";
import { jwtVerify, type JWTVerifyGetKey } from "jose";
import type { Pool, PoolClient } from "pg";

export type Scope = { host: string; site: string; branch: string };
type Tenant = { id: string; issuer: string; audience: string };
type Binding = { record: string; holder: string; contact_handle: string };
type Context = {
  db: PoolClient;
  scope: Scope;
  tenant: Tenant;
  correlation: string;
};
type Principal = {
  tenant: string;
  site: string;
  branch: string;
  actor: string;
  correlation: string;
};
type Work<T> = (db: PoolClient, principal: Principal) => Promise<T>;
type Config = {
  pool: Pool;
  // Only operator-provisioned keys. Never construct a URL from a token or request.
  keys: ReadonlyMap<string, JWTVerifyGetKey>;
  deliver: (
    tenant: string,
    contactHandle: string,
    secret: string,
  ) => Promise<void>;
};
const permissions = new Map([
  ["review", "assessor"],
  ["decide", "approver"],
  ["issue", "approver"],
  ["assist", "agent"],
  ["configure", "administrator"],
  ["validate", "validator"],
  ["audit", "auditor"],
]);
const recordActions = new Set(["review", "decide", "issue", "assist"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const digest = (value: string) => createHash("sha256").update(value).digest();
const denied = Symbol("denied");
export class AccessDenied extends Error {
  constructor() {
    super("Access denied");
  }
}

async function log(
  c: Context,
  action: string,
  reason: string,
  actor?: string,
  record?: string,
) {
  await c.db.query(
    `INSERT INTO pc.audit (tenant,site,branch,actor,record,action,reason,correlation)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
    [
      c.tenant.id,
      c.scope.site,
      c.scope.branch,
      actor,
      record,
      action,
      reason,
      c.correlation,
    ],
  );
}

async function mint(c: Context, b: Binding, kind: "challenge" | "session") {
  const value = randomBytes(32).toString("base64url");
  await c.db.query(
    `INSERT INTO pc.tokens (tenant,site,branch,record,holder,contact_handle,kind,digest,expires)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,clock_timestamp()+$9::interval)`,
    [
      c.tenant.id,
      c.scope.site,
      c.scope.branch,
      b.record,
      b.holder,
      b.contact_handle,
      kind,
      digest(value),
      kind === "challenge" ? "5 minutes" : "15 minutes",
    ],
  );
  return value;
}

async function token(
  c: Context,
  secret: string,
  kind: "challenge" | "session",
  record?: string,
) {
  if (!/^[A-Za-z0-9_-]{43}$/.test(secret)) return;
  const args = [
    c.scope.site,
    c.scope.branch,
    digest(secret),
    kind,
    record ?? null,
  ];
  const match = `t.site=$1 AND t.branch=$2 AND t.digest=$3 AND t.kind=$4
    AND ($5::uuid IS NULL OR t.record=$5) AND t.expires>clock_timestamp() AND t.consumed IS NULL
    AND b.active AND (b.tenant,b.site,b.branch,b.record,b.holder,b.contact_handle)
      = (t.tenant,t.site,t.branch,t.record,t.holder,t.contact_handle)`;
  const result = await c.db.query<Binding>(
    kind === "challenge"
      ? "UPDATE pc.tokens t SET consumed=clock_timestamp() FROM pc.bindings b WHERE " +
          match +
          " RETURNING b.record,b.holder,b.contact_handle"
      : "SELECT b.record,b.holder,b.contact_handle FROM pc.tokens t,pc.bindings b WHERE " +
          match,
    args,
  );
  return result.rows[0];
}

export function identity(config: Config) {
  // Scope and operation are supplied by trusted route handlers. Never bind a command from request JSON.
  async function run<T>(
    input: Scope,
    op: (c: Context) => Promise<T>,
  ): Promise<T> {
    const scope = Object.freeze({ ...input });
    if (
      !uuid.test(scope.site) ||
      !uuid.test(scope.branch) ||
      !/^[a-z0-9.-]{1,253}$/.test(scope.host)
    )
      throw new AccessDenied();
    const db = await config.pool.connect();
    let discard = false;
    try {
      await db.query("BEGIN");
      await db.query("SELECT set_config('pc.host',$1,true)", [scope.host]);
      const tenant = (
        await db.query<Tenant>(
          "SELECT id,issuer,audience FROM pc.organisations WHERE host=$1 AND enabled",
          [scope.host],
        )
      ).rows[0];
      if (!tenant) throw new AccessDenied();
      await db.query(
        "SELECT set_config('pc.tenant',$1,true),set_config('pc.site',$2,true),set_config('pc.branch',$3,true)",
        [tenant.id, scope.site, scope.branch],
      );
      const branch = await db.query(
        "SELECT 1 FROM pc.branches b JOIN pc.sites s ON (s.tenant,s.id)=(b.tenant,b.site) WHERE b.site=$1 AND b.branch=$2 AND s.enabled",
        [scope.site, scope.branch],
      );
      if (!branch.rowCount) throw new AccessDenied();
      const result = await op({ db, scope, tenant, correlation: randomUUID() });
      await db.query("COMMIT");
      return result;
    } catch (error) {
      try {
        await db.query("ROLLBACK");
      } catch {
        discard = true;
      }
      throw error;
    } finally {
      db.release(discard);
    }
  }

  async function guard<T>(
    scope: Scope,
    op: (c: Context) => Promise<T | typeof denied>,
  ) {
    const result = await run<T | typeof denied>(scope, op);
    if (result === denied) throw new AccessDenied();
    return result;
  }

  async function staff<T>(
    input: Scope,
    bearer: string,
    action: string,
    record: string | null,
    work: Work<T>,
  ) {
    return guard<T>(input, async (c) => {
      const { tenant, scope, db } = c;
      const reject = async (actor?: string): Promise<typeof denied> => {
        await log(
          c,
          permissions.has(action) ? action : "unknown",
          "denied",
          actor,
        );
        return denied;
      };
      const role = permissions.get(action);
      const keys = config.keys.get(tenant.issuer);
      if (
        !keys ||
        !role ||
        (recordActions.has(action)
          ? !record || !uuid.test(record)
          : record !== null)
      )
        return reject();
      const verified = await jwtVerify(bearer, keys, {
        issuer: tenant.issuer,
        audience: tenant.audience,
        algorithms: ["RS256"],
        typ: "at+jwt",
        requiredClaims: ["sub", "iat", "exp", "amr"],
        maxTokenAge: "5m",
      }).catch(() => null);
      const p = verified?.payload;
      if (
        !p ||
        typeof p.sub !== "string" ||
        !p.sub ||
        p.aud !== tenant.audience ||
        !Array.isArray(p.amr) ||
        !p.amr.includes("mfa")
      )
        return reject();
      const grant = (
        await db.query<{ actor: string }>(
          `SELECT g.actor FROM pc.grants g JOIN pc.staff USING(tenant,actor) WHERE site=$1 AND branch=$2 AND subject=$3 AND role=$4
         AND revoked IS NULL AND starts<=clock_timestamp() AND expires>clock_timestamp()`,
          [scope.site, scope.branch, p.sub, role],
        )
      ).rows[0];
      if (!grant) return reject();
      if (record) {
        const assigned = await db.query(
          `SELECT 1 FROM pc.assignments a JOIN pc.bindings b USING(tenant,site,branch,record)
           WHERE a.site=$1 AND a.branch=$2 AND a.record=$3 AND a.actor=$4 AND a.role=$5
           AND a.expires>clock_timestamp() AND b.active
           AND (a.role<>'approver' OR b.holder<>a.actor)`,
          [scope.site, scope.branch, record, grant.actor, role],
        );
        if (!assigned.rowCount) return reject(grant.actor);
      }
      await log(c, action, "allowed", grant.actor, record ?? undefined);
      return work(db, {
        tenant: tenant.id,
        site: scope.site,
        branch: scope.branch,
        actor: grant.actor,
        correlation: c.correlation,
      });
    });
  }

  async function challenge(scope: Scope, reference: string) {
    const job = await run(scope, async (c) => {
      const { site, branch } = c.scope;
      const b = (
        await c.db.query<Binding>(
          "SELECT record,holder,contact_handle FROM pc.bindings WHERE site=$1 AND branch=$2 AND reference=$3 AND active",
          [site, branch, reference],
        )
      ).rows[0];
      if (!b) {
        await log(c, "challenge", "ignored");
        return;
      }
      await c.db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        c.tenant.id + b.record,
      ]);
      const recent = await c.db.query(
        "SELECT 1 FROM pc.tokens WHERE record=$1 AND kind='challenge' AND created>clock_timestamp()-interval '1 minute'",
        [b.record],
      );
      if (recent.rowCount) {
        await log(c, "challenge", "limited");
        return;
      }
      const secret = await mint(c, b, "challenge");
      await log(c, "challenge", "created", b.holder, b.record);
      return { tenant: c.tenant.id, handle: b.contact_handle, secret };
    });
    if (job) await config.deliver(job.tenant, job.handle, job.secret);
  }

  async function redeem(scope: Scope, secret: string) {
    return guard<string>(scope, async (c) => {
      const b = await token(c, secret, "challenge");
      if (!b) {
        await log(c, "redeem", "denied");
        return denied;
      }
      await log(c, "redeem", "verified", b.holder, b.record);
      return mint(c, b, "session");
    });
  }

  async function applicant<T>(
    scope: Scope,
    secret: string,
    record: string,
    read: Work<T>,
  ) {
    return guard<T>(scope, async (c) => {
      const b =
        uuid.test(record) && (await token(c, secret, "session", record));
      if (!b) {
        await log(c, "view", "denied");
        return denied;
      }
      await log(c, "view", "allowed", b.holder, b.record);
      return read(c.db, {
        tenant: c.tenant.id,
        site: c.scope.site,
        branch: c.scope.branch,
        actor: b.holder,
        correlation: c.correlation,
      });
    });
  }

  async function logout(scope: Scope, secret: string) {
    await run(scope, async (c) => {
      await c.db.query(
        "UPDATE pc.tokens SET consumed=clock_timestamp() WHERE digest=$1 AND site=$2 AND branch=$3 AND kind='session' AND consumed IS NULL",
        [digest(secret), c.scope.site, c.scope.branch],
      );
      await log(c, "logout", "completed");
    });
  }
  return { staff, challenge, redeem, applicant, logout };
}
