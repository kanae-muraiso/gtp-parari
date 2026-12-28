-- Ordinary PAGE/BOOK enrollment only. No data, tables, enum, RLS, or reader
-- grants changed. Preserve historical public receipts and independent consent.
-- Review and verify in parari-dev before production; no automatic deployment.
BEGIN;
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
  -- A historical public subscription may only refresh an already-active receipt.
  -- The existing row lock serializes cancellation and reconfirmation.
  IF policy.mode='public_opt_in' AND (NOT FOUND OR prior.state IS DISTINCT FROM 'active' OR prior.author_id IS DISTINCT FROM w.owner) THEN RETURN false; END IF;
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

CREATE OR REPLACE FUNCTION public.parari_set_work_subscription_policy(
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
 -- Legacy policies can be disabled but never created or enabled again.
 IF p_mode<>'subscriber_only' THEN RETURN false; END IF;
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

-- The current application uses this separate RPC for legacy consent refresh.
-- An older database without this migration fails closed instead of calling
-- the previous enrollment RPC. Never changes the original registration date.
CREATE FUNCTION public.parari_reconfirm_legacy_work_subscription(
 p_work_id uuid,p_reader_id uuid,p_expected_author_id uuid,p_source_digest text,
 p_email_fingerprint text,p_notice_version text,p_marketing_opt_in boolean
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
BEGIN
 PERFORM 1 FROM public.parari_books w WHERE w.id=p_work_id AND w.owner=p_expected_author_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.parari_work_subscription_policies p WHERE p.work_id=p_work_id
   AND p.author_id=p_expected_author_id AND p.mode='public_opt_in' AND p.enabled) THEN RETURN false; END IF;
 PERFORM 1 FROM public.parari_work_free_subscriptions s WHERE s.work_id=p_work_id AND s.reader_id=p_reader_id
   AND s.state='active' AND s.author_id=p_expected_author_id FOR UPDATE;
 IF NOT FOUND THEN RETURN false; END IF;
 RETURN public.parari_register_work_subscription(p_work_id,p_reader_id,p_expected_author_id,p_source_digest,
   p_email_fingerprint,p_notice_version,p_marketing_opt_in);
END $$;
REVOKE ALL ON FUNCTION public.parari_reconfirm_legacy_work_subscription(uuid,uuid,uuid,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_reconfirm_legacy_work_subscription(uuid,uuid,uuid,text,text,text,boolean) TO service_role;

COMMIT;
