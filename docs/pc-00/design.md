# PC-00 • Proposed architecture and operating decisions

**Decision status — pending owner review.** The 25 December roadmap sets the order. The 22 December pack supplies additional compatibility, assisted service and release gates. Decisions D01–D12 remain open in decisions.csv. Working names carry no brand commitment.

## ADR 01 · One writer per authority

Use CivicMAPS/permitcontrol for a modular TypeScript application with two web entry points, a server and one PostgreSQL database. Keep public and staff routes, sessions and permissions separate. Use licensed shared design tokens where approved. Avoid shared runtime dependencies on sibling apps. Standalone includes manual staff validation and scoped export. Suite mode uses the provisioned Public Portal host and WF-S18 as clients of the same commands. Rebuild remains responsible for branch context and optional dispatch.

Per tenant, type and effective period, bind one native writer or approved external authority. Where externally owned, keep a versioned read projection and annotations only. On conflict, quarantine and return UNKNOWN. Before switching, compare in shadow, drain outstanding writes, reconcile references and lock the old writer. Rollback requires reconciling post-switch events before enabling any former writer. Never write entitlements directly from WF-S18, a handset, an observation or an import preview.

Geography owns signed segment, side, bay and sign revisions. The permit core owns policy, eligibility, applications and native entitlements. An authorisation reader may compose permits, reservations and paid sessions. PlateWatch owns observations, verification and drafts. Case management owns notice, service, review and recovery. State offence rules and lawful council activations remain separate. No cross-product SQL.

## ADR 02 · Identity and access

Resolve tenant from a provisioned host and authenticated context. Reject unknown hosts and conflicting client IDs. For My Permits use a short verified session following a reference and verified-contact challenge, consistent with the Rebuild accountless ADR. Scope to proven records. Never aggregate by plate or email alone. Step up for sensitive changes and provide assisted recovery without a smartphone. Persistent accounts require a new ADR. Staff require MFA and current scoped grants. No legacy token or roster fallback for permit commands.

|Actor|Permitted scope|Explicit boundary|
|---|---|---|
|Applicant|Own draft, evidence, submission, reply, withdrawal, status and permitted changes|No staff notes or other holders|
|Assisted agent|Recorded consent, verified subject, same policy and commands|No implicit approval or impersonation|
|Assessor|Assigned queue, evidence, information request, recommendation|No issuance|
|Approver|Scoped decision with reasons and separate issue command|No self-approval, no policy edits|
|Tenant administrator|Sites, role grants, type and policy drafts, simulation and publication under delegated authority|No default document access or decisions|
|Validator|Verified context, minimum decision receipt|No application search or unrestricted export|
|Auditor|Read redacted history within mandate|No operational edits|
|Integration|Explicit site, purpose and API scopes only|Export separately granted and audited|

Deny by default. Recheck tenant, branch, record relationship, task and grant expiry on each operation including queued actions. Require independent approval for sensitive overrides and bulk export. Retain reason, actor, delegated subject and effective interval. Revoke sessions and access on offboarding.

## ADR 03 · Domain and time

```text
Organisation ─┬─< Site ─< Zone ─< Segment / side / bay revision
              ├─< Permit type ─< Policy revision ─< Fee schedule
              ├─< Holder ─< Application ─< Evidence reference
              │                    └─< Decision
              └─< Entitlement ─┬─< Scope assignment >─ Zone
                               ├─< Vehicle binding >─ Vehicle
                               └─< Effective status history
Application ── optional payment ledger / capacity hold
Every accepted command ── audit entry + transactional outbox event
```

Use composite tenant foreign keys and scoped uniqueness. Keep stable entitlement ID separate from display reference, source reference, vehicle and application. Store jurisdiction plus normalised registration, optional vehicle details null. Preserve issuing scope, accepted areas, dated exceptions and precedence. Attach immutable eligibility, fee, evidence, quantity, privilege, renewal and approval revisions. Record occurrence, effective and recording times in UTC with the site IANA timezone. Use half-open intervals [start,end). Convert inclusive local date ends to next local midnight before any separately approved grace. Preserve corrections as new versions and support replay as known at the original check.

```text
Draft → Submitted → Assessing ⇄ Information required
                         ├→ Refused
                         └→ Approved → issue gate
Any undecided application → Withdrawn

issue gate → Pending effective date → Active → Expired
                                    ⇄ Suspended
Pending / Active / Suspended → Cancelled or Revoked (if permitted)
Active → Replaced + linked successor in one transaction
Renew → linked new period, original remains historical
```

Immediate start can enter Active directly. Expiry also applies while suspended. Reinstatement never outlives the validity period. Future vehicle replacements close the previous binding exactly at change time. Invalid transitions reject without a new issue. For the first synthetic type require verified residency evidence, one vehicle, one zone, manual decision and explicit zero fee. Approval does not create rights. Separate waiver, zero, pending, settled, reversed and refunded payment facts. Re-evaluate according to the pinned policy, without inferring entitlement from a callback.

