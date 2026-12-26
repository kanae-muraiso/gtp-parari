-- Customer contacts STEP 3 (review-only migration, apply explicitly).
-- Existing subscription rows/rights, work registration RPC and marketing
-- withdrawal RPC are untouched. No backfill or inferred consent.
BEGIN;
ALTER TABLE public.parari_newsletter_subscriptions
  ADD COLUMN share_author_id uuid,
  ADD COLUMN share_notice_version text,
  ADD COLUMN share_email_fingerprint text,
  ADD COLUMN share_consented_at timestamptz,
  ADD COLUMN share_revoked_at timestamptz;
-- Legacy installations grant SELECT/INSERT/DELETE but not UPDATE. Limit new
-- write permission to receipt columns; no new membership mutation privilege.
GRANT UPDATE (share_author_id,share_notice_version,share_email_fingerprint,
              share_consented_at,share_revoked_at)
  ON public.parari_newsletter_subscriptions TO service_role;
-- Recipient is a historical snapshot, not an ownership source. No FK that
-- would prevent account deletion or silently null only part of the evidence.
ALTER TABLE public.parari_newsletter_subscriptions
  ADD CONSTRAINT parari_newsletter_contact_share_receipt_check CHECK (
    (share_author_id IS NULL AND share_notice_version IS NULL AND share_email_fingerprint IS NULL
     AND share_consented_at IS NULL AND share_revoked_at IS NULL)
    OR
    (share_author_id IS NOT NULL AND share_author_id <> user_id
     AND share_notice_version IS NOT NULL AND length(share_notice_version) BETWEEN 1 AND 100
     AND share_email_fingerprint IS NOT NULL AND share_email_fingerprint ~ '^[a-f0-9]{64}$'
     AND share_consented_at IS NOT NULL
     AND (share_revoked_at IS NULL OR share_revoked_at >= share_consented_at))
  );

-- Append evidence to the existing immutable-by-service work event history.
-- This is an audit log, never a second source of current permission.
DO $$ DECLARE labels text[]; BEGIN
  SELECT array_agg(m[1] ORDER BY m[1]) INTO labels
    FROM pg_constraint c CROSS JOIN LATERAL regexp_matches(pg_get_constraintdef(c.oid), '''([^'']+)''', 'g') m
    WHERE c.conrelid='public.parari_work_subscription_events'::regclass
      AND c.conname='parari_work_subscription_events_event_check';
  IF labels IS DISTINCT FROM ARRAY['cancelled','marketing_granted','marketing_revoked','registered','share_reconfirmed']::text[]
  THEN RAISE EXCEPTION 'Existing work event constraint changed; reconcile before applying'; END IF;
END $$;
ALTER TABLE public.parari_work_subscription_events
  DROP CONSTRAINT parari_work_subscription_events_event_check,
  ADD CONSTRAINT parari_work_subscription_events_event_check
    CHECK (event IN ('registered','share_reconfirmed','cancelled','marketing_granted','marketing_revoked',
                     'newsletter_share_granted','newsletter_share_revoked'));

-- Only authenticated server adapters may call this. Existing joins remain
-- unchanged; a future explicit-consent join reuses the exact current enrollment
-- RPC in this transaction, including its 100-reader cap.
CREATE FUNCTION public.parari_newsletter_contact_consent(
  p_action text,p_book_id uuid,p_reader_id uuid,p_expected_author_id uuid,
  p_source_digest text,p_email_fingerprint text,p_share_notice_version text,
  p_marketing_opt_in boolean,p_marketing_notice_version text
) RETURNS text LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
  w public.parari_books%ROWTYPE;
  s public.parari_newsletter_subscriptions%ROWTYPE;
  affected integer;
