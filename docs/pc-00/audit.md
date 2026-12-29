# Source audit and archive reconciliation

## Verified main snapshots
|Key|Repository|Commit|
|---|---|---|
|PC|CivicMAPS/permitcontrol|16af1780b81e8d35c7665f251a9e79ade13fd6f9|
|PW|CivicMAPS/platewatch|91f97174823c54d8eb8d09fa615b9f76d2b2ccfc|
|RB|TechCorp25/CivicMaps-rebuild|7540db765d49efc3019f70086565e1acacfc5459|
|PV|CivicMAPS/CivicMaps-preview|e53ec8caa902ced7b38f688a2b249320276545b4|
|V2|CivicMAPS/Platewatch-v2|c36f558c69a502e6e6c8c2cca0bf1b213408b40c|

GitHub main references resolved during review. Local PW work matched main. PC initial commit added only README.md. No root AGENTS.md retrieved there. V2 initial commit has one file. No architecture or release inferred from its name. PV search located civicmaps/shared/roles.ts and civicmaps/tests/code21/code21-contracts.test.ts. Historical references only. No PV or V2 runtime qualification. Rebuild matches the archive pin. PW advanced from bdf77c1acb08c6f28f9bec03f9fed092c3ab2394. Comparing that commit with PW across server/lists.ts, src/lib/engine.ts and src/lib/*ermit* shows 375 additions and 31 deletions in four files, including src/lib/fieldPermit.ts and src/lib/permitZoneCheck.ts. Rebaseline before every branch.

## Capability inventory

Existing means the stated component was found. Partial means a related surface exists with remaining proof. Absent is scoped to the inspected PC initial tree. Unverified means no sufficient evidence. Archive comparison paths identify the nearest reviewed source, including counterexamples. A path alone is never acceptance evidence.

|State|Repository and exact paths|Finding and disposition|
|---|---|---|
|Absent|PC README.md|No application code, migrations, build or tests at this pin. All proposed PC routes are design work.|
|Existing|RB apps/commandmaps/src/pages/Permits.tsx|WF-S18 queue and management views. Reuse the staff surface in suite mode.|
|Partial|RB services/api/council-records.mjs lines 144–176, services/api/migrations/028-council-records.sql lines 148–158, services/api/migrations/035-branch-record-jobs.sql|Supervisor applications can go straight to Approved or Rejected. Permit flow Active to Revoked or Expired. Existing expiry job and notification path. Map branch jobs and stop competing updates before adopting a new writer. Check tests/records/council-records.test.mjs lines 431–469.|
|Partial|RB docs/architecture/decisions/public-portal-stack.md, apps/public-portal/src/main.tsx lines 1529–1552, tests/wireframes/public-portal.browser.mjs lines 195–204|Tenant-host accountless ADR and permit fee UI expecting issuance on payment. Verify actual server authority. Prevent success copy until canonical issue receipt. No proof of complete apply or My Permits.|
|Existing|PW server/tenancy.ts, server/principal.ts, server/identity.ts, tests/tenancy.test.ts, tests/identity.test.ts|Schema per context with control migrations and standalone/hosted principals. Existing officer, supervisor and dispatcher identities do not grant new permit roles.|
|Existing|PW src/lib/permit.ts lines 30–54 and 99–111, tests/permitRules.test.ts, tests/permitDates.test.ts|PKRP→RPA, PKRC and PKCB→RPA+FS, PKCC→CS+FS, PKFS→FS. Preserve RPA/RSP/RP/FS and combined prefixes. Confirm privilege separately.|
|Partial|PW schemas/civicmaps-parking-permit.v1.schema.json, src/lib/permitList.ts, tests/permitList.test.ts, tests/permitAddress.test.ts|Legacy authority, permit number, address, dates and vehicle. Strict schema cannot carry every canonical assignment and revocation. Keep a loss-reporting adapter.|
|Existing|PW src/lib/engine.ts line 241, src/lib/permitZoneCheck.ts, tests/borderPermit.test.ts, tests/permitZoneRestriction.test.ts|List matching, accepted areas, timed and non-timed checks. Plate key comparison alone cannot prove jurisdiction or complete authoritative coverage. Preserve red-sign priority, 701/702 behaviour and time limits.|
|Existing|PW src/lib/fieldPermit.ts, src/ui/fieldPermitSheet.ts, server/app.ts lines 617–645, server/migrations/013_tag_permit.sql, tests/tagPermitSync.test.ts|Observed permit tags and field details. Exclude from approval and canonical issuance.|
|Partial|PW server/lists.ts lines 213–365, tests/listSync.test.ts|GET /api/lists and console list routes include audit and writes. A distributed list is insufficient proof of current coverage or revocation.|
|Partial|RB apps/platewatch/HOST-INTEGRATION.md, apps/platewatch/server/host.ts, apps/platewatch/src/lib/permit.ts|Hosted principal and evidence path require separate qualification. Run tests/chalking/hosted-patrol.browser.mjs in Rebuild before enabling.|
|Partial|PW server/photoStorage.ts, tests/photoStorage.test.ts, server/evidencePackage.ts|Storage and field evidence packaging exist. Applicant quarantine, consent and restricted download remain unverified.|
|Partial|PW server/paymentProvider.ts, server/publicNotices.ts, server/handoffContract.ts, tests/handoffContract.test.ts|History interface and notice exchange are adjacent services. Preserve frozen handoff. No permit ledger or case workflow assumed.|
|Unverified|RB services/api/council-records.mjs and PC README.md|Policy simulation, effective-dated issuance, complete native customer flow, reservation capacity, visitor authority, hosted provider recovery and managed onboarding remain unqualified.|

## Decisions arising from v0.3

1. Keep both product-only and integrated gates. The roadmap's first proof is fee-free residential, followed by field validation and the same core for a private visitor. The pack's wider synthetic notice → case → internal review path is deferred to the authorised suite track. It remains required for any suite claim. Staff-assisted parity and renewal/revocation under MODE-02 exceed the P1 demo. Do not claim full standalone release on demo evidence.
2. Preserve existing WF-S18 and public portal entry points. Route controlled actions to a single authority. Retain verified, accountless access pending D02. No second database of rights in CivicMAPS or PlateWatch.
3. Expiry discrepancy. PW graceEnd counts the next two weekdays and has no holiday calendar there. RB apps/platewatch/src/lib/permit.ts expires after validTo. PW v1 schema describes end-of-day validity. For a Friday 15 Jan 2027 end, Monday 18 Jan is within standalone grace and expired in the embedded function. Tuesday 19 is the last standalone grace day. Compare both against operator policy and local-zone test clocks before changing either.
4. A positive permission, payment concession, extended time, display requirement and full exemption are different privileges. Keep the pack's richer field reasons behind the three-state API. A negative requires complete authority. No provider configured differs from a required provider unavailable.
5. Preserve all 189 source entries, 15 consolidated tests, nine modes, seven incident drills, seven handoff scenarios and 21 historical gotchas. Retain original P: and C: namespaces. F01–F07 in fixtures.json are handoff scenarios, distinct from P:F01 and C:F01. The standalone gotchas attachment matches the ZIP member byte for byte. sources.csv records input hashes. The archive register reconciles indexed scope, not every historical assertion or external link.
6. Keep simulated case intake, frozen lawful wording, service dates, holds, payment and review, redacted disclosure, reconciliation and reminder suppression separate from native permit authority. Printer qualification gates physical statutory operation only. Never change shared Zebra settings in PC-00. No field or signed distribution evidence inferred from builds.