Lock the application and applicable quota rows, check expected revision and current authority, reserve capacity and write entitlement, audit and outbox atomically. Uniqueness on tenant, application and issue period prevents duplicate issue. Scope idempotency keys to caller, tenant and operation. Same request returns its recorded outcome, changed payload conflicts. Retry a lost response using the same key. Preserve before/after facts and correlation ID, with no raw documents in events. On conflict roll back all effects. A failed notice delivery retries independently of the committed decision.

## ADR 04 · Versioned contracts

Proposed internal permit API v1 and pack field adapter are distinct. Examples and response validation are in contract.json. Require authenticated tenant/site scopes, return 401 or 403 without lookup details for access failures, 400 for malformed syntax, and a reasoned UNKNOWN for untrusted context within the caller's grant. A consumer maps transport failure to UNKNOWN locally. Staff validation must work without a handset.

|Operation|Contract|
|---|---|
|POST /api/v1/entitlements/validate|Authoritative check at supplied time. Return minimal scope, effective interval, revision, source age basis and reason. Null facts stay unknown.|
|GET /api/v1/entitlements/changes|Opaque scoped cursor, ordered upserts and tombstones, next cursor and manifest. Expired cursor requires bootstrap.|
|GET /api/v1/entitlements/export|Separately authorised tenant/site and as-of filter, minimised records and manifest, logged count and recipient.|
|GET /api/v1/policies/{id}/versions|Scoped history including effective dates, immutable revision IDs and publication actor for authorised staff.|
|POST /v1/authorisations/check|Field adapter adds capture ID, observedAt, verified location, requested kinds and coverage. Return decision ID, checkedAt, per-kind reasons, privilege, geography and ruleset versions.|
|GET /v1/authorisations/changes|Negotiated field projection from the same ordered event history.|

Keep legacy v1 import and handoff schemas frozen. Negotiate a v2 projection for multi-area scope, binding periods and source status before enabling new clients. Never flatten unsupported rights into a blanket grant. Map AUTHORISED to VALID for the relevant privilege only. NO_MATCH, OUT_OF_SCOPE, EXPIRED, SUSPENDED and REVOKED yield NOT_VALID only after every material source is current, complete and unambiguous and no other entitlement applies. INCONCLUSIVE and UNKNOWN yield UNKNOWN. An independent qualifying match can satisfy an OR rule when precedence is clear. Unresolved contradictions override it. Verified wrong side differs from uncertain side. Display-only evidence requires review. Payment relief never stops timing. Recheck corrected OCR, jurisdiction, location and observation time. Higher restrictions remain independent. No automatic adverse action. Preserve a draft and block dependent issue on unknown.

Commit PermitChanged events for issuance, scope, binding, suspension, revocation and expiry plus policy publication events. Envelope includes eventId, schemaVersion, tenantId, aggregateId, aggregateVersion, occurredAt, correlationId and minimal payload. Poll using scoped sequence and deduplicate retries. Back off failed deliveries, quarantine gaps and alert. Bind signed manifest to context, schema, minimum client, release, cursor, count, coverage, geo/policy revisions, generated/expiry times, digest and key ID. Verify with established libraries before atomic swap. Apply tombstones before fresh display. Purge revoked access, protect queued evidence and rebootstrap on gaps. Disable offline reliance until approved TTL, clock confidence and coverage exist. Show age and last successful refresh.

## ADR 05 · Privacy, onboarding and commissioning

- Use tenant-constrained queries and storage, encryption in transit and at rest, scoped object keys, short-lived access after repeat authorisation, upload limits, actual-byte validation and quarantine pending scan. Log restricted access and redact errors, notifications, telemetry and exports. Throttle challenges and use uniform lookup responses. Rotate keys and invalidate stale grants. Authenticate callbacks and deduplicate provider events. Never store card data.
- Approve retention by category, lawful basis, hold, disposal and custody before intake. Restrict audit append and read separately. Preserve required audit facts when disposing of eligible content. Avoid medical detail. Keep disability observations and candidate tags outside active entitlements.
- Pilot imports require approved source, checksum, schema, tenant, row provenance, preview and signed diff. Hold conflicts, missing authority, malformed dates and unresolved duplicates. Separate expired history. Reconcile source IDs, counts and sampled effective rights. Replay deterministically and reverse by batch with correction events. The roadmap's staging counts are historical statements only. No import or activation performed.
- Limit initial deployment design to one isolated development/staging pattern. Verify capacity and ownership before reuse. Independent flags for intake, validation, sync, notices, checkout and referrals. Restore from a disposable backup and verify old clients, queues, holds and history. Keep prior route available with a single writer. Follow incidents.csv to contain failures and collect recovery evidence.
