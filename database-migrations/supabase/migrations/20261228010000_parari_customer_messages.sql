-- 2026-12-28 JST | PART: customer MESSAGE authorization.
-- Add only relationship references and independently chosen inbox preferences.
-- Existing work, subscription, payment, email consent and message rows are untouched.
BEGIN;
DO $$ BEGIN
 IF (SELECT pg_get_constraintdef(oid) FROM pg_constraint WHERE conrelid='public.message_thread_contexts'::regclass AND conname='message_thread_contexts_type_check')
 IS DISTINCT FROM 'CHECK ((context_type = ANY (ARRAY[''application''::text, ''calendar''::text, ''membership''::text, ''collaboration''::text])))'
 THEN RAISE EXCEPTION 'Unexpected MESSAGE context constraint; reconcile before migration'; END IF;
END $$;
ALTER TABLE public.message_thread_contexts DROP CONSTRAINT message_thread_contexts_type_check,
 ADD CONSTRAINT message_thread_contexts_type_check CHECK(context_type IN ('application','calendar','membership','collaboration','work_subscription','newsletter_subscription','work_purchase'));
ALTER TABLE public.messages ADD COLUMN customer_request_id uuid;
CREATE UNIQUE INDEX parari_customer_message_request_unique ON public.messages(sender_user_id,customer_request_id) WHERE customer_request_id IS NOT NULL;
CREATE TABLE public.parari_customer_message_preferences (
 user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
 accepting boolean NOT NULL DEFAULT false
);
CREATE TABLE public.parari_customer_message_blocks (
 blocker_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 blocked_user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 PRIMARY KEY(blocker_user_id,blocked_user_id), CHECK(blocker_user_id<>blocked_user_id)
);
ALTER TABLE public.parari_customer_message_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.parari_customer_message_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.parari_customer_message_preferences,public.parari_customer_message_blocks FROM PUBLIC,anon,authenticated,service_role;
GRANT SELECT,INSERT,UPDATE ON public.parari_customer_message_preferences TO service_role;
GRANT SELECT,INSERT,DELETE ON public.parari_customer_message_blocks TO service_role;

-- One user lock namespace, shared by setting changes and both parties' sends.
CREATE FUNCTION public.parari_customer_message_settings(p_actor uuid,p_accepting boolean,p_thread uuid,p_blocked boolean)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE other_id uuid;
BEGIN
 IF p_actor IS NULL OR (p_thread IS NULL AND p_blocked IS NOT NULL) OR (p_thread IS NOT NULL AND p_accepting IS NOT NULL) THEN RETURN NULL; END IF;
 IF p_thread IS NOT NULL THEN
  SELECT CASE WHEN t.user_a_id=p_actor THEN t.user_b_id ELSE t.user_a_id END INTO other_id
   FROM public.message_threads t WHERE t.id=p_thread AND p_actor IN (t.user_a_id,t.user_b_id)
   AND EXISTS(SELECT 1 FROM public.message_thread_contexts c WHERE c.thread_id=t.id AND c.context_type IN ('work_subscription','newsletter_subscription','work_purchase'));
  IF NOT FOUND THEN RETURN NULL; END IF;
 END IF;
 IF p_accepting IS NOT NULL OR p_blocked IS NOT NULL THEN
  PERFORM pg_advisory_xact_lock(hashtextextended('parari-customer-message:'||p_actor::text,0));
 END IF;
 IF p_accepting IS NOT NULL THEN
  INSERT INTO public.parari_customer_message_preferences(user_id,accepting) VALUES(p_actor,p_accepting)
   ON CONFLICT(user_id) DO UPDATE SET accepting=EXCLUDED.accepting;
 ELSIF p_blocked IS TRUE THEN
  INSERT INTO public.parari_customer_message_blocks VALUES(p_actor,other_id) ON CONFLICT DO NOTHING;
 ELSIF p_blocked IS FALSE THEN
  DELETE FROM public.parari_customer_message_blocks WHERE blocker_user_id=p_actor AND blocked_user_id=other_id;
 END IF;
 RETURN jsonb_build_object('accepting',coalesce((SELECT accepting FROM public.parari_customer_message_preferences WHERE user_id=p_actor),false),
  'blockedByMe',EXISTS(SELECT 1 FROM public.parari_customer_message_blocks WHERE blocker_user_id=p_actor AND blocked_user_id=other_id));
