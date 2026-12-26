-- 2026-12-26 JST | STEP 1: additive ordinary-work subscription foundation.
-- REVIEW ONLY: not in the automatic migration directory. Apply in a separate
-- approved migration, first to the isolated development database.
-- Existing work content, visibility, purchases and newsletter data are untouched.
BEGIN;

CREATE TABLE public.parari_work_subscription_policies (
  work_id uuid PRIMARY KEY REFERENCES public.parari_books(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  mode text NOT NULL CHECK (mode IN ('public_opt_in', 'subscriber_only')),
  enabled boolean NOT NULL DEFAULT false,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.parari_work_free_subscriptions (
  work_id uuid NOT NULL REFERENCES public.parari_books(id) ON DELETE CASCADE,
  reader_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  state text NOT NULL CHECK (state IN ('active', 'cancelled')),
  registered_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  share_consented_at timestamptz NOT NULL DEFAULT now(),
  share_notice_version text NOT NULL CHECK (length(share_notice_version) BETWEEN 1 AND 100),
  email_fingerprint text NOT NULL CHECK (email_fingerprint ~ '^[a-f0-9]{64}$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (work_id, reader_id),
  CHECK (reader_id <> author_id),
  CHECK ((state = 'active' AND cancelled_at IS NULL) OR (state = 'cancelled' AND cancelled_at IS NOT NULL))
);
CREATE INDEX parari_work_free_subscriptions_reader_idx ON public.parari_work_free_subscriptions(reader_id);
CREATE INDEX parari_work_free_subscriptions_author_idx ON public.parari_work_free_subscriptions(author_id,work_id,state);
CREATE TABLE public.parari_author_contact_permissions (
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reader_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  channel text NOT NULL CHECK (channel = 'email'),
  purpose text NOT NULL CHECK (purpose = 'marketing'),
  state text NOT NULL CHECK (state IN ('granted','revoked')),
  email_fingerprint text NOT NULL CHECK (email_fingerprint ~ '^[a-f0-9]{64}$'),
  notice_version text NOT NULL CHECK (length(notice_version) BETWEEN 1 AND 100),
  changed_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY(author_id,reader_id,channel,purpose),
  CHECK (author_id <> reader_id)
);
CREATE INDEX parari_author_contact_permissions_reader_idx ON public.parari_author_contact_permissions(reader_id);
CREATE TABLE public.parari_work_subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  work_id uuid REFERENCES public.parari_books(id) ON DELETE SET NULL,
  author_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  reader_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  event text NOT NULL CHECK (event IN ('registered','share_reconfirmed','cancelled','marketing_granted','marketing_revoked')),
  notice_version text,
  email_fingerprint text CHECK (email_fingerprint ~ '^[a-f0-9]{64}$'),
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX parari_work_subscription_events_author_idx ON public.parari_work_subscription_events(author_id,reader_id,occurred_at);
CREATE INDEX parari_work_subscription_events_reader_idx ON public.parari_work_subscription_events(reader_id);
CREATE INDEX parari_work_subscription_events_work_idx ON public.parari_work_subscription_events(work_id);

-- No direct browser access. Invoker RPCs are callable only by the trusted
-- server role, which verifies the bearer identity before invoking them.
ALTER TABLE public.parari_work_subscription_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parari_work_free_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parari_author_contact_permissions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parari_work_subscription_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parari_work_subscription_policies, public.parari_work_free_subscriptions,
  public.parari_author_contact_permissions, public.parari_work_subscription_events FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.parari_work_subscription_policies TO service_role;
GRANT SELECT, INSERT, UPDATE ON public.parari_work_free_subscriptions, public.parari_author_contact_permissions TO service_role;
GRANT SELECT, INSERT ON public.parari_work_subscription_events TO service_role;

-- Explicit POST confirmation is required in the future UI. This function is not
-- exposed to the browser. The author and source digest fence the precise work
-- inspected by the server's existing SSOT and sale classifiers.
CREATE FUNCTION public.parari_register_work_subscription(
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
     OR w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted')
     OR encode(sha256(convert_to(coalesce(w.content,''),'UTF8')),'hex') IS DISTINCT FROM p_source_digest
     THEN RETURN false; END IF;
  SELECT * INTO policy FROM public.parari_work_subscription_policies WHERE work_id = p_work_id;
  -- STEP 2 must land before subscriber_only enrollment/access can be enabled.
  IF NOT FOUND OR NOT policy.enabled OR policy.mode <> 'public_opt_in'
     OR policy.author_id IS DISTINCT FROM w.owner THEN RETURN false; END IF;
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

CREATE FUNCTION public.parari_cancel_work_subscription(p_work_id uuid,p_reader_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
DECLARE recipient uuid;
BEGIN
  UPDATE public.parari_work_free_subscriptions SET state='cancelled',cancelled_at=now(),updated_at=now()
    WHERE work_id=p_work_id AND reader_id=p_reader_id AND state='active' RETURNING author_id INTO recipient;
  IF FOUND THEN
    INSERT INTO public.parari_work_subscription_events(work_id,author_id,reader_id,event)
      VALUES(p_work_id,recipient,p_reader_id,'cancelled');
  END IF;
  RETURN true;
END $$;

CREATE FUNCTION public.parari_revoke_work_marketing(p_author_id uuid,p_reader_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  UPDATE public.parari_author_contact_permissions SET state='revoked',changed_at=now()
    WHERE author_id=p_author_id AND reader_id=p_reader_id AND channel='email' AND purpose='marketing' AND state='granted';
  IF FOUND THEN
    INSERT INTO public.parari_work_subscription_events(author_id,reader_id,event)
      VALUES(p_author_id,p_reader_id,'marketing_revoked');
  END IF;
  RETURN true;
END $$;

REVOKE ALL ON FUNCTION public.parari_register_work_subscription(uuid,uuid,uuid,text,text,text,boolean) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.parari_cancel_work_subscription(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
REVOKE ALL ON FUNCTION public.parari_revoke_work_marketing(uuid,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_register_work_subscription(uuid,uuid,uuid,text,text,text,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.parari_cancel_work_subscription(uuid,uuid) TO service_role;
GRANT EXECUTE ON FUNCTION public.parari_revoke_work_marketing(uuid,uuid) TO service_role;
COMMIT;
