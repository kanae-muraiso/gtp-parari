-- STEP 3; approved development-only author policy operation.
BEGIN;
-- Keep author/work IDs immutable for the trusted server's policy updates.
GRANT INSERT (work_id,author_id,mode,enabled,updated_at),
      UPDATE (mode,enabled,updated_at)
 ON public.parari_work_subscription_policies TO service_role;

-- Use exactly the delivery block shape consumed by the existing APPLICATION
-- renderer. UUIDs alone are enough; no application or applicant data returned.
CREATE FUNCTION public.parari_subscription_delivery_ids(p_definition jsonb)
RETURNS SETOF uuid LANGUAGE sql IMMUTABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT (b->>'workId')::uuid
 FROM jsonb_array_elements(CASE WHEN jsonb_typeof(p_definition->'blocks')='array' THEN p_definition->'blocks' ELSE '[]'::jsonb END) b
 WHERE b->>'type'='delivery' AND b->>'targetType'='work'
   AND (b->>'workId') ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
$$;
REVOKE ALL ON FUNCTION public.parari_subscription_delivery_ids(jsonb) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_subscription_delivery_ids(jsonb) TO service_role;

-- Server-only invoker operation: verified actor, current SSOT digest, expected
-- policy state and DB row lock. Never changes visibility or content.
CREATE FUNCTION public.parari_set_work_subscription_policy(
 p_work_id uuid,p_author_id uuid,p_source_digest text,p_mode text,p_enabled boolean,
 p_expected_mode text,p_expected_enabled boolean
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE w public.parari_books%ROWTYPE; prior public.parari_work_subscription_policies%ROWTYPE;
BEGIN
 IF p_work_id IS NULL OR p_author_id IS NULL OR p_mode IS NULL OR p_mode NOT IN ('public_opt_in','subscriber_only')
 OR p_enabled IS NULL OR p_expected_enabled IS NULL OR p_source_digest IS NULL THEN RETURN false; END IF;
 SELECT * INTO w FROM public.parari_books WHERE id=p_work_id FOR UPDATE;
 IF NOT FOUND OR w.owner IS DISTINCT FROM p_author_id OR
 encode(sha256(convert_to(coalesce(w.content,''),'UTF8')),'hex') IS DISTINCT FROM p_source_digest THEN RETURN false; END IF;
 SELECT * INTO prior FROM public.parari_work_subscription_policies WHERE work_id=p_work_id;
 IF prior.mode IS DISTINCT FROM p_expected_mode OR coalesce(prior.enabled,false) IS DISTINCT FROM p_expected_enabled
 OR (prior.work_id IS NOT NULL AND prior.author_id IS DISTINCT FROM p_author_id)
 OR (prior.mode='subscriber_only' AND p_mode<>'subscriber_only') THEN RETURN false; END IF;
 IF NOT p_enabled THEN
   IF prior.work_id IS NOT NULL THEN
     UPDATE public.parari_work_subscription_policies SET enabled=false,updated_at=now() WHERE work_id=w.id AND author_id=p_author_id;
   END IF;
   RETURN true;
 END IF;
 IF w.is_deleted IS TRUE OR w.application_enabled IS TRUE OR (w.expires_at IS NOT NULL AND w.expires_at<=now()) THEN RETURN false; END IF;
 IF p_mode='public_opt_in' AND (w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted')) THEN RETURN false; END IF;
 IF p_mode='subscriber_only' THEN
   IF w.visibility IS DISTINCT FROM 'private' OR w.is_public IS DISTINCT FROM false THEN RETURN false; END IF;
   IF EXISTS(SELECT 1 FROM public.applications a WHERE EXISTS(SELECT 1 FROM public.parari_subscription_delivery_ids(a.definition) i WHERE i=w.id))
   OR EXISTS(SELECT 1 FROM public.application_entries e WHERE EXISTS(SELECT 1 FROM public.parari_subscription_delivery_ids(e.application_snapshot->'definition') i WHERE i=w.id))
   OR EXISTS(SELECT 1 FROM public.parari_books b WHERE b.participant_book_id=w.id) THEN RETURN false; END IF;
 END IF;
 IF EXISTS(SELECT 1 FROM public.commerce_products c WHERE c.work_id=w.id AND c.product_type='work' AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL)) THEN RETURN false; END IF;
 INSERT INTO public.parari_work_subscription_policies(work_id,author_id,mode,enabled,updated_at)
 VALUES(w.id,w.owner,p_mode,true,now())
 ON CONFLICT(work_id) DO UPDATE SET mode=EXCLUDED.mode,enabled=true,updated_at=now();
 RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.parari_set_work_subscription_policy(uuid,uuid,text,text,boolean,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_set_work_subscription_policy(uuid,uuid,text,text,boolean,text,boolean) TO service_role;

-- Coordinate with author activation on the referenced work row. Existing
-- APPLICATION definitions and entry snapshots are not migrated or rewritten.
CREATE FUNCTION private.parari_guard_subscription_delivery()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE source jsonb; target uuid;
BEGIN
 IF TG_TABLE_NAME='applications' THEN source:=NEW.definition;
 ELSE source:=NEW.application_snapshot->'definition'; END IF;
 FOR target IN SELECT DISTINCT i FROM public.parari_subscription_delivery_ids(source) i ORDER BY i LOOP
   PERFORM 1 FROM public.parari_books WHERE id=target FOR UPDATE;
   IF EXISTS(SELECT 1 FROM public.parari_work_subscription_policies p WHERE p.work_id=target AND p.mode='subscriber_only') THEN
      RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='SUBSCRIPTION_WORK_APPLICATION_DELIVERY_CONFLICT';
   END IF;
 END LOOP;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.parari_guard_subscription_delivery() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER parari_guard_subscription_application_delivery BEFORE INSERT OR UPDATE OF definition
 ON public.applications FOR EACH ROW EXECUTE FUNCTION private.parari_guard_subscription_delivery();
CREATE TRIGGER parari_guard_subscription_entry_delivery BEFORE INSERT OR UPDATE OF application_snapshot
 ON public.application_entries FOR EACH ROW EXECUTE FUNCTION private.parari_guard_subscription_delivery();
CREATE FUNCTION private.parari_guard_subscription_participant_book()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
 IF NEW.participant_book_id IS NOT NULL THEN
   PERFORM 1 FROM public.parari_books WHERE id=NEW.participant_book_id FOR UPDATE;
   IF EXISTS(SELECT 1 FROM public.parari_work_subscription_policies p WHERE p.work_id=NEW.participant_book_id AND p.mode='subscriber_only') THEN
      RAISE EXCEPTION USING ERRCODE='23514',MESSAGE='SUBSCRIPTION_WORK_APPLICATION_DELIVERY_CONFLICT';
   END IF;
 END IF;
 RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.parari_guard_subscription_participant_book() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER parari_guard_subscription_participant_book BEFORE INSERT OR UPDATE OF participant_book_id
 ON public.parari_books FOR EACH ROW EXECUTE FUNCTION private.parari_guard_subscription_participant_book();
COMMIT;
