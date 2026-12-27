-- Independent, explicit author marketing grant. No table/receipt/entitlement
-- changes; same current permission and audit log as existing grant/revoke.
BEGIN;
CREATE FUNCTION public.parari_grant_subscription_marketing(
  p_kind text,p_work_id uuid,p_reader_id uuid,p_expected_author_id uuid,
  p_source_digest text,p_email_fingerprint text,p_notice_version text
) RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  w public.parari_books%ROWTYPE;
  s public.parari_work_free_subscriptions%ROWTYPE;
  n public.parari_newsletter_subscriptions%ROWTYPE;
  policy public.parari_work_subscription_policies%ROWTYPE;
  affected integer;
BEGIN
  IF p_kind IS NULL OR p_kind NOT IN ('work','newsletter') OR p_work_id IS NULL
    OR p_reader_id IS NULL OR p_expected_author_id IS NULL OR p_reader_id=p_expected_author_id
    OR p_source_digest IS NULL OR p_email_fingerprint IS NULL OR p_email_fingerprint !~ '^[a-f0-9]{64}$'
    OR p_notice_version IS DISTINCT FROM 'work-subscription-v1' THEN RETURN false; END IF;
  -- Respect the existing work-first lock order, then lock the existing receipt.
  SELECT * INTO w FROM public.parari_books WHERE id=p_work_id FOR UPDATE;
  IF NOT FOUND OR w.owner IS DISTINCT FROM p_expected_author_id OR w.is_deleted IS TRUE
    OR (w.expires_at IS NOT NULL AND w.expires_at<=now())
    OR encode(sha256(convert_to(coalesce(w.content,''),'UTF8')),'hex') IS DISTINCT FROM p_source_digest
    OR EXISTS (SELECT 1 FROM public.commerce_products c WHERE c.work_id=w.id
      AND c.product_type='work' AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL))
    THEN RETURN false; END IF;
  IF p_kind='work' THEN
    IF w.application_enabled IS TRUE THEN RETURN false; END IF;
    SELECT * INTO policy FROM public.parari_work_subscription_policies WHERE work_id=w.id;
    IF NOT FOUND OR NOT policy.enabled OR policy.author_id IS DISTINCT FROM w.owner THEN RETURN false; END IF;
    IF policy.mode='public_opt_in' THEN
      IF w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted') THEN RETURN false; END IF;
    ELSIF policy.mode='subscriber_only' THEN
      IF w.visibility IS DISTINCT FROM 'private' OR w.is_public IS DISTINCT FROM false THEN RETURN false; END IF;
    ELSE RETURN false; END IF;
    SELECT * INTO s FROM public.parari_work_free_subscriptions
      WHERE work_id=w.id AND reader_id=p_reader_id FOR UPDATE;
    IF NOT FOUND OR s.state IS DISTINCT FROM 'active' OR s.author_id IS DISTINCT FROM w.owner
      OR s.share_notice_version IS DISTINCT FROM 'work-subscription-v1'
      OR s.email_fingerprint IS DISTINCT FROM p_email_fingerprint THEN RETURN false; END IF;
  ELSE
    IF w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted')
      OR public.parari_is_newsletter_book(w.content) IS NOT TRUE THEN RETURN false; END IF;
    SELECT * INTO n FROM public.parari_newsletter_subscriptions
      WHERE book_id=w.id AND user_id=p_reader_id FOR UPDATE;
    IF NOT FOUND OR n.share_author_id IS DISTINCT FROM w.owner
      OR n.share_notice_version IS DISTINCT FROM 'newsletter-email-share-v1'
      OR n.share_email_fingerprint IS DISTINCT FROM p_email_fingerprint
      OR n.share_consented_at IS NULL OR n.share_revoked_at IS NOT NULL
      OR (public.parari_newsletter_free_policy(w.content) IS NOT TRUE
          AND public.parari_newsletter_paid_grant(w.id,p_reader_id) IS NOT TRUE)
      THEN RETURN false; END IF;
  END IF;
  -- Only the existing permission row and audit event may be written.
  INSERT INTO public.parari_author_contact_permissions(author_id,reader_id,channel,purpose,state,email_fingerprint,notice_version)
    VALUES(w.owner,p_reader_id,'email','marketing','granted',p_email_fingerprint,p_notice_version)
    ON CONFLICT(author_id,reader_id,channel,purpose) DO UPDATE SET
      state='granted',email_fingerprint=EXCLUDED.email_fingerprint,notice_version=EXCLUDED.notice_version,changed_at=now()
    WHERE parari_author_contact_permissions.state <> 'granted'
      OR parari_author_contact_permissions.email_fingerprint IS DISTINCT FROM EXCLUDED.email_fingerprint
      OR parari_author_contact_permissions.notice_version IS DISTINCT FROM EXCLUDED.notice_version;
  GET DIAGNOSTICS affected=ROW_COUNT;
  IF affected>0 THEN
    INSERT INTO public.parari_work_subscription_events(work_id,author_id,reader_id,event,notice_version,email_fingerprint)
      VALUES(w.id,w.owner,p_reader_id,'marketing_granted',p_notice_version,p_email_fingerprint);
  END IF;
  RETURN true;
END $$;
REVOKE ALL ON FUNCTION public.parari_grant_subscription_marketing(text,uuid,uuid,uuid,text,text,text)
  FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_grant_subscription_marketing(text,uuid,uuid,uuid,text,text,text)
  TO service_role;
COMMIT;
