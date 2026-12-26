-- STEP 1, DEV ONLY. Synthetic identities and works, guaranteed rollback via
-- nested exception block. A failed assertion aborts; a successful run also
-- rolls back before reporting. Never execute against production.
DO $test$
DECLARE
  a uuid := gen_random_uuid(); b uuid := gen_random_uuid();
  r uuid := gen_random_uuid(); x uuid := gen_random_uuid();
  w uuid := gen_random_uuid(); w2 uuid := gen_random_uuid();
  src text := '[PAGE]' || chr(10) || 'title: STEP 1 synthetic test' || chr(10) || chr(10) || '[TEXT]' || chr(10) || 'Synthetic content.';
  dg text := encode(sha256(convert_to(src,'UTF8')),'hex');
  fp text := encode(sha256(convert_to('synthetic verified email','UTF8')),'hex');
  fp2 text := encode(sha256(convert_to('changed synthetic verified email','UTF8')),'hex');
  notice text := 'work-subscription-v1';
  role_name text; table_name text;
  checked_count integer := 0;
BEGIN
  PERFORM set_config('plpgsql.check_asserts','on',true);
  BEGIN
    INSERT INTO auth.users(id,email,email_confirmed_at)
      SELECT id, 'step1-'||id::text||'@example.invalid', now() FROM unnest(ARRAY[a,b,r,x]) AS id;
    INSERT INTO public.parari_books(id,owner,title,stable_slug,content,visibility,is_public,show_in_profile_works)
      VALUES(w,a,'STEP 1 synthetic test','step1-'||w::text,src,'public',true,false),
            (w2,a,'STEP 1 synthetic test 2','step1-'||w2::text,src,'unlisted',false,false);
    ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_policies WHERE work_id IN(w,w2)), 'default OFF';

    -- Exercise actual database roles, not only grants reported by catalog.
    FOREACH role_name IN ARRAY ARRAY['anon','authenticated'] LOOP
      EXECUTE format('SET LOCAL ROLE %I',role_name);
      FOREACH table_name IN ARRAY ARRAY['parari_work_subscription_policies','parari_work_free_subscriptions','parari_author_contact_permissions','parari_work_subscription_events'] LOOP
        BEGIN
          EXECUTE format('SELECT count(*) FROM public.%I',table_name);
          RAISE EXCEPTION 'direct read unexpectedly allowed for % %',role_name,table_name;
        EXCEPTION WHEN insufficient_privilege THEN NULL; END;
        BEGIN
          EXECUTE format('DELETE FROM public.%I WHERE false',table_name);
          RAISE EXCEPTION 'direct write unexpectedly allowed for % %',role_name,table_name;
        EXCEPTION WHEN insufficient_privilege THEN NULL; END;
        checked_count := checked_count + 2;
      END LOOP;
      BEGIN
        PERFORM public.parari_register_work_subscription(w,r,a,dg,fp,notice,true);
        RAISE EXCEPTION 'register RPC directly available to %',role_name;
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      BEGIN
        PERFORM public.parari_cancel_work_subscription(w,r);
        RAISE EXCEPTION 'cancel RPC directly available to %',role_name;
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      BEGIN
        PERFORM public.parari_revoke_work_marketing(a,r);
        RAISE EXCEPTION 'revoke RPC directly available to %',role_name;
      EXCEPTION WHEN insufficient_privilege THEN NULL; END;
      checked_count := checked_count + 3;
      RESET ROLE;
    END LOOP;

    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false)=false, 'missing policy denied';
    RESET ROLE;
    INSERT INTO public.parari_work_subscription_policies(work_id,author_id,mode) VALUES(w,a,'public_opt_in'),(w2,a,'public_opt_in');
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false)=false, 'disabled policy denied';
    RESET ROLE;
    UPDATE public.parari_work_subscription_policies SET enabled=true WHERE work_id IN(w,w2);
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,a,a,dg,fp,notice,true)=false, 'self subscription denied';
    ASSERT public.parari_register_work_subscription(w,r,b,dg,fp,notice,true)=false, 'wrong author denied';
    ASSERT public.parari_register_work_subscription(w,r,a,fp,fp,notice,true)=false, 'changed SSOT digest denied';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,'old',true)=false, 'old notice denied';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,'invalid',notice,true)=false, 'invalid fingerprint denied';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,NULL)=false, 'ambiguous consent denied';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false)=true, 'registration';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,false)=true, 'duplicate idempotent';
    ASSERT (SELECT count(*)=1 FROM public.parari_work_free_subscriptions WHERE work_id=w AND reader_id=r AND state='active'), 'one active subscription';
    ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'no default marketing grant';
    ASSERT (SELECT count(*)=1 FROM public.parari_work_subscription_events WHERE work_id=w AND reader_id=r AND event='registered'), 'one registration receipt';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,true)=true, 'explicit marketing opt in';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp,notice,true)=true, 'duplicate marketing consent';
    ASSERT (SELECT count(*)=1 FROM public.parari_work_subscription_events WHERE work_id=w AND reader_id=r AND event='marketing_granted'), 'one marketing receipt';
    ASSERT public.parari_register_work_subscription(w2,r,a,dg,fp,notice,false)=true, 'unlisted opt in';
    ASSERT (SELECT state='granted' FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'unchecked another work does not revoke';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp2,notice,false)=true, 'changed email sharing reconfirmed';
    ASSERT (SELECT email_fingerprint=fp2 FROM public.parari_work_free_subscriptions WHERE work_id=w AND reader_id=r), 'new share fingerprint';
    ASSERT (SELECT email_fingerprint=fp FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'stale marketing fingerprint not silently updated';
    ASSERT (SELECT count(*)=1 FROM public.parari_work_subscription_events WHERE work_id=w AND reader_id=r AND event='share_reconfirmed'), 'new share receipt';
    ASSERT public.parari_revoke_work_marketing(a,r), 'revoke';
    ASSERT public.parari_revoke_work_marketing(a,r), 'revoke retry';
    ASSERT (SELECT state='revoked' FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'revoked';
    ASSERT (SELECT count(*)=2 FROM public.parari_work_free_subscriptions WHERE reader_id=r AND state='active'), 'marketing revoke leaves subscriptions intact';
    ASSERT (SELECT count(*)=1 FROM public.parari_work_subscription_events WHERE author_id=a AND reader_id=r AND event='marketing_revoked'), 'one revoke receipt';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp2,notice,true), 'renewed explicit marketing permission';
    ASSERT (SELECT email_fingerprint=fp2 AND state='granted' FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'fresh marketing grant';
    ASSERT public.parari_cancel_work_subscription(w,r), 'cancel work';
    ASSERT public.parari_cancel_work_subscription(w,r), 'cancel retry';
    ASSERT (SELECT state='cancelled' FROM public.parari_work_free_subscriptions WHERE work_id=w AND reader_id=r), 'cancelled';
    ASSERT (SELECT state='granted' FROM public.parari_author_contact_permissions WHERE author_id=a AND reader_id=r), 'cancellation independent of marketing';
    ASSERT (SELECT count(*)=1 FROM public.parari_work_subscription_events WHERE work_id=w AND reader_id=r AND event='cancelled'), 'one cancel receipt';
    ASSERT public.parari_register_work_subscription(w,r,a,dg,fp2,notice,false), 're-enrollment';
    ASSERT (SELECT state='active' FROM public.parari_work_free_subscriptions WHERE work_id=w AND reader_id=r), 'active again';
    BEGIN UPDATE public.parari_work_subscription_events SET event='cancelled' WHERE work_id=w; RAISE EXCEPTION 'audit UPDATE unexpectedly allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN DELETE FROM public.parari_work_subscription_events WHERE work_id=w; RAISE EXCEPTION 'audit DELETE unexpectedly allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    BEGIN UPDATE public.parari_work_subscription_policies SET enabled=false WHERE work_id=w; RAISE EXCEPTION 'policy UPDATE unexpectedly allowed'; EXCEPTION WHEN insufficient_privilege THEN NULL; END;
    RESET ROLE;
    checked_count := checked_count + 38;

    -- Exercise real work triggers and current protection rules using test works only.
    UPDATE public.parari_books SET visibility='private',is_public=false WHERE id=w;
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'private denied';
    RESET ROLE;
    UPDATE public.parari_books SET visibility='membership',is_public=false WHERE id=w;
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'membership denied';
    RESET ROLE;
    UPDATE public.parari_books SET visibility='public',is_public=true,application_enabled=true WHERE id=w;
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'application enabled denied';
    RESET ROLE;
    UPDATE public.parari_books SET application_enabled=false,expires_at=now()-interval '1 day' WHERE id=w;
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'expired denied';
    RESET ROLE;
    UPDATE public.parari_books SET expires_at=NULL,is_deleted=true WHERE id=w;
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'deleted denied';
    RESET ROLE;
    UPDATE public.parari_books SET is_deleted=false WHERE id=w;
    INSERT INTO public.commerce_products(owner_user_id,product_type,work_id,name,amount,active,listing_visibility)
      VALUES(a,'work',w,'STEP 1 synthetic test product',100,false,'unlisted');
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'paid listing denied';
    RESET ROLE;
    DELETE FROM public.commerce_products WHERE work_id=w AND owner_user_id=a;
    UPDATE public.parari_work_subscription_policies SET mode='subscriber_only' WHERE work_id=w;
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'reader gate not installed: subscriber_only denied';
    RESET ROLE;
    UPDATE public.parari_work_subscription_policies SET mode='public_opt_in',author_id=b WHERE work_id=w;
    SET LOCAL ROLE service_role;
    ASSERT public.parari_register_work_subscription(w,x,a,dg,fp,notice,true)=false, 'stale policy owner denied';
    ASSERT (SELECT count(*)=0 FROM public.parari_work_free_subscriptions WHERE reader_id=x), 'no invalid reader record';
    ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE reader_id=x), 'no invalid marketing record';
    RESET ROLE;
    ASSERT (SELECT count(*)=0 FROM public.parari_newsletter_subscriptions WHERE book_id IN(w,w2) OR user_id IN(a,b,r,x)), 'newsletter relation remains separate';
    ASSERT (SELECT count(*)=0 FROM public.application_entries WHERE user_id IN(a,b,r,x)), 'application relation remains separate';
    ASSERT (SELECT count(*)=0 FROM public.commerce_entitlements WHERE work_id IN(w,w2) OR user_id IN(a,b,r,x)), 'paid entitlement not generated';
    checked_count := checked_count + 13;
    RAISE SQLSTATE 'P7777' USING MESSAGE='STEP1_EXPECTED_TEST_ROLLBACK';
  EXCEPTION WHEN SQLSTATE 'P7777' THEN
    IF SQLERRM <> 'STEP1_EXPECTED_TEST_ROLLBACK' THEN RAISE; END IF;
    -- Inner subtransaction is rolled back by the sentinel, including fixture rows.
  END;
  ASSERT (SELECT count(*)=0 FROM auth.users WHERE id IN(a,b,r,x)), 'auth fixtures rolled back';
  ASSERT (SELECT count(*)=0 FROM public.parari_books WHERE id IN(w,w2)), 'work fixtures rolled back';
  ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_policies WHERE work_id IN(w,w2)), 'policy fixtures rolled back';
  ASSERT (SELECT count(*)=0 FROM public.parari_work_free_subscriptions WHERE reader_id IN(r,x)), 'subscription fixtures rolled back';
  ASSERT (SELECT count(*)=0 FROM public.parari_author_contact_permissions WHERE reader_id IN(r,x)), 'permission fixtures rolled back';
  ASSERT (SELECT count(*)=0 FROM public.parari_work_subscription_events WHERE reader_id IN(r,x)), 'audit fixtures rolled back';
  RAISE NOTICE 'STEP 1 verification passed; all synthetic records rolled back, % grouped checks executed',checked_count;
END $test$;
SELECT 'STEP1_DEV_ROLLBACK_TEST_PASSED' AS result;
