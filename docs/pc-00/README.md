# PermitControl & Permit Portal
**PC-00 • Foundation review • Roadmap v0.1 and Development Pack v0.3**

**Decision requested — keep PC-01 on hold until the authority, pilot policy, identity, role, evidence and offline decisions are signed.** The documentation and local source baseline are ready for review. No permit service was implemented, commissioned or released.

## What changes the design

- Rebuild already has application and permit states, a fee flow and an expiry job. Preserve those surfaces and arrange a single writer before connecting them. The proposed PermitControl repository starts with a README.
- A permit ending on Friday can produce different answers on Monday in standalone and embedded PlateWatch. Resolve the grace calendar and geography before enabling authoritative field reads.
- My Permits can start with a verified session consistent with the existing accountless portal decision. A permanent customer account is an open design change.
- The narrow residential and private visitor demonstrations cannot qualify the wider suite. Independent operation, assisted service, actual handset checks, revocation recovery and case lineage require separate evidence.

## Review order

1. Read audit.md for source evidence and reconciliation. Use sources.csv to verify all three inputs and 25 archive members.
2. Review design.md, wireframes.html and contract.json. The contract includes six request/response pairs and JSON Schemas. Each pair assumes its named source condition.
3. Assign decision owners in decisions.csv. Review delivery.md for scope, evidence, cost and release sequence.
4. Filter archive-crosswalk.csv by lead stream. Use acceptance.csv for the 16 roadmap gates, pack-gates.csv for the 15 consolidated checks and modes.csv for nine mode gates. No overlap is counted as an executed test.
5. Use fixtures.json and golden.csv as proposed test inputs and expected outcomes. Use gotchas.csv and incidents.csv for regression and recovery reviews. Historical evidence links refer to the supplied archive.

## Local baseline

PlateWatch main 91f97174823c54d8eb8d09fa615b9f76d2b2ccfc • Node 24.22.3 • Vitest 5.1.1 • disposable PostgreSQL 16. Isolated build, no repository changes.

|Check|Observed result|
|---|---|
|npm ci, npm run typecheck|Installed locked dependencies. Both TypeScript projects passed.|
|npm test with PLATEWATCH_TEST_DATABASE_URL|185 files passed. 2,659 tests passed and one skipped out of 2,660.|
|Conditional coverage|tests/releaseGates.test.ts checks refusal only while standalone-server-handoff-1.1 has no satisfiedBy. The pinned file has that field populated. No live release gate run.|
|Rebuild handoff|CIVICMAPS_REBUILD_DIR pointed to the pinned Rebuild schema extract. Byte-identical v1.0 handoff confirmed. This checks a single schema.|
|npm run server:build|Passed. No deployment.|
|Outside local baseline|Rebuild applications, signed APK, native Android, browser journeys, live provider, physical printer, field, restore, latency, financial and production qualification remain unverified.|

The first full run omitted datasets and templates in the scratch copy and failed in 14 files. A separate 16-file PostgreSQL run passed 270 tests with the Rebuild comparison skipped. The final full run restored standard repository fixture access and supplied the pinned schema. Only final counts above are used. No council records are included in this package.
