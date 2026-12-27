-- parari-dev ONLY. Synthetic identities/works, all changes roll back.
DO $test$
DECLARE a uuid:=gen_random_uuid(); b uuid:=gen_random_uuid(); r uuid:=gen_random_uuid();
 w uuid:=gen_random_uuid(); v uuid:=gen_random_uuid();
 src text:='[PAGE]'||chr(10)||'title: Synthetic'||chr(10)||'[TEXT]'||chr(10)||'Test only';
 news text:='[BOOK]'||chr(10)||'title: Synthetic newsletter'||chr(10)||'mode: newsletter'||chr(10)||'subscription: free';
 dg text:=encode(sha256(convert_to(src,'UTF8')),'hex');
 ndg text:=encode(sha256(convert_to(news,'UTF8')),'hex');
 fp text:=encode(sha256(convert_to('synthetic verified email','UTF8')),'hex');
 notice text:='work-subscription-v1';
 wr jsonb; nr jsonb; ne bigint;
BEGIN
 PERFORM set_config('plpgsql.check_asserts','on',true);
 BEGIN
  INSERT INTO auth.users(id,email,email_confirmed_at)
   SELECT id,'simple-management-'||id::text||'@example.invalid',now() FROM unnest(ARRAY[a,b,r]) id;
  INSERT INTO public.parari_books(id,owner,title,stable_slug,content,visibility,is_public,show_in_profile_works)
   VALUES(w,a,'Synthetic PAGE','simple-management-'||w::text,src,'public',true,false),
         (v,a,'Synthetic newsletter','simple-management-'||v::text,news,'public',true,false);
  SET LOCAL ROLE service_role;
  ASSERT public.parari_set_work_subscription_policy(w,a,dg,'public_opt_in',true,null,false);
  ASSERT NOT public.parari_grant_subscription_marketing('work',w,r,a,dg,fp,notice),'no registration by opt-in';
  ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false);
  ASSERT public.parari_newsletter_contact_consent('join',v,r,a,ndg,fp,'newsletter-email-share-v1',false,null)='saved';
  SELECT to_jsonb(s) INTO wr FROM public.parari_work_free_subscriptions s WHERE work_id=w AND reader_id=r;
  SELECT to_jsonb(s) INTO nr FROM public.parari_newsletter_subscriptions s WHERE book_id=v AND user_id=r;
  ASSERT public.parari_grant_subscription_marketing('work',w,r,a,dg,fp,notice);
  ASSERT (SELECT count(*)=1 FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r AND state='granted');
  ASSERT (SELECT to_jsonb(s)=wr FROM public.parari_work_free_subscriptions s WHERE work_id=w AND reader_id=r);
  ASSERT (SELECT to_jsonb(s)=nr FROM public.parari_newsletter_subscriptions s WHERE book_id=v AND user_id=r);
  SELECT count(*) INTO ne FROM public.parari_work_subscription_events WHERE author_id=a AND reader_id=r AND event='marketing_granted';
  ASSERT public.parari_grant_subscription_marketing('newsletter',v,r,a,ndg,fp,notice);
  ASSERT (SELECT count(*)=ne FROM public.parari_work_subscription_events WHERE author_id=a AND reader_id=r AND event='marketing_granted');
  ASSERT public.parari_revoke_work_marketing(a,r);
  ASSERT NOT public.parari_grant_subscription_marketing('work',w,r,b,dg,fp,notice),'wrong author';
  ASSERT public.parari_cancel_work_subscription(w,r);
  ASSERT NOT public.parari_grant_subscription_marketing('work',w,r,a,dg,fp,notice),'cancelled PAGE not re-enrolled';
  ASSERT (SELECT state='cancelled' FROM public.parari_work_free_subscriptions WHERE work_id=w AND reader_id=r);
  ASSERT public.parari_grant_subscription_marketing('newsletter',v,r,a,ndg,fp,notice);
  ASSERT (SELECT to_jsonb(s)=nr FROM public.parari_newsletter_subscriptions s WHERE book_id=v AND user_id=r);
  ASSERT public.parari_revoke_work_marketing(a,r);
  ASSERT public.parari_newsletter_contact_consent('revoke',v,r,null,null,null,null,false,null)='revoked';
  ASSERT NOT public.parari_grant_subscription_marketing('newsletter',v,r,a,ndg,fp,notice),'sharing not restored by opt-in';
  RESET ROLE;
  RAISE SQLSTATE 'P7777' USING MESSAGE='SIMPLE_MANAGEMENT_EXPECTED_ROLLBACK';
 EXCEPTION WHEN SQLSTATE 'P7777' THEN
  IF SQLERRM<>'SIMPLE_MANAGEMENT_EXPECTED_ROLLBACK' THEN RAISE; END IF;
 END;
 ASSERT (SELECT count(*)=0 FROM auth.users WHERE id IN(a,b,r));
 ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,v));
 ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_policies WHERE work_id=w);
 ASSERT (SELECT count(*)=0 FROM public.parari_work_free_subscriptions WHERE work_id=w);
 ASSERT (SELECT count(*)=0 FROM public.parari_newsletter_subscriptions WHERE book_id=v);
 ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE reader_id=r);
 ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_events WHERE reader_id=r);
END $test$;
SELECT 'SIMPLE_MANAGEMENT_DEV_ROLLBACK_TEST_PASSED' AS result;
