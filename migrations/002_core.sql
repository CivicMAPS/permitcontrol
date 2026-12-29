BEGIN;
-- One fee-free residential type. Publication is append-only.
CREATE TABLE pc.residential_policy (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  revision integer NOT NULL CHECK (revision > 0),
  zone text NOT NULL CHECK (btrim(zone) <> ''),
  segment text NOT NULL CHECK (btrim(segment) <> ''),
  side text NOT NULL CHECK (btrim(side) <> ''),
  valid_from timestamptz NOT NULL, valid_to timestamptz NOT NULL,
  CHECK (isfinite(valid_from) AND isfinite(valid_to) AND valid_from < valid_to),
  fee_mode text NOT NULL DEFAULT 'zero' CHECK (fee_mode='zero'),
  published_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,site,branch,revision),
  FOREIGN KEY(tenant,site,branch) REFERENCES pc.branches
);
CREATE TABLE pc.applications (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  record uuid NOT NULL, holder uuid NOT NULL, revision integer NOT NULL,
  registration text NOT NULL CHECK (registration ~ '^[A-Z0-9]+$'),
  jurisdiction text NOT NULL CHECK (jurisdiction ~ '^[A-Z0-9]+$'),
  submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,site,branch,record),
  FOREIGN KEY(tenant,site,branch,record) REFERENCES pc.bindings,
  FOREIGN KEY(tenant,site,branch,revision) REFERENCES pc.residential_policy
);
CREATE INDEX applications_vehicle ON pc.applications(tenant,site,branch,jurisdiction,registration);
CREATE TABLE pc.assessments (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL, record uuid NOT NULL,
  verified_evidence uuid, assessed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  PRIMARY KEY(tenant,site,branch,record),
  UNIQUE(tenant,site,branch,record,verified_evidence),
  FOREIGN KEY(tenant,site,branch,record) REFERENCES pc.applications
);
CREATE TABLE pc.decisions (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL, record uuid NOT NULL,
  approved boolean NOT NULL, reason text NOT NULL CHECK (reason ~ '^[A-Z_]{1,64}$'),
  evidence uuid, decided_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  CHECK (NOT approved OR evidence IS NOT NULL),
  PRIMARY KEY(tenant,site,branch,record),
  UNIQUE(tenant,site,branch,record,approved),
  FOREIGN KEY(tenant,site,branch,record) REFERENCES pc.assessments,
  FOREIGN KEY(tenant,site,branch,record,evidence)
    REFERENCES pc.assessments(tenant,site,branch,record,verified_evidence)
);
CREATE TABLE pc.entitlements (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL, record uuid NOT NULL,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  issued_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  approved boolean NOT NULL DEFAULT true CHECK (approved),
  UNIQUE(tenant,site,branch,record),
  FOREIGN KEY(tenant,site,branch,record,approved)
    REFERENCES pc.decisions(tenant,site,branch,record,approved)
);
CREATE TABLE pc.core_events (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  event_id uuid PRIMARY KEY DEFAULT gen_random_uuid(), aggregate_id uuid NOT NULL,
  kind text NOT NULL, actor uuid NOT NULL, correlation uuid NOT NULL,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE(tenant,site,branch,aggregate_id,kind),
  FOREIGN KEY(tenant,site,branch) REFERENCES pc.branches
);
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['residential_policy','applications','assessments','decisions','entitlements','core_events']
  LOOP
    EXECUTE format('ALTER TABLE pc.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY core_scope ON pc.%I TO pc_runtime USING (
      tenant=nullif(current_setting(''pc.tenant'',true),'''')::uuid
      AND site=nullif(current_setting(''pc.site'',true),'''')::uuid
      AND branch=nullif(current_setting(''pc.branch'',true),'''')::uuid
      AND EXISTS (SELECT FROM pc.organisations o WHERE o.id=tenant))',t);
    EXECUTE format('GRANT SELECT, INSERT ON pc.%I TO pc_runtime', t);
  END LOOP;
END $$;
COMMIT;
