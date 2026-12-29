# PermitControl · PC-01

Local TypeScript identity and authorisation module for PermitControl and Permit Portal. This branch contains the access boundary, PostgreSQL schema and synthetic integration tests. No public routes, provider credentials, permit issuance, exports or live migrations are included.

## Reproduce the checks

Use Node 24, npm, Bash and Docker with access to the postgres:16 image.

```sh
npm ci
npm run typecheck
npm test
```

The test runner starts a disposable PostgreSQL cluster on a random loopback port, creates distinct owner and service logins, verifies empty rollback and reapplies the migration. It uses generated staff signing keys and an in-memory delivery adapter. It stops the container on exit. Never run the inner test file against a shared database.

## Integration contract

Construct identity({pool, keys, deliver}) from src/identity.ts in the trusted service. Supply the restricted runtime pool and a server-controlled issuer-to-key-resolver map. Resolve the lowercase hostname at a trusted ingress. Pass canonical lowercase UUIDs for site and branch. Ignore untrusted forwarded headers and reject conflicting tenant selectors. Require a provider contract for signed RS256 at+jwt access tokens with one configured audience, subject, issuance, expiry and MFA attestation in amr. Tokens older than five minutes fail. The provider performs MFA. The service verifies the assertion and rechecks active grants on every operation.

|Server-selected action|Required grant|Additional checks|
|---|---|---|
|review|assessor|Active record assignment|
|decide, issue|approver|Assignment and different holder|
|assist|agent|Assignment with consent reference|
|configure|administrator|No implied record access|
|validate|validator|No implied record access|
|audit|auditor|No implied record access|

Call staff(scope, bearer, action, recordOrNull, work) with a fixed route action and trusted handler. Use the same canonical person ID for staff and holder where applicable. Never accept a caller-supplied role, handler, SQL or actor. Recheck actual consent before assigning an agent. Sensitive overrides, bulk exports, machine integrations and delegated grant administration are outside this module and have no action here.

Call challenge(scope, reference) with a provisioned reference. The delivery adapter receives only the tenant, verified contact handle and opaque secret. Queue privately, never log secrets, and return a uniform public acknowledgement independent of delivery, eligibility or account existence. Rate-limit at ingress in addition to the one-minute record cooldown. Redeem via redeem(scope, secret) once within five minutes. Store the returned 15-minute opaque session in a Secure, HttpOnly, SameSite cookie over TLS with CSRF protection. Call applicant(scope, session, record, read) for that record only. Call logout(scope, session) to revoke. Never infer additional records from contact details. A changed binding invalidates issued tokens. Only token digests are stored. Do not enable sensitive changes until step-up and assisted recovery are implemented.

The work and read callbacks execute on the scoped transaction. They are trusted application code. Restrict queries to the authorised record, project only permitted fields and never expose the database client or change its context. Future domain tables need separate record-level controls. Commit domain audit facts and outbox entries on this same connection. A thrown error rolls back the transaction. Ordinary in-scope access denials commit a minimal access event before raising AccessDenied. Invalid hosts or scopes have no trusted audit partition. Count these separately at ingress without identifiers. Translate operational failures separately from access denial.

## Database boundary and rollback

Migration 001 requires a dedicated database and a privileged migration owner with permission to create the cluster role pc_runtime. Review role naming before any shared installation. Use a distinct non-owner service login with only pc_runtime membership, no BYPASSRLS and no ownership or DDL rights. Tenant, site and branch are transaction-local. RLS protects against unscoped queries in the trusted service. Arbitrary SQL access to the service login would allow changing its context. Never distribute this credential to clients.

Only administrative provisioning populates trusted organisations, sites, branches, identities, grants, bindings and assignments. Audit is append-only for the runtime. A database owner remains privileged. External audit retention, privileged provisioning logs, revocation operations, expiry cleanup and recovery need commissioning before live intake. No legal retention period is presumed.

The rollback script refuses a populated installation. If populated, disable entry points, preserve records and audit, and use a reviewed forward correction or restored isolated copy. No down migration automatically deletes customer history.

## Acceptance scope

PC-01 covers the identity portion of AC-04, TEN-01 and PRIV-01. The tests exercise isolated tenants with matching IDs, sibling branches, grant expiry, role and assignment checks, self-approval denial, concurrent single-use redemption, session revocation, audit write restrictions and rollback. Evidence URLs, HTTP behaviour, real identity provider and delivery integration, field clients and full workflow acceptance remain downstream checks.
