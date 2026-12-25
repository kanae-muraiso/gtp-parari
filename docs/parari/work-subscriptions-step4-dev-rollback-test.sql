-- STEP 4 | isolated parari-dev only. All synthetic rows roll back.
DO $test$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid(); n uuid:=gen_random_uuid();
 w uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
 src text:='[PAGE]'||chr(10)||'title: STEP4 synthetic'||chr(10)||'[TEXT]'||chr(10)||'Test only';
 dg text:=encode(sha256(convert_to(src,'UTF8')),'hex');
 fp text:=encode(sha256(convert_to('synthetic verified email','UTF8')),'hex');
 f2 text:=encode(sha256(convert_to('synthetic other email','UTF8')),'hex');
 notice text:='work-subscription-v1';
BEGIN
 PERFORM set_config('plpgsql.check_asserts','on',true);
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at)
   SELECT id,'step4-'||id::text||'@example.invalid',now() FROM unnest(ARRAY[a,b,r,n]) id;
  INSERT INTO public.parari_books(id,owner,title,stable_slug,content,visibility,is_public,show_in_profile_works)
    VALUES(w,a,'STEP4 test one','step4-'||w::text,src,'private',false,false),
          (v,b,'STEP4 test two','step4-'||v::text,src,'public',true,false);
  SET LOCAL ROLE service_role;
  ASSERT public.parari_set_work_subscription_policy(w,a,dg,'subscriber_only',true,null,false);
  ASSERT public.parari_set_work_subscription_policy(v,b,dg,'public_opt_in',true,null,false);
  ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,true);
  ASSERT public.parari_register_work_subscription(w,n,a,dg,f2,notice,false);
  ASSERT public.parari_register_work_subscription(v,r,b,dg,fp,notice,true);
  ASSERT (SELECT count(*)=2 FROM public.parari_work_free_subscriptions WHERE work_id=w AND author_id=a AND state='active'), 'scope';
  ASSERT (SELECT count(*)=1 FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r AND state='granted'), 'opted in';
  ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=n AND state='granted'), 'nonconsenting not marketing';
  ASSERT public.parari_revoke_work_marketing(a,r);
  ASSERT (SELECT state='revoked' FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'withdrawal';
  ASSERT public.parari_work_subscription_reader_grant(w,r,a,dg), 'withdrawal keeps reading';
  ASSERT (SELECT state='granted' FROM public.parari_author_contact_permissions WHERE author_id=b AND reader_id=r), 'other author unchanged';
  ASSERT public.parari_cancel_work_subscription(v,r);
  ASSERT (SELECT state='granted' FROM public.parari_author_contact_permissions WHERE author_id=b AND reader_id=r), 'cancel not implicit withdrawal';
  ASSERT public.parari_revoke_work_marketing(b,r), 'can revoke after last cancellation';
  ASSERT (SELECT state='revoked' FROM public.parari_author_contact_permissions WHERE author_id=b AND reader_id=r);
  ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false);
  ASSERT (SELECT state='revoked' FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'unchecked does not regrant';
  RESET ROLE;
  PERFORM set_config('request.jwt.claim.sub',a::text,true);
  PERFORM set_config('request.jwt.claims',jsonb_build_object('sub',a::text,'role','authenticated')::text,true);
  SET LOCAL ROLE authenticated;
  BEGIN PERFORM 1 FROM public.parari_work_free_subscriptions; RAISE EXCEPTION 'client can read receipts'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM 1 FROM public.parari_author_contact_permissions; RAISE EXCEPTION 'client can read permissions'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  BEGIN PERFORM public.parari_revoke_work_marketing(b,r); RAISE EXCEPTION 'client can revoke other reader'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
  RESET ROLE;
  ASSERT (SELECT count(*)=0 FROM public.parari_newsletter_subscriptions WHERE user_id IN(r,n)), 'newsletter not modified';
  ASSERT (SELECT count(*)=0 FROM public.application_entries WHERE user_id IN(r,n)), 'application not modified';
  RAISE SQLSTATE 'P7777' USING MESSAGE='STEP4_EXPECTED_ROLLBACK';
 EXCEPTION WHEN SQLSTATE 'P7777' THEN
  IF SQLERRM<>'STEP4_EXPECTED_ROLLBACK' THEN RAISE; END IF;
 END;
 ASSERT (SELECT count(*)=0 FROM auth.users WHERE id IN(a,b,r,n));
 ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,v));
 ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_policies WHERE work_id IN(w,v));
 ASSERT (SELECT count(*)=0 FROM public.parari_work_free_subscriptions WHERE work_id IN(w,v));
 ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE reader_id IN(r,n));
 ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_events WHERE reader_id IN(r,n));
END $test$;
SELECT 'STEP4_DEV_ROLLBACK_TEST_PASSED' AS result;
