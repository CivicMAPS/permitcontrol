BEGIN;
LOCK TABLE pc.residential_policy, pc.core_events IN ACCESS EXCLUSIVE MODE;
DO $$ BEGIN
 IF EXISTS (SELECT FROM pc.residential_policy) OR EXISTS (SELECT FROM pc.core_events) THEN
   RAISE EXCEPTION 'Preserve published history and use a forward correction';
 END IF;
END $$;
DROP TABLE pc.core_events, pc.entitlements, pc.decisions, pc.assessments, pc.applications, pc.residential_policy;
COMMIT;
