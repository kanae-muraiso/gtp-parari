-- parari-dev only, approved test. Requires one active private and one
-- active legacy subscription fixture. No persisted changes; never run on production.
BEGIN;
SET LOCAL ROLE service_role;
DO $test$
DECLARE p public.parari_work_subscription_policies%ROWTYPE;
 l public.parari_work_subscription_policies%ROWTYPE;
 ps public.parari_work_free_subscriptions%ROWTYPE;
 ls public.parari_work_free_subscriptions%ROWTYPE;
 pd text; ld text; updated_fp text; ts timestamptz; new_reader uuid:=gen_random_uuid();
BEGIN
 SELECT * INTO STRICT p FROM public.parari_work_subscription_policies WHERE mode='subscriber_only' AND enabled LIMIT 1;
 SELECT * INTO STRICT l FROM public.parari_work_subscription_policies WHERE mode='public_opt_in' AND enabled LIMIT 1;
 SELECT * INTO STRICT ps FROM public.parari_work_free_subscriptions WHERE work_id=p.work_id AND state='active' LIMIT 1;
 SELECT * INTO STRICT ls FROM public.parari_work_free_subscriptions WHERE work_id=l.work_id AND state='active' LIMIT 1;
 SELECT encode(sha256(convert_to(coalesce(content,''),'UTF8')),'hex') INTO STRICT pd FROM public.parari_books WHERE id=p.work_id;
 SELECT encode(sha256(convert_to(coalesce(content,''),'UTF8')),'hex') INTO STRICT ld FROM public.parari_books WHERE id=l.work_id;
 updated_fp:=encode(sha256(convert_to(gen_random_uuid()::text,'UTF8')),'hex');
 IF NOT public.parari_work_subscription_reader_grant(p.work_id,ps.reader_id,p.author_id,pd) THEN RAISE EXCEPTION 'existing protected reader access failed'; END IF;
 IF NOT public.parari_register_work_subscription(p.work_id,ps.reader_id,p.author_id,pd,ps.email_fingerprint,'work-subscription-v1',false) THEN RAISE EXCEPTION 'private enrollment failed'; END IF;
 IF public.parari_register_work_subscription(l.work_id,new_reader,l.author_id,ld,ls.email_fingerprint,'work-subscription-v1',false) IS DISTINCT FROM false THEN RAISE EXCEPTION 'legacy new enrollment permitted'; END IF;
 IF public.parari_reconfirm_legacy_work_subscription(l.work_id,new_reader,l.author_id,ld,ls.email_fingerprint,'work-subscription-v1',false) IS DISTINCT FROM false THEN RAISE EXCEPTION 'legacy new reconfirmation permitted'; END IF;
 IF public.parari_set_work_subscription_policy(l.work_id,l.author_id,ld,'public_opt_in',true,'public_opt_in',true) IS DISTINCT FROM false THEN RAISE EXCEPTION 'legacy enable permitted'; END IF;
 IF NOT public.parari_reconfirm_legacy_work_subscription(l.work_id,ls.reader_id,l.author_id,ld,updated_fp,'work-subscription-v1',true) THEN RAISE EXCEPTION 'legacy existing reconfirmation failed'; END IF;
 SELECT registered_at INTO STRICT ts FROM public.parari_work_free_subscriptions WHERE work_id=l.work_id AND reader_id=ls.reader_id;
 IF ts IS DISTINCT FROM ls.registered_at THEN RAISE EXCEPTION 'registration date changed'; END IF;
 IF NOT public.parari_revoke_work_marketing(l.author_id,ls.reader_id) THEN RAISE EXCEPTION 'legacy marketing stop failed'; END IF;
 IF NOT public.parari_cancel_work_subscription(l.work_id,ls.reader_id) THEN RAISE EXCEPTION 'legacy cancel failed'; END IF;
 IF public.parari_register_work_subscription(l.work_id,ls.reader_id,l.author_id,ld,updated_fp,'work-subscription-v1',false) IS DISTINCT FROM false THEN RAISE EXCEPTION 'cancelled legacy rejoin permitted'; END IF;
 IF public.parari_reconfirm_legacy_work_subscription(l.work_id,ls.reader_id,l.author_id,ld,updated_fp,'work-subscription-v1',false) IS DISTINCT FROM false THEN RAISE EXCEPTION 'cancelled legacy reconfirmation permitted'; END IF;
 IF NOT public.parari_set_work_subscription_policy(l.work_id,l.author_id,ld,'public_opt_in',false,'public_opt_in',true) THEN RAISE EXCEPTION 'legacy disable failed'; END IF;
 IF public.parari_set_work_subscription_policy(l.work_id,l.author_id,ld,'public_opt_in',true,'public_opt_in',false) IS DISTINCT FROM false THEN RAISE EXCEPTION 'legacy reactivate permitted'; END IF;
 IF NOT public.parari_work_subscription_reader_grant(p.work_id,ps.reader_id,p.author_id,pd) THEN RAISE EXCEPTION 'existing private reader grant changed'; END IF;
END $test$;
ROLLBACK;
SELECT 'PASS: private enrollment and existing reader access, legacy fresh/join/enable denial, atomic reconfirmation with unchanged registration date, marketing withdrawal, cancellation, reactivation denial; rollback complete' AS result;
