# Delivery, acceptance and ownership

## Workstream sequence

Proposed branches are pc/00-foundation through pc/10-ecosystem, one per row with the corresponding short name. Use separate consumer PRs at contract boundaries. Assign a named person to each accountable role before starting that stream. No branches created.

|Stream and suffix|Requires|Accountable role|Exit evidence|Person-days|
|---|---|---|---|---|
|00 foundation|None|Technical lead|Signed scope, decisions and baseline|5–10|
|01 identity|00|Identity lead|Two tenants, MFA, denial, scoped audit|5–10|
|02 core|01|Domain lead|Policy, transitions, concurrency, migration reversal|8–15|
|03 administration|02|Staff product lead|Assess, request, decide, issue and verify|8–15|
|04 portal|01 and 02 contract|Portal lead|Apply, resume, evidence, status and accessibility|10–18|
|05 validation|02, 03, 04|Integration lead|External adapter, handset and embedded recovery|8–15|
|06 visitor|05|Site product lead|Private time window and no statutory path|4–8|
|07 lifecycle|02, 05|Domain lead|Renewal, assisted parity, quotas, replay|Re-estimate|
|08 finance|07|Finance lead|Settlement, refunds, reservation races|Re-estimate|
|09 sectors|06, 07|Operations lead|Multi-site profiles, recovery and handover|Re-estimate|
|10 ecosystem|05 and relevant 08/09|Suite lead|Optional adapters and commissioned round trips|Re-estimate|

The 48–91 person-day planning range includes PC-00. Remaining 01–06 estimate is 43–81 days assuming one experienced full-stack engineer, synthetic profiles, no paid integration and a test handset available. This excludes legal approval, production commissioning and broader case work. Existing Rebuild views reduce design duplication but have no demonstrated drop-in reuse. Keep the range provisional until authority transfer and hosted-client support are sized. Parallelise 03 and 04 only after contract freeze.

## Gates and compatibility

- D0/D1 map to PC-00 and the shared contracts in 01/02. Pack P1 spans 02–04 and assisted work in 07. M1 maps to 05. Pack P2 spans 04/06/07/08. P3 spans 08/10. I1/I2 remain separately authorised suite dependencies for 10. R1 is a commissioning gate across enabled capabilities. Never equate these pack names with the roadmap phases.
- P1 demonstration requires AC-01, relevant 02–06, 08 and mobile 14. P2 adds 07, 09–11 and sync recovery from 15. P3 completes lifecycle, races, history and assisted parity. P4 adds 12–13. P5 completes 15–16, enterprise access, university, hospital, private and multi-site configuration. P6 requires pilot evidence and approved integrations. Carry forward every applicable prior check.
- Run MODE-01/02/03/07/08/09 for affected standalone products. Record MODE-04/05 independently and MODE-06 for integrated claims. Test physical device plus hosted path with pinned server, browser, signed package, feature manifest and adapters. Disable sibling processes, credentials, routes and workers. Reconnect after loss, preserve tombstones, drafts and old-client evidence. Preserve the 90% automatic first-pass capture target and unchanged OCR threshold. No statutory release on an unverified printer.
- Record PASS, FAIL or BLOCKED per tenant, product and mode with version, fixture, environment, reviewer, evidence link and remaining limitations. No test substitution by screenshots or CI alone. Keep the 83 source tests in addition to new golden cases. Escalate discrepancies, including disagreement with signs, before field activation.
- For each PR include requirement IDs, tests, compatibility window, provenance, migration and rollback. Additive schema first, replay synthetic history, shadow compare, switch one tenant, disable the new writer on mismatch and reconcile before restoration. Verify clean and restored starts, resource cap and independent security review. No irreversible contraction until old clients retire.
- Re-read current AGENTS.md and confirm default branch before branching. PW requires local typecheck, PostgreSQL 16 full Vitest, server build and native checks when applicable. Require current-head CI, clean Codex review and no unresolved threads. Owner controls merge, server-first deployment and signed release. RB requires pinned Node 24.19.0 and repo setup, applicable checks, session record, Empirical update, draft review and independent assessment for safety, security and migrations. Confirm PC project rules before creating implementation branches.

## Measurement and cost worksheet

No new paid infrastructure provisioned. Actual monthly spend, currency, shared capacity, availability and workload remain unknown. Start with one isolated staging footprint. Record gross usage and credits separately. Attribute costs once by resource ID, service, owner, automation dependency and tenant. Monthly estimate equals fixed compute and network allocation plus database, backup and object GB-months times rates, request and transfer charges, delivery volume times unit price and optional provider fees. Derive per-tenant and per-issued-permit costs only with measured denominators. Inspect index growth, retention, backup restore and peak headroom before resizing. Preserve mandatory security, recovery and automations.

Pack 04 candidates for D11 approval, not measured SLAs:

|Measure|Proposed experiment and threshold|
|---|---|
|Validation|50 devices, 20 checks/s plus bursts. Report p50/p95/p99. Service p95 ≤500 ms, end-to-end ≤1.5 s, local lookup ≤100 ms excluding OCR/GPS.|
|Propagation|Commit to device p95 ≤10 s, p99 ≤60 s. Include outages, cache age, unknown rate, CPU, battery and last frame/GPS age. No implied offline TTL.|
|Correctness|At least 50 synthetic cases including 20 mismatches/unavailable. All signed safety cases pass. Zero observed isolation leaks, duplicate effects, oversell, dependent issue on unknown or unintended referral.|
|Operations|Compare completion ≥90% and processing effort reduction ≥30% with equivalent baseline. Report turnaround, failed issues, sync lag, evidence linkage, reminder suppression, financial exceptions and monthly cost.|
|Resilience|Proposed RPO ≤15 min, RTO ≤4 h and 99.9% availability subject to budget and measured recovery.|

## Owner sign-off before progression

Product owner confirms provisional names, repository boundary, tenant onboarding and first profile. Operator signs authority, geography, privileges, time rules and verified synthetic cases. Security/privacy approves roles, retention, evidence, incident process and session model. Operations approves workload, cost cap, offline treatment, recovery and support roster. Field lead verifies handset and physical outcomes as applicable. Finance and procurement approve providers before chargeable trials. Council legal controls statutory content separately. Release owner records enabled modes, exceptions and rollback authority. No named approvers or approvals inferred.
