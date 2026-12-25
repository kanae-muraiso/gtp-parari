-- STEP 2 review draft. NOT applied or in the active migration directory.
-- Requires approved review on parari-dev before any Production consideration.
BEGIN;

-- Source SSOT is not a reader entitlement. The helper returns only a boolean
-- and is in the non-exposed private schema. Existing permissive work policies
-- are unchanged; a new restrictive condition applies only to protected works.
CREATE FUNCTION private.parari_subscription_source_not_protected(p_work_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path='' AS $$
  SELECT NOT EXISTS (
    SELECT 1 FROM public.parari_work_subscription_policies p
    WHERE p.work_id=p_work_id AND p.mode='subscriber_only'
  )
$$;
REVOKE ALL ON FUNCTION private.parari_subscription_source_not_protected(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.parari_subscription_source_not_protected(uuid) TO anon,authenticated;
CREATE POLICY parari_subscription_source_owner_only ON public.parari_books
  AS RESTRICTIVE FOR SELECT TO anon,authenticated
  USING ((owner = (SELECT auth.uid())) OR private.parari_subscription_source_not_protected(id));

-- Only an explicit policy on an already private work can be enabled. No
-- automatic activation, transition of existing data, or author setting UI.
CREATE FUNCTION private.parari_guard_subscription_policy()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE w public.parari_books%ROWTYPE;
BEGIN
  IF TG_OP='UPDATE' AND OLD.mode='subscriber_only' AND
    (NEW.mode IS DISTINCT FROM OLD.mode OR NEW.author_id IS DISTINCT FROM OLD.author_id OR NEW.work_id IS DISTINCT FROM OLD.work_id) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_POLICY_RELEASE_REQUIRES_REVIEW';
  END IF;
  IF NEW.mode<>'subscriber_only' THEN RETURN NEW; END IF;
  -- Always allow an existing protection to stop accepting/serving readers.
  IF TG_OP='UPDATE' AND OLD.mode='subscriber_only' AND NOT NEW.enabled THEN RETURN NEW; END IF;
  SELECT * INTO w FROM public.parari_books WHERE id=NEW.work_id FOR UPDATE;
  IF NOT FOUND OR w.owner IS DISTINCT FROM NEW.author_id OR w.visibility IS DISTINCT FROM 'private'
     OR w.is_public IS DISTINCT FROM false OR w.is_deleted IS TRUE OR w.application_enabled IS TRUE
     OR (w.expires_at IS NOT NULL AND w.expires_at<=now()) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_WORK_MUST_BE_PRIVATE';
  END IF;
  IF EXISTS(SELECT 1 FROM public.parari_page_ref_ids(w.content)) OR
     EXISTS(SELECT 1 FROM public.parari_books b CROSS JOIN LATERAL public.parari_page_ref_ids(b.content) r
            WHERE b.id<>w.id AND b.is_deleted IS NOT TRUE AND lower(r)=lower(w.id::text)) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_REFERENCE_NOT_SUPPORTED';
  END IF;
  IF EXISTS(SELECT 1 FROM public.commerce_products c WHERE c.work_id=w.id AND c.product_type='work'
      AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL))
     OR EXISTS(SELECT 1 FROM public.commerce_entitlements e WHERE e.work_id=w.id)
     OR EXISTS(SELECT 1 FROM public.parari_work_collaborators c WHERE c.work_id=w.id)
     OR EXISTS(SELECT 1 FROM public.membership_works m WHERE m.book_id=w.id) THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_WORK_OTHER_ACCESS_EXISTS';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.parari_guard_subscription_policy() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER parari_subscription_policy_guard BEFORE INSERT OR UPDATE
ON public.parari_work_subscription_policies FOR EACH ROW EXECUTE FUNCTION private.parari_guard_subscription_policy();

-- Direct client updates, existing visibility API, collaborative save and
-- membership/publication flows cannot accidentally expose a protected work.
CREATE FUNCTION private.parari_guard_subscription_work()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF EXISTS(SELECT 1 FROM public.parari_work_subscription_policies p WHERE p.work_id=NEW.id AND p.mode='subscriber_only') THEN
    IF NEW.visibility IS DISTINCT FROM 'private' OR NEW.is_public IS DISTINCT FROM false
      OR NEW.owner IS DISTINCT FROM OLD.owner OR NEW.application_enabled IS TRUE THEN
      RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_WORK_PROTECTED';
    END IF;
    IF NEW.content IS DISTINCT FROM OLD.content AND EXISTS(SELECT 1 FROM public.parari_page_ref_ids(NEW.content)) THEN
      RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_REFERENCE_NOT_SUPPORTED';
    END IF;
  END IF;
  IF TG_OP='INSERT' OR NEW.content IS DISTINCT FROM OLD.content THEN
    IF EXISTS(SELECT 1 FROM public.parari_page_ref_ids(NEW.content) r
        JOIN public.parari_work_subscription_policies p ON lower(r)=lower(p.work_id::text)
        WHERE p.mode='subscriber_only') THEN
      RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_REFERENCE_NOT_SUPPORTED';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.parari_guard_subscription_work() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER parari_guard_subscription_work BEFORE INSERT OR UPDATE OF visibility,is_public,owner,content,application_enabled
ON public.parari_books FOR EACH ROW EXECUTE FUNCTION private.parari_guard_subscription_work();

-- Prohibit a protected work from being listed/sold. No existing listings touched.
CREATE FUNCTION private.parari_guard_subscription_sale()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  IF NEW.product_type='work' AND (NEW.active IS TRUE OR NEW.listing_visibility IS NOT NULL) THEN
    -- Coordinate with policy activation on the same work, including inactive listings.
    PERFORM 1 FROM public.parari_books WHERE id=NEW.work_id FOR UPDATE;
    IF EXISTS(SELECT 1 FROM public.parari_work_subscription_policies p WHERE p.work_id=NEW.work_id AND p.mode='subscriber_only') THEN
      RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_WORK_OTHER_ACCESS_EXISTS';
    END IF;
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.parari_guard_subscription_sale() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER parari_guard_subscription_sale BEFORE INSERT OR UPDATE OF work_id,product_type,active,listing_visibility
ON public.commerce_products FOR EACH ROW EXECUTE FUNCTION private.parari_guard_subscription_sale();

-- Prevent new collaboration grants on a subscriber-only work. Existing
-- collaboration behavior for ordinary works is unchanged.
CREATE FUNCTION private.parari_guard_subscription_collaborator()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
BEGIN
  PERFORM 1 FROM public.parari_books WHERE id=NEW.work_id FOR UPDATE;
  IF EXISTS(SELECT 1 FROM public.parari_work_subscription_policies p WHERE p.work_id=NEW.work_id AND p.mode='subscriber_only') THEN
    RAISE EXCEPTION USING ERRCODE='23514', MESSAGE='SUBSCRIPTION_WORK_OTHER_ACCESS_EXISTS';
  END IF;
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION private.parari_guard_subscription_collaborator() FROM PUBLIC,anon,authenticated,service_role;
CREATE TRIGGER parari_guard_subscription_collaborator BEFORE INSERT OR UPDATE OF work_id
ON public.parari_work_collaborators FOR EACH ROW EXECUTE FUNCTION private.parari_guard_subscription_collaborator();

-- Server-only grant. Revalidates against the currently stored source, not
-- a stale client permission, source or author identifier. No source returned.
CREATE FUNCTION public.parari_work_subscription_reader_grant(p_work_id uuid,p_reader_id uuid,
 p_expected_author_id uuid,p_source_digest text)
RETURNS boolean LANGUAGE sql STABLE SECURITY INVOKER SET search_path='' AS $$
 SELECT EXISTS (
   SELECT 1 FROM public.parari_books w
   JOIN public.parari_work_subscription_policies p ON p.work_id=w.id
   JOIN public.parari_work_free_subscriptions s ON s.work_id=w.id AND s.reader_id=p_reader_id
   WHERE w.id=p_work_id AND w.owner=p_expected_author_id AND p.author_id=w.owner AND s.author_id=w.owner
     AND p.enabled AND p.mode='subscriber_only' AND s.state='active'
     AND w.visibility='private' AND w.is_public=false AND w.is_deleted IS NOT TRUE
     AND w.application_enabled IS NOT TRUE AND (w.expires_at IS NULL OR w.expires_at>now())
     AND encode(sha256(convert_to(coalesce(w.content,''),'UTF8')),'hex')=p_source_digest
     AND NOT EXISTS(SELECT 1 FROM public.commerce_products c WHERE c.work_id=w.id AND c.product_type='work'
       AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL))
 )
