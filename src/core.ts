import type { PoolClient } from "pg";
import type { identity, Scope } from "./identity.ts";

type Staff = { scope: Scope; bearer: string };
type Place = { zone: string; segment: string; side: string };
type Vehicle = { registration: string; jurisdiction: string };
type Policy = Place & { revision: number; from: Date; to: Date };
type Principal = {
  tenant: string;
  site: string;
  branch: string;
  actor: string;
  correlation: string;
};
export class Conflict extends Error {}
function vehicle(input: Vehicle) {
  const registration = input.registration.toUpperCase().replace(/[ -]/g, "");
  const jurisdiction = input.jurisdiction.trim().toUpperCase();
  if (
    !/^[A-Z0-9]{1,24}$/.test(registration) ||
    !/^[A-Z0-9]{1,16}$/.test(jurisdiction)
  )
    return null;
  return { registration, jurisdiction };
}
function scope(p: Principal) {
  return [p.tenant, p.site, p.branch];
}
async function event(db: PoolClient, p: Principal, id: string, kind: string) {
  await db.query(
    "INSERT INTO pc.core_events (tenant,site,branch,actor,correlation,aggregate_id,kind) VALUES ($1,$2,$3,$4,$5,$6,$7)",
    [...scope(p), p.actor, p.correlation, id, kind],
  );
}