BEGIN
  IF p_reader_id IS NULL OR p_book_id IS NULL OR p_action IS NULL
     OR p_action NOT IN ('grant','join','revoke') THEN RETURN 'invalid'; END IF;
  -- Same work-first lock order as the established newsletter join RPC.
  SELECT * INTO w FROM public.parari_books WHERE id=p_book_id FOR UPDATE;
  IF NOT FOUND THEN RETURN 'unavailable'; END IF;

  IF p_action='revoke' THEN
    -- Withdrawal is deliberately possible after an email/owner/policy change.
    -- It neither unsubscribes nor revokes author-wide marketing.
    UPDATE public.parari_newsletter_subscriptions SET share_revoked_at=now()
      WHERE book_id=p_book_id AND user_id=p_reader_id AND share_consented_at IS NOT NULL
        AND share_revoked_at IS NULL RETURNING * INTO s;
    IF FOUND THEN
      INSERT INTO public.parari_work_subscription_events(work_id,author_id,reader_id,event,notice_version,email_fingerprint)
        VALUES(p_book_id,s.share_author_id,p_reader_id,'newsletter_share_revoked',s.share_notice_version,s.share_email_fingerprint);
    END IF;
    RETURN 'revoked';
  END IF;

  IF p_expected_author_id IS NULL OR p_expected_author_id=p_reader_id
     OR p_email_fingerprint IS NULL OR p_email_fingerprint !~ '^[a-f0-9]{64}$'
     OR p_share_notice_version IS DISTINCT FROM 'newsletter-email-share-v1'
     OR p_marketing_opt_in IS NULL
     OR (p_marketing_opt_in AND p_marketing_notice_version IS DISTINCT FROM 'work-subscription-v1')
     OR p_source_digest IS NULL THEN RETURN 'invalid'; END IF;
  IF w.owner IS DISTINCT FROM p_expected_author_id OR w.is_deleted IS TRUE
     OR (w.expires_at IS NOT NULL AND w.expires_at<=now())
     OR w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted')
     OR public.parari_is_newsletter_book(w.content) IS NOT TRUE
     OR encode(sha256(convert_to(coalesce(w.content,''),'UTF8')),'hex') IS DISTINCT FROM p_source_digest
     OR EXISTS (SELECT 1 FROM public.commerce_products c WHERE c.work_id=w.id
         AND c.product_type='work' AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL))
     THEN RETURN 'unavailable'; END IF;

  IF p_action='join' THEN
    IF public.parari_newsletter_free_policy(w.content) IS NOT TRUE THEN RETURN 'unavailable'; END IF;
    IF public.parari_join_newsletter(p_book_id,p_reader_id) IS NOT TRUE THEN RETURN 'limit'; END IF;
  END IF;
  SELECT * INTO s FROM public.parari_newsletter_subscriptions
    WHERE book_id=p_book_id AND user_id=p_reader_id FOR UPDATE;
  IF NOT FOUND THEN
    IF p_action='join' THEN RAISE EXCEPTION 'Consent enrollment missing after join'; END IF;
    RETURN 'unavailable';
  END IF;
  -- Current membership is necessary but not enough when paid-only.
  IF public.parari_newsletter_free_policy(w.content) IS NOT TRUE
     AND public.parari_newsletter_paid_grant(p_book_id,p_reader_id) IS NOT TRUE
     THEN RETURN 'unavailable'; END IF;
  IF s.share_author_id IS DISTINCT FROM w.owner OR s.share_notice_version IS DISTINCT FROM p_share_notice_version
     OR s.share_email_fingerprint IS DISTINCT FROM p_email_fingerprint
     OR s.share_consented_at IS NULL OR s.share_revoked_at IS NOT NULL THEN
    UPDATE public.parari_newsletter_subscriptions
      SET share_author_id=w.owner,share_notice_version=p_share_notice_version,
          share_email_fingerprint=p_email_fingerprint,share_consented_at=now(),share_revoked_at=NULL
      WHERE book_id=p_book_id AND user_id=p_reader_id;
    INSERT INTO public.parari_work_subscription_events(work_id,author_id,reader_id,event,notice_version,email_fingerprint)
      VALUES(p_book_id,w.owner,p_reader_id,'newsletter_share_granted',p_share_notice_version,p_email_fingerprint);
  END IF;

  -- Same author-wide table, purpose, channel, notice, and idempotent grant
  -- semantics as ordinary works. Unchecked never grants OR revokes.
  IF p_marketing_opt_in THEN
    INSERT INTO public.parari_author_contact_permissions(author_id,reader_id,channel,purpose,state,email_fingerprint,notice_version)
      VALUES(w.owner,p_reader_id,'email','marketing','granted',p_email_fingerprint,p_marketing_notice_version)
      ON CONFLICT(author_id,reader_id,channel,purpose) DO UPDATE SET
        state='granted',email_fingerprint=EXCLUDED.email_fingerprint,notice_version=EXCLUDED.notice_version,changed_at=now()
      WHERE parari_author_contact_permissions.state <> 'granted'
        OR parari_author_contact_permissions.email_fingerprint IS DISTINCT FROM EXCLUDED.email_fingerprint
        OR parari_author_contact_permissions.notice_version IS DISTINCT FROM EXCLUDED.notice_version;
    GET DIAGNOSTICS affected = ROW_COUNT;
    IF affected>0 THEN
      INSERT INTO public.parari_work_subscription_events(work_id,author_id,reader_id,event,notice_version,email_fingerprint)
        VALUES(p_book_id,w.owner,p_reader_id,'marketing_granted',p_marketing_notice_version,p_email_fingerprint);
    END IF;
  END IF;
  RETURN 'saved';
END $$;
REVOKE ALL ON FUNCTION public.parari_newsletter_contact_consent(text,uuid,uuid,uuid,text,text,text,boolean,text)
 FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_newsletter_contact_consent(text,uuid,uuid,uuid,text,text,text,boolean,text)
 TO service_role;
-- Keep existing RLS/ACL; migration must fail if a direct client grant exists.
DO $$ BEGIN
  IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid='public.parari_newsletter_subscriptions'::regclass)
    OR has_table_privilege('anon','public.parari_newsletter_subscriptions','SELECT,INSERT,UPDATE,DELETE')
    OR has_table_privilege('authenticated','public.parari_newsletter_subscriptions','SELECT,INSERT,UPDATE,DELETE')
  THEN RAISE EXCEPTION 'Newsletter receipt table must remain server-only'; END IF;
END $$;
COMMIT;
