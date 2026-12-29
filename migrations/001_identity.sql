BEGIN;
-- Owner runs migrations. Only grant membership in pc_runtime to the service login.
CREATE ROLE pc_runtime NOLOGIN NOSUPERUSER NOBYPASSRLS;
CREATE SCHEMA pc;
REVOKE ALL ON SCHEMA pc FROM PUBLIC;
GRANT USAGE ON SCHEMA pc TO pc_runtime;

CREATE TABLE pc.organisations (
  id uuid PRIMARY KEY,
  host text UNIQUE NOT NULL CHECK (host = lower(host) AND host <> ''),
  issuer text NOT NULL,
  audience text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  UNIQUE (issuer,audience)
);
CREATE TABLE pc.sites (
  tenant uuid REFERENCES pc.organisations NOT NULL,
  id uuid NOT NULL,
  timezone text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tenant,id)
);
CREATE TABLE pc.branches (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  PRIMARY KEY (tenant,site,branch),
  FOREIGN KEY (tenant,site) REFERENCES pc.sites
);
CREATE TABLE pc.staff (
  tenant uuid REFERENCES pc.organisations NOT NULL,
  actor uuid NOT NULL, subject text NOT NULL,
  PRIMARY KEY (tenant,actor),
  UNIQUE (tenant,subject)
);
CREATE TABLE pc.grants (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  actor uuid NOT NULL,
  role text NOT NULL CHECK (role IN ('assessor','approver','administrator','validator','auditor','agent')),
  starts timestamptz NOT NULL DEFAULT now(),
  expires timestamptz NOT NULL, revoked timestamptz,
  PRIMARY KEY (tenant,site,branch,actor,role),
  FOREIGN KEY (tenant,actor) REFERENCES pc.staff,
  FOREIGN KEY (tenant,site,branch) REFERENCES pc.branches,
  CHECK (starts < expires)
);
-- Opaque record binding. No application details, documents or contact addresses.
CREATE TABLE pc.bindings (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  record uuid NOT NULL, holder uuid NOT NULL, reference text NOT NULL,
  contact_handle text NOT NULL, active boolean NOT NULL DEFAULT true,
  PRIMARY KEY (tenant,site,branch,record),
  UNIQUE (tenant,reference),
  FOREIGN KEY (tenant,site,branch) REFERENCES pc.branches
);
CREATE TABLE pc.assignments (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  record uuid NOT NULL, actor uuid NOT NULL, role text NOT NULL,
  expires timestamptz NOT NULL, consent_ref uuid,
  CHECK (role IN ('assessor','approver','agent')),
  CHECK (role <> 'agent' OR consent_ref IS NOT NULL),
  PRIMARY KEY (tenant,site,branch,record,actor,role),
  FOREIGN KEY (tenant,site,branch,actor,role) REFERENCES pc.grants,
  FOREIGN KEY (tenant,site,branch,record) REFERENCES pc.bindings
);
CREATE TABLE pc.tokens (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  record uuid NOT NULL, holder uuid NOT NULL, contact_handle text NOT NULL,
  kind text NOT NULL CHECK (kind IN ('challenge','session')),
  digest bytea NOT NULL, created timestamptz NOT NULL DEFAULT clock_timestamp(),
  expires timestamptz NOT NULL, consumed timestamptz,
  PRIMARY KEY (tenant,digest),
  FOREIGN KEY (tenant,site,branch,record) REFERENCES pc.bindings
);
CREATE INDEX tokens_record ON pc.tokens (tenant,record,kind,created);
CREATE TABLE pc.audit (
  tenant uuid NOT NULL, site uuid NOT NULL, branch uuid NOT NULL,
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  occurred timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor uuid, record uuid, action text NOT NULL, reason text NOT NULL,
  correlation uuid NOT NULL,
  FOREIGN KEY (tenant,site,branch) REFERENCES pc.branches
);
CREATE INDEX audit_scope ON pc.audit (tenant,site,branch,occurred DESC);
ALTER TABLE pc.organisations ENABLE ROW LEVEL SECURITY;
CREATE POLICY host_scope ON pc.organisations FOR SELECT TO pc_runtime
  USING (enabled AND host = current_setting('pc.host',true));
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['staff','sites','branches','grants','bindings','assignments','tokens','audit']
  LOOP
    EXECUTE format('ALTER TABLE pc.%I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_scope ON pc.%I TO pc_runtime
      USING (tenant = nullif(current_setting(''pc.tenant'',true),'''')::uuid
      AND EXISTS (SELECT 1 FROM pc.organisations o WHERE o.id = tenant))', t);
  END LOOP;
END $$;
CREATE POLICY site_scope ON pc.sites AS RESTRICTIVE TO pc_runtime USING (id = nullif(current_setting('pc.site',true),'')::uuid);
GRANT SELECT ON ALL TABLES IN SCHEMA pc TO pc_runtime;
GRANT INSERT ON pc.tokens, pc.audit TO pc_runtime;
GRANT UPDATE (consumed) ON pc.tokens TO pc_runtime;
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['branches','grants','bindings','assignments','tokens','audit']
  LOOP
    EXECUTE format('CREATE POLICY branch_scope ON pc.%I AS RESTRICTIVE TO pc_runtime
      USING (site = nullif(current_setting(''pc.site'',true),'''')::uuid
         AND branch = nullif(current_setting(''pc.branch'',true),'''')::uuid)', t);
  END LOOP;
END $$;
CREATE FUNCTION pc.invalidate_tokens() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  UPDATE pc.tokens SET consumed=clock_timestamp()
    WHERE tenant=OLD.tenant AND site=OLD.site AND branch=OLD.branch
      AND record=OLD.record AND consumed IS NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER binding_changed AFTER UPDATE OF holder,contact_handle,active ON pc.bindings
  FOR EACH ROW EXECUTE FUNCTION pc.invalidate_tokens();
COMMIT;