$$;
REVOKE ALL ON FUNCTION public.parari_work_subscription_reader_grant(uuid,uuid,uuid,text) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_work_subscription_reader_grant(uuid,uuid,uuid,text) TO service_role;

-- Extend only the previously verified registration function; retain its grants,
-- audit and consent behavior. Subscriber-only mode requires private work.
CREATE OR REPLACE FUNCTION public.parari_register_work_subscription(
  p_work_id uuid, p_reader_id uuid, p_expected_author_id uuid,
  p_source_digest text, p_email_fingerprint text, p_notice_version text,
  p_marketing_opt_in boolean
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE
  w public.parari_books%ROWTYPE;
  policy public.parari_work_subscription_policies%ROWTYPE;
  prior public.parari_work_free_subscriptions%ROWTYPE;
  evt text;
  affected integer;
BEGIN
  IF p_reader_id IS NULL OR p_expected_author_id IS NULL OR p_reader_id = p_expected_author_id
     OR p_email_fingerprint IS NULL OR p_email_fingerprint !~ '^[a-f0-9]{64}$'
     OR p_notice_version IS DISTINCT FROM 'work-subscription-v1' OR p_marketing_opt_in IS NULL
     OR p_source_digest IS NULL THEN RETURN false; END IF;
  SELECT * INTO w FROM public.parari_books WHERE id = p_work_id FOR UPDATE;
  IF NOT FOUND OR w.owner IS DISTINCT FROM p_expected_author_id OR w.is_deleted IS TRUE
     OR (w.expires_at IS NOT NULL AND w.expires_at <= now())
     OR w.application_enabled IS TRUE
     OR encode(sha256(convert_to(coalesce(w.content,''),'UTF8')),'hex') IS DISTINCT FROM p_source_digest
     THEN RETURN false; END IF;
  SELECT * INTO policy FROM public.parari_work_subscription_policies WHERE work_id = p_work_id;
  IF NOT FOUND OR NOT policy.enabled OR policy.author_id IS DISTINCT FROM w.owner THEN RETURN false; END IF;
  IF policy.mode='public_opt_in' THEN
    IF w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted') THEN RETURN false; END IF;
  ELSIF policy.mode='subscriber_only' THEN
    IF w.visibility IS DISTINCT FROM 'private' OR w.is_public IS DISTINCT FROM false THEN RETURN false; END IF;
  ELSE RETURN false;
  END IF;
  IF EXISTS (SELECT 1 FROM public.commerce_products c WHERE c.work_id = w.id
      AND c.product_type = 'work' AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL))
     THEN RETURN false; END IF;
  SELECT * INTO prior FROM public.parari_work_free_subscriptions
    WHERE work_id=p_work_id AND reader_id=p_reader_id FOR UPDATE;
  IF NOT FOUND OR prior.state='cancelled' OR prior.author_id IS DISTINCT FROM w.owner THEN evt := 'registered';
  ELSIF prior.email_fingerprint IS DISTINCT FROM p_email_fingerprint OR prior.share_notice_version IS DISTINCT FROM p_notice_version
    THEN evt := 'share_reconfirmed';
  END IF;

  IF evt IS NOT NULL THEN
    INSERT INTO public.parari_work_free_subscriptions(work_id,reader_id,author_id,state,share_notice_version,email_fingerprint)
      VALUES(p_work_id,p_reader_id,w.owner,'active',p_notice_version,p_email_fingerprint)
      ON CONFLICT(work_id,reader_id) DO UPDATE SET
        author_id=EXCLUDED.author_id,state='active',cancelled_at=NULL,
        registered_at=CASE WHEN evt='registered' THEN now() ELSE parari_work_free_subscriptions.registered_at END,
        share_consented_at=now(),share_notice_version=EXCLUDED.share_notice_version,
        email_fingerprint=EXCLUDED.email_fingerprint,updated_at=now();
    INSERT INTO public.parari_work_subscription_events(work_id,author_id,reader_id,event,notice_version,email_fingerprint)
      VALUES(p_work_id,w.owner,p_reader_id,evt,p_notice_version,p_email_fingerprint);
  END IF;

  -- Unchecked on a new work neither grants nor revokes author-wide consent.
  -- Explicit re-confirmation is needed for a changed verified email.
  IF p_marketing_opt_in THEN
    INSERT INTO public.parari_author_contact_permissions(author_id,reader_id,channel,purpose,state,email_fingerprint,notice_version)
      VALUES(w.owner,p_reader_id,'email','marketing','granted',p_email_fingerprint,p_notice_version)
      ON CONFLICT(author_id,reader_id,channel,purpose) DO UPDATE SET
        state='granted',email_fingerprint=EXCLUDED.email_fingerprint,notice_version=EXCLUDED.notice_version,changed_at=now()
      WHERE parari_author_contact_permissions.state <> 'granted'
         OR parari_author_contact_permissions.email_fingerprint IS DISTINCT FROM EXCLUDED.email_fingerprint
         OR parari_author_contact_permissions.notice_version IS DISTINCT FROM EXCLUDED.notice_version;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected > 0 THEN
      INSERT INTO public.parari_work_subscription_events(work_id,author_id,reader_id,event,notice_version,email_fingerprint)
        VALUES(p_work_id,w.owner,p_reader_id,'marketing_granted',p_notice_version,p_email_fingerprint);
    END IF;
  END IF;
  RETURN true;
END $$;


COMMIT;
