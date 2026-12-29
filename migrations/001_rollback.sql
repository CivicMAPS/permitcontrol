-- Empty installations only. Never discard access history on rollback.
BEGIN;
LOCK TABLE pc.organisations,pc.audit IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS(SELECT FROM pc.organisations) OR EXISTS(SELECT FROM pc.audit) THEN
   RAISE EXCEPTION 'Populated identity schema requires a retention-aware rollback';
 END IF;
END $$;
DROP TABLE pc.audit,pc.tokens,pc.assignments,pc.bindings,pc.grants,pc.staff,pc.branches,pc.sites,pc.organisations;
DROP FUNCTION pc.invalidate_tokens();
DROP SCHEMA pc;
DROP ROLE pc_runtime;
COMMIT;
