-- Free newsletter subscriptions are business relationships, not a second content source.
CREATE TABLE public.parari_newsletter_subscriptions (
  book_id uuid NOT NULL REFERENCES public.parari_books(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (book_id,user_id)
);
CREATE INDEX parari_newsletter_subscriptions_user_idx
  ON public.parari_newsletter_subscriptions(user_id,created_at DESC);
ALTER TABLE public.parari_newsletter_subscriptions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parari_newsletter_subscriptions FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, DELETE ON public.parari_newsletter_subscriptions TO service_role;
-- Only the server may call this. It has validated the actual BOOK and issue
-- relationship from saved SSOT and verified the authenticated user.
-- Row locking serializes simultaneous signups so a publication cannot exceed the free cap.
CREATE FUNCTION public.parari_join_newsletter(p_book_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.parari_books
    WHERE id=p_book_id AND visibility='public' AND is_deleted IS NOT TRUE
    AND (expires_at IS NULL OR expires_at>now()) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Newsletter unavailable'; END IF;
  IF EXISTS(SELECT 1 FROM public.parari_newsletter_subscriptions WHERE book_id=p_book_id AND user_id=p_user_id) THEN
    RETURN true;
  END IF;
  IF (SELECT count(*) FROM public.parari_newsletter_subscriptions WHERE book_id=p_book_id)>=100 THEN
    RETURN false;
  END IF;
  INSERT INTO public.parari_newsletter_subscriptions(book_id,user_id)
    VALUES(p_book_id,p_user_id) ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;
REVOKE ALL ON FUNCTION public.parari_join_newsletter(uuid,uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.parari_join_newsletter(uuid,uuid) TO service_role;