// Only the trusted service constructs these commands. No actor or tenant comes from a request body.
export function residential(auth: ReturnType<typeof identity>) {
  function publish({ scope: s, bearer }: Staff, policy: Policy) {
    return auth.staff(s, bearer, "configure", null, async (db, p) => {
      await db.query("SELECT pg_advisory_xact_lock(hashtextextended($1,0))", [
        scope(p).join("/"),
      ]);
      const last = (
        await db.query(
          "SELECT coalesce(max(revision),0) AS revision FROM pc.residential_policy",
        )
      ).rows[0].revision;
      const params = [
        ...scope(p),
        policy.revision,
        policy.zone,
        policy.segment,
        policy.side,
        policy.from,
        policy.to,
      ];
      if (policy.revision <= last) {
        const old = await db.query(
          "SELECT FROM pc.residential_policy WHERE (tenant,site,branch,revision,zone,segment,side,valid_from,valid_to)=($1,$2,$3,$4,$5,$6,$7,$8,$9)",
          params,
        );
        if (!old.rowCount) throw new Conflict("Revision already published");
        return;
      }
      if (policy.revision !== last + 1)
        throw new Conflict("Expected next revision");
      await db.query(
        "INSERT INTO pc.residential_policy(tenant,site,branch,revision,zone,segment,side,valid_from,valid_to) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
        params,
      );
      await event(db, p, p.branch, "policy-published-" + policy.revision);
    });
  }
  function submit(
    s: Scope,
    session: string,
    record: string,
    revision: number,
    input: Vehicle,
  ) {
    return auth.applicant(s, session, record, async (db, p) => {
      const v = vehicle(input);
      if (!v) throw new Conflict("Invalid vehicle");
      const args = [
        ...scope(p),
        record,
        p.actor,
        revision,
        v.registration,
        v.jurisdiction,
      ];
      const written = await db.query(
        `INSERT INTO pc.applications(tenant,site,branch,record,holder,revision,registration,jurisdiction)
     SELECT $1,$2,$3,$4,$5,$6,$7,$8 WHERE $6::integer=(SELECT max(revision) FROM pc.residential_policy)
     ON CONFLICT DO NOTHING RETURNING record`,
        args,
      );
      if (written.rowCount) return event(db, p, record, "submitted");
      const same = await db.query(
        "SELECT FROM pc.applications WHERE (tenant,site,branch,record,holder,revision,registration,jurisdiction)=($1,$2,$3,$4,$5,$6,$7,$8)",
        args,
      );
      if (!same.rowCount)
        throw new Conflict("Submission changed or policy superseded");
    });
  }
  function command(
    staff: Staff,
    record: string,
    action: "review" | "decide" | "issue",
    work: (db: PoolClient, p: Principal) => Promise<string>,
  ) {
    return auth.staff(
      staff.scope,
      staff.bearer,
      action,
      record,
      async (db, p) => {
        const app = await db.query(
          `SELECT FROM pc.applications a JOIN pc.bindings b USING(tenant,site,branch,record,holder)
     WHERE record=$1 AND b.active`,
          [record],
        );
        if (!app.rowCount) throw new Conflict("No matching application");
        return work(db, p);
      },
    );
  }
  // Evidence is an internal assessor attestation, never an applicant-supplied verification flag.
  function assess(
    staff: Staff,
    record: string,
    verifiedEvidence: string | null,
  ) {
    return command(staff, record, "review", async (db, p) => {
      const added = await db.query(
        "INSERT INTO pc.assessments(tenant,site,branch,record,verified_evidence) VALUES ($1,$2,$3,$4,$5) ON CONFLICT DO NOTHING",
        [...scope(p), record, verifiedEvidence],
      );
      if (added.rowCount) await event(db, p, record, "assessed");
      else if (
        !(
          await db.query(
            "SELECT FROM pc.assessments WHERE record=$1 AND verified_evidence IS NOT DISTINCT FROM $2",
            [record, verifiedEvidence],
          )
        ).rowCount
      )
        throw new Conflict("Assessment changed");
      return record;
    });
  }
  function decide(
    staff: Staff,
    record: string,
    approved: boolean,
    reason: string,
  ) {
    return command(staff, record, "decide", async (db, p) => {
      const added = await db.query(
        `INSERT INTO pc.decisions(tenant,site,branch,record,approved,reason,evidence)
     SELECT tenant,site,branch,record,$2,$3,verified_evidence FROM pc.assessments
     WHERE record=$1 AND (NOT $2 OR verified_evidence IS NOT NULL) ON CONFLICT DO NOTHING`,
        [record, approved, reason],
      );
      if (added.rowCount)
        await event(db, p, record, approved ? "approved" : "refused");
      else if (
        !(
          await db.query(
            "SELECT FROM pc.decisions WHERE record=$1 AND approved=$2 AND reason=$3",
            [record, approved, reason],
          )
        ).rowCount
      )
        throw new Conflict("Decision conflicts or assessment missing");
      return record;
    });
  }
  function issue(staff: Staff, record: string) {
    return command(staff, record, "issue", async (db, p) => {
      const created = await db.query(
        `INSERT INTO pc.entitlements(tenant,site,branch,record)
     SELECT tenant,site,branch,record FROM pc.decisions JOIN pc.applications USING(tenant,site,branch,record)
     JOIN pc.residential_policy USING(tenant,site,branch,revision)
     WHERE record=$1 AND approved AND valid_to>clock_timestamp()
     ON CONFLICT DO NOTHING RETURNING id`,
        [record],
      );
      if (created.rowCount) await event(db, p, created.rows[0].id, "issued");
      const id =
        created.rows[0]?.id ??
        (
          await db.query("SELECT id FROM pc.entitlements WHERE record=$1", [
            record,
          ])
        ).rows[0]?.id;
      if (!id) throw new Conflict("No issuable approval");
      return id as string;
    });
  }
  function validate(staff: Staff, context: Partial<Vehicle & Place>, at: Date) {
    return auth.staff(
      staff.scope,
      staff.bearer,
      "validate",
      null,
      async (db) => {
        const v = vehicle({
          registration: context.registration ?? "",
          jurisdiction: context.jurisdiction ?? "",
        });
        if (
          !v ||
          !context.zone?.trim() ||
          !context.segment?.trim() ||
          !context.side?.trim() ||
          !Number.isFinite(at.getTime())
        )
          return { status: "UNKNOWN", reason: "INCOMPLETE_CONTEXT" } as const;
        const configured = await db.query(
          "SELECT FROM pc.residential_policy LIMIT 1",
        );
        if (!configured.rowCount)
          return { status: "UNKNOWN", reason: "NO_NATIVE_POLICY" } as const;
        const match = await db.query(
          `SELECT revision,valid_from,valid_to FROM pc.entitlements
     JOIN pc.applications USING(tenant,site,branch,record) JOIN pc.residential_policy USING(tenant,site,branch,revision)
     WHERE registration=$1 AND jurisdiction=$2 AND zone=$3 AND segment=$4 AND side=$5
       AND issued_at <= $6 AND valid_from <= $6 AND $6 < valid_to ORDER BY revision DESC LIMIT 1`,
          [
            v.registration,
            v.jurisdiction,
            context.zone,
            context.segment,
            context.side,
            at,
          ],
        );
        return match.rowCount
          ? { status: "VALID", reason: "ENTITLEMENT_MATCH", ...match.rows[0] }
          : { status: "NOT_VALID", reason: "NO_MATCH" };
      },
    );
  }
  return { publish, submit, assess, decide, issue, validate };
}