END $$;

-- The same operation previews eligibility (body NULL; no writes) and sends
-- atomically. A direct-thread send must reference an already attached context.
-- Caller is authenticated server adapter; all UUIDs are independently checked.
CREATE FUNCTION public.parari_customer_message(p_actor uuid,p_kind text,p_source uuid,p_reader uuid,p_expected_other uuid,
 p_thread uuid,p_digest text,p_body text,p_request uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE
 w public.parari_books%ROWTYPE;
 s public.parari_work_free_subscriptions%ROWTYPE;
 n public.parari_newsletter_subscriptions%ROWTYPE;
 policy public.parari_work_subscription_policies%ROWTYPE;
 purchase public.commerce_purchases%ROWTYPE;
 product public.commerce_products%ROWTYPE;
 t public.message_threads%ROWTYPE;
 m public.messages%ROWTYPE;
 v_author_id uuid; v_reader_id uuid; v_work_id uuid; other_id uuid; first_id uuid; second_id uuid;
 linked boolean:=false; permitted boolean:=false; paid boolean:=false; own_block boolean:=false; both_block boolean:=false;
BEGIN
 IF p_actor IS NULL OR p_source IS NULL OR p_kind IS NULL OR p_kind NOT IN ('work_subscription','newsletter_subscription','work_purchase')
 OR (p_body IS NOT NULL AND (p_request IS NULL OR p_expected_other IS NULL OR length(btrim(p_body)) NOT BETWEEN 1 AND 2000))
 THEN RETURN NULL; END IF;
 -- Resolve candidate pair, then lock settings in deterministic order; all
 -- source records are subsequently re-read and locked before any insert.
 IF p_kind='work_purchase' THEN
  SELECT * INTO purchase FROM public.commerce_purchases WHERE id=p_source;
  IF NOT FOUND THEN RETURN NULL; END IF;
  v_author_id:=purchase.owner_user_id;v_reader_id:=purchase.buyer_user_id;
  SELECT c.work_id INTO v_work_id FROM public.commerce_products c WHERE c.id=purchase.product_id;
 ELSE
  v_work_id:=p_source;v_reader_id:=coalesce(p_reader,p_actor);
  SELECT b.owner INTO v_author_id FROM public.parari_books b WHERE b.id=v_work_id;
 END IF;
 IF v_author_id IS NULL OR v_reader_id IS NULL OR v_work_id IS NULL OR v_author_id=v_reader_id OR p_actor NOT IN(v_author_id,v_reader_id)
 THEN RETURN NULL; END IF;
 other_id:=CASE WHEN p_actor=v_author_id THEN v_reader_id ELSE v_author_id END;
 IF p_expected_other IS NOT NULL AND p_expected_other<>other_id THEN RETURN NULL; END IF;
 first_id:=least(v_author_id,v_reader_id);second_id:=greatest(v_author_id,v_reader_id);
 PERFORM pg_advisory_xact_lock(hashtextextended('parari-customer-message:'||first_id::text,0));
 PERFORM pg_advisory_xact_lock(hashtextextended('parari-customer-message:'||second_id::text,0));
 SELECT * INTO t FROM public.message_threads WHERE user_a_id=first_id AND user_b_id=second_id;
 IF p_thread IS NOT NULL AND (t.id IS DISTINCT FROM p_thread) THEN RETURN NULL; END IF;
 linked:=EXISTS(SELECT 1 FROM public.message_thread_contexts WHERE thread_id=t.id AND context_type=p_kind AND context_id=p_source AND status='active'
  AND user_a_role=CASE WHEN first_id=v_author_id THEN 'customer_author' ELSE 'customer_reader' END
  AND user_b_role=CASE WHEN second_id=v_author_id THEN 'customer_author' ELSE 'customer_reader' END);
 IF p_thread IS NOT NULL AND NOT linked THEN RETURN NULL; END IF;
 -- Work-first locking is the same order as subscription policy and enrollment
 -- routines. No content is returned to the browser.
 SELECT * INTO w FROM public.parari_books WHERE id=v_work_id FOR SHARE;
 IF NOT FOUND OR w.owner IS DISTINCT FROM v_author_id OR w.is_deleted IS TRUE OR (w.expires_at IS NOT NULL AND w.expires_at<=now())
 OR p_digest IS DISTINCT FROM encode(sha256(convert_to(coalesce(w.content,''),'UTF8')),'hex')
 THEN RETURN NULL; END IF;
 IF p_kind='work_subscription' THEN
  IF w.application_enabled IS TRUE OR EXISTS(SELECT 1 FROM public.commerce_products c WHERE c.work_id=w.id AND c.product_type='work' AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL)) THEN RETURN NULL; END IF;
  SELECT p.* INTO policy FROM public.parari_work_subscription_policies p WHERE p.work_id=w.id;
  IF NOT FOUND OR NOT policy.enabled OR policy.author_id IS DISTINCT FROM v_author_id THEN RETURN NULL; END IF;
  SELECT r.* INTO s FROM public.parari_work_free_subscriptions r WHERE r.work_id=w.id AND r.reader_id=v_reader_id FOR SHARE;
  IF NOT FOUND OR s.author_id IS DISTINCT FROM v_author_id OR s.state IS DISTINCT FROM 'active' THEN RETURN NULL; END IF;
  IF policy.mode='subscriber_only' THEN
   IF public.parari_work_subscription_reader_grant(w.id,v_reader_id,v_author_id,p_digest) IS NOT TRUE THEN RETURN NULL; END IF;
  ELSIF policy.mode='public_opt_in' THEN
   IF w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted') THEN RETURN NULL; END IF;
  ELSE RETURN NULL; END IF;
 ELSIF p_kind='newsletter_subscription' THEN
  IF w.visibility IS NULL OR w.visibility NOT IN ('public','unlisted') OR public.parari_is_newsletter_book(w.content) IS NOT TRUE
   OR EXISTS(SELECT 1 FROM public.commerce_products c WHERE c.work_id=w.id AND c.product_type='work' AND (c.active IS TRUE OR c.listing_visibility IS NOT NULL)) THEN RETURN NULL; END IF;
  SELECT * INTO n FROM public.parari_newsletter_subscriptions WHERE book_id=w.id AND user_id=v_reader_id FOR SHARE;
  -- Lock exact ledger rows before using the existing paid-grant predicate.
  PERFORM 1 FROM public.commerce_products p JOIN public.commerce_entitlements e ON e.product_id=p.id
   JOIN public.commerce_subscriptions c ON c.product_id=p.id AND c.provider_subscription_id=e.source_subscription_id AND c.buyer_user_id=e.user_id AND c.owner_user_id=p.owner_user_id
   WHERE p.work_id=w.id AND p.owner_user_id=v_author_id AND e.user_id=v_reader_id AND p.product_type='recurring'
   ORDER BY p.id,e.id,c.id FOR SHARE OF p,e,c;
  paid:=public.parari_newsletter_paid_grant(w.id,v_reader_id);
  IF NOT paid AND (n.user_id IS NULL OR public.parari_newsletter_free_policy(w.content) IS NOT TRUE) THEN RETURN NULL; END IF;
  -- A legacy free subscriber without matching author evidence may explicitly
  -- contact the current author, but is never exposed by author initiation.
  IF NOT paid AND NOT linked AND p_actor=v_author_id AND n.share_author_id IS DISTINCT FROM v_author_id THEN RETURN NULL; END IF;
 ELSIF p_kind='work_purchase' THEN
  SELECT * INTO purchase FROM public.commerce_purchases WHERE id=p_source FOR SHARE;
  IF NOT FOUND OR purchase.owner_user_id IS DISTINCT FROM v_author_id OR purchase.buyer_user_id IS DISTINCT FROM v_reader_id
   OR purchase.status IS DISTINCT FROM 'paid' OR purchase.completed_at IS NULL THEN RETURN NULL; END IF;
  SELECT * INTO product FROM public.commerce_products WHERE id=purchase.product_id FOR SHARE;
  IF NOT FOUND OR product.work_id IS DISTINCT FROM w.id OR product.owner_user_id IS DISTINCT FROM v_author_id OR product.product_type IS DISTINCT FROM 'work' OR product.billing_interval IS DISTINCT FROM 'one_time' THEN RETURN NULL; END IF;
  PERFORM 1 FROM public.commerce_entitlements e WHERE e.source_purchase_id=purchase.id AND e.product_id=product.id AND e.work_id=w.id AND e.user_id=v_reader_id
   AND e.status='active' AND e.starts_at<=now() AND (e.expires_at IS NULL OR e.expires_at>now()) AND (e.remaining_uses IS NULL OR e.remaining_uses>0) FOR SHARE;
  IF NOT FOUND THEN RETURN NULL; END IF;
 END IF;
 own_block:=EXISTS(SELECT 1 FROM public.parari_customer_message_blocks WHERE blocker_user_id=p_actor AND blocked_user_id=other_id);
 both_block:=own_block OR EXISTS(SELECT 1 FROM public.parari_customer_message_blocks WHERE blocker_user_id=other_id AND blocked_user_id=p_actor);
 permitted:=NOT both_block AND (linked OR coalesce((SELECT accepting FROM public.parari_customer_message_preferences WHERE user_id=other_id),false));
 IF p_actor=v_author_id AND NOT linked AND NOT permitted THEN RETURN NULL; END IF;
 IF p_body IS NULL THEN RETURN jsonb_build_object('threadId',t.id,'counterpartId',other_id,'readerId',v_reader_id,'authorId',v_author_id,'canSend',permitted,'blockedByMe',own_block); END IF;
 IF NOT permitted THEN RETURN NULL; END IF;
 -- A retry returns the same message, never a duplicate. Scope id to pair.
 SELECT * INTO m FROM public.messages WHERE sender_user_id=p_actor AND customer_request_id=p_request;
 IF FOUND THEN
  IF t.id IS NULL OR m.thread_id<>t.id OR m.body<>btrim(p_body) THEN RETURN NULL; END IF;
  RETURN jsonb_build_object('threadId',t.id,'message',jsonb_build_object('id',m.id,'body',m.body,'created_at',m.created_at,'is_mine',true));
 END IF;
 -- Bounded per-sender rate; old APPLICATION remains untouched.
 IF (SELECT count(*) FROM public.messages WHERE sender_user_id=p_actor AND customer_request_id IS NOT NULL AND created_at>now()-interval '1 minute')>=20 THEN RETURN NULL; END IF;
 IF t.id IS NULL THEN
  INSERT INTO public.message_threads(user_a_id,user_b_id) VALUES(first_id,second_id)
   ON CONFLICT(user_a_id,user_b_id) DO UPDATE SET user_a_id=EXCLUDED.user_a_id RETURNING * INTO t;
 END IF;
 INSERT INTO public.message_thread_contexts(thread_id,context_type,context_id,relationship_type,status,ended_at,user_a_role,user_b_role)
 VALUES(t.id,p_kind,p_source,p_kind,'active',NULL,CASE WHEN first_id=v_author_id THEN 'customer_author' ELSE 'customer_reader' END,CASE WHEN second_id=v_author_id THEN 'customer_author' ELSE 'customer_reader' END)
 ON CONFLICT(thread_id,context_type,context_id) DO UPDATE SET status='active',ended_at=NULL,user_a_role=EXCLUDED.user_a_role,user_b_role=EXCLUDED.user_b_role;
 INSERT INTO public.messages(thread_id,sender_user_id,body,customer_request_id) VALUES(t.id,p_actor,btrim(p_body),p_request) RETURNING * INTO m;
 UPDATE public.message_threads SET last_message_at=m.created_at,last_message_body=m.body,last_sender_user_id=p_actor,updated_at=m.created_at WHERE id=t.id;
 RETURN jsonb_build_object('threadId',t.id,'message',jsonb_build_object('id',m.id,'body',m.body,'created_at',m.created_at,'is_mine',true));
END $$;
REVOKE ALL ON FUNCTION public.parari_customer_message_settings(uuid,boolean,uuid,boolean),public.parari_customer_message(uuid,text,uuid,uuid,uuid,uuid,text,text,uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION public.parari_customer_message_settings(uuid,boolean,uuid,boolean),public.parari_customer_message(uuid,text,uuid,uuid,uuid,uuid,text,text,uuid) TO service_role;
COMMIT;
