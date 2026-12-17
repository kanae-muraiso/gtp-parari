-- NEWSLETTER paid/free/both, existing SSOT and commerce entitlement tables.
-- No new table, column, RLS, manuscript migration or reader-accessible routine.
create or replace function public.parari_newsletter_free_policy(source text)
returns boolean language sql immutable security invoker set search_path='' as $$
  select coalesce(
    public.parari_newsletter_policy_value(source,'newsletterMode','general') in ('general','')
    and public.parari_newsletter_policy_value(source,'subscription','free') in ('free','both')
    and public.parari_newsletter_policy_value(source,'subscriptionAccess','everyone')='everyone'
    and public.parari_newsletter_policy_value(source,'archiveAccess','all')='all',false)
$$;
revoke all on function public.parari_newsletter_free_policy(text) from public,anon,authenticated;
grant execute on function public.parari_newsletter_free_policy(text) to service_role;

create function public.parari_newsletter_paid_policy(source text)
returns boolean language sql immutable security invoker set search_path='' as $$
  select coalesce(
    public.parari_newsletter_policy_value(source,'newsletterMode','general') in ('general','')
    and public.parari_newsletter_policy_value(source,'subscription','free') in ('paid','both')
    and public.parari_newsletter_policy_value(source,'subscriptionAccess','everyone')='everyone'
    and public.parari_newsletter_policy_value(source,'archiveAccess','all')='all',false)
$$;
revoke all on function public.parari_newsletter_paid_policy(text) from public,anon,authenticated;
grant execute on function public.parari_newsletter_paid_policy(text) to service_role;

-- Paid access is a finite, server-verified grant in the existing commerce table.
-- The entitlement MUST NOT carry work_id; it is not a full-work purchase.
create function public.parari_newsletter_paid_grant(p_book uuid,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
  select exists(
    select 1 from public.parari_books b
    join public.commerce_products p on p.work_id=b.id and p.owner_user_id=b.owner
    join public.commerce_entitlements e on e.product_id=p.id and e.user_id=p_user
    join public.commerce_subscriptions s on s.provider_subscription_id=e.source_subscription_id
      and s.product_id=p.id and s.owner_user_id=b.owner and s.buyer_user_id=e.user_id and s.provider='square'
    where b.id=p_book and b.visibility in ('public','unlisted') and b.is_deleted is not true
      and (b.expires_at is null or b.expires_at>now())
      and public.parari_is_newsletter_book(b.content) and public.parari_newsletter_paid_policy(b.content)
      and p.product_type='recurring' and p.billing_interval='monthly'
      and e.work_id is null and e.status='active' and e.starts_at<=now() and e.expires_at>now()
      and s.last_payment_at is not null
      and not exists(select 1 from public.commerce_products c where c.work_id=b.id and c.product_type='work' and (c.active is true or c.listing_visibility is not null))
  )
$$;
revoke all on function public.parari_newsletter_paid_grant(uuid,uuid) from public,anon,authenticated;
grant execute on function public.parari_newsletter_paid_grant(uuid,uuid) to service_role;

-- This service-only transaction is called only after the signed Square webhook,
-- remote invoice status/amount/customer and latest invoice period are verified.
-- Provider update time orders replay/refund events; a newer grant is never replaced
-- by an older payment. No new fields, no direct reader writes.
create function public.parari_apply_newsletter_payment(p_subscription text,p_expiry timestamptz,p_version_at timestamptz,p_paid boolean)
returns boolean language plpgsql security invoker set search_path='' as $$
declare s public.commerce_subscriptions%rowtype; p public.commerce_products%rowtype; b public.parari_books%rowtype;
begin
  select * into s from public.commerce_subscriptions where provider_subscription_id=p_subscription and provider='square';
  if s.id is null then return false; end if;
  select * into p from public.commerce_products where id=s.product_id and product_type='recurring' and billing_interval='monthly' and owner_user_id=s.owner_user_id;
  if p.id is null or p.work_id is null then return false; end if;
  select * into b from public.parari_books where id=p.work_id and owner=s.owner_user_id for update;
  if b.id is null or p_version_at is null then return false; end if;
  if p_paid then
    if p_expiry is null or p_expiry<=now() or s.last_payment_at is null then return false; end if;
    insert into public.commerce_entitlements(user_id,product_id,source_subscription_id,work_id,status,starts_at,expires_at,updated_at)
      values(s.buyer_user_id,p.id,p_subscription,null,'active',now(),p_expiry,p_version_at)
    on conflict(user_id,product_id) do update set
      source_subscription_id=excluded.source_subscription_id,status='active',expires_at=excluded.expires_at,
      starts_at=least(commerce_entitlements.starts_at,excluded.starts_at),updated_at=excluded.updated_at
      where commerce_entitlements.work_id is null
        and commerce_entitlements.updated_at<excluded.updated_at;
    -- A refund arriving first can leave a revoked row; only a successful current
    -- entitlement causes shelf enrollment.
    if public.parari_newsletter_paid_grant(b.id,s.buyer_user_id) then
      insert into public.parari_newsletter_subscriptions(book_id,user_id)
        values(b.id,s.buyer_user_id) on conflict do nothing;
    end if;
  else
    -- Use an existing revoked entitlement as a tombstone even if the refund
    -- webhook beats the payment webhook. Never overwrite a different contract.
    insert into public.commerce_entitlements(user_id,product_id,source_subscription_id,work_id,status,starts_at,expires_at,updated_at)
      values(s.buyer_user_id,p.id,p_subscription,null,'revoked',now(),now(),p_version_at)
    on conflict(user_id,product_id) do update set status='revoked',updated_at=excluded.updated_at
      where commerce_entitlements.work_id is null
        and commerce_entitlements.source_subscription_id=p_subscription
        and commerce_entitlements.updated_at<=excluded.updated_at;
  end if;
  return true;
end $$;
revoke all on function public.parari_apply_newsletter_payment(text,timestamptz,timestamptz,boolean) from public,anon,authenticated;
grant execute on function public.parari_apply_newsletter_payment(text,timestamptz,timestamptz,boolean) to service_role;

create or replace function public.parari_join_newsletter(p_book_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.parari_books
    WHERE id=p_book_id AND (visibility='public' OR (visibility='unlisted' AND public.parari_is_newsletter_book(content))) AND is_deleted IS NOT TRUE
    AND (expires_at IS NULL OR expires_at>now())
    AND (not public.parari_is_newsletter_book(content) or public.parari_newsletter_free_policy(content)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Newsletter unavailable'; END IF;
  IF EXISTS(SELECT 1 FROM public.parari_newsletter_subscriptions WHERE book_id=p_book_id AND user_id=p_user_id) THEN
    RETURN true;
  END IF;
  IF (SELECT count(*) FROM public.parari_newsletter_subscriptions WHERE book_id=p_book_id AND NOT public.parari_newsletter_paid_grant(p_book_id,user_id))>=100 THEN
    RETURN false;
  END IF;
  INSERT INTO public.parari_newsletter_subscriptions(book_id,user_id)
    VALUES(p_book_id,p_user_id) ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;

create or replace function public.parari_snapshot_newsletter_issue()
returns trigger language plpgsql security definer set search_path='' as $$
declare ref text[]; page_id uuid; recipients uuid[]; old_source text;
begin
  if new.content is not distinct from old.content or new.is_deleted is true then return new; end if;
  if not public.parari_is_newsletter_book(new.content) then return new; end if;
  old_source:=replace(coalesce(old.content,''),E'\r\n',E'\n');
  for ref in select regexp_matches(replace(coalesce(new.content,''),E'\r\n',E'\n'),'^\[PAGE_REF id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\][ \t]*$','gim') loop
    page_id:=ref[1]::uuid;
    if position(lower('[PAGE_REF id='||page_id::text||']') in lower(old_source))>0 then continue; end if;
    -- Only original, owned newsletter issue PAGEs are issued by the existing publisher.
    if not exists(select 1 from public.parari_books p where p.id=page_id and p.owner=new.owner and p.visibility='private' and p.is_deleted is not true
      and (p.expires_at is null or p.expires_at>now())
      and split_part(replace(coalesce(p.content,''),E'\r\n',E'\n'),E'\n\n',1) ~* '(^|\n)authoringSet:[ \t]*newsletter[ \t]*(\n|$)'
      and position('originBookId: '||new.id::text in split_part(coalesce(p.content,''),E'\n\n',1))>0) then continue; end if;
    select coalesce(array_agg(user_id),'{}'::uuid[]) into recipients from public.parari_newsletter_subscriptions where book_id=new.id and (public.parari_newsletter_free_policy(new.content) or public.parari_newsletter_paid_grant(new.id,user_id));
    insert into public.parari_newsletter_issue_publications(book_id,issue_id,recipient_count)
      values(new.id,page_id,cardinality(recipients)) on conflict do nothing;
    if found then
      insert into public.parari_newsletter_issue_receipts(book_id,issue_id,user_id,counted_at_publication)
        select new.id,page_id,u,true from unnest(recipients) u
        on conflict(book_id,issue_id,user_id) do update set counted_at_publication=true;
    end if;
  end loop;
  return new;
end $$;

create or replace function public.parari_record_newsletter_read(p_book uuid,p_issue uuid,p_user uuid,p_action text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; i public.parari_books%rowtype;
begin
  if p_action not in ('open','confirm') then return false; end if;
  perform id from public.parari_books where id in (p_book,p_issue) order by id for share;
  select * into b from public.parari_books where id=p_book;
  select * into i from public.parari_books where id=p_issue;
  if b.id is null or i.id is null or b.owner is distinct from i.owner or coalesce(b.visibility in ('public','unlisted'),false) is not true
    or i.visibility='membership' or b.is_deleted is true or i.is_deleted is true
    or (b.expires_at is not null and b.expires_at<=now()) or (i.expires_at is not null and i.expires_at<=now())
    or position('[PAGE_REF id='||p_issue::text||']' in coalesce(b.content,''))=0
    or not public.parari_is_newsletter_book(b.content)
    or not (public.parari_newsletter_free_policy(b.content) or public.parari_newsletter_paid_grant(b.id,p_user))
    or exists(select 1 from public.commerce_products where work_id in (p_book,p_issue) and product_type='work' and (active is true or listing_visibility is not null))
    or not exists(select 1 from public.parari_newsletter_subscriptions where book_id=p_book and user_id=p_user) then return false; end if;
  insert into public.parari_newsletter_issue_receipts(book_id,issue_id,user_id,opened_at,confirmed_at)
    values(p_book,p_issue,p_user,now(),case when p_action='confirm' then now() else null end)
    on conflict(book_id,issue_id,user_id) do update set
      opened_at=coalesce(parari_newsletter_issue_receipts.opened_at,excluded.opened_at),
      confirmed_at=coalesce(parari_newsletter_issue_receipts.confirmed_at,excluded.confirmed_at);
  return true;
end $$;

create or replace function public.parari_start_newsletter_reading()
returns trigger language plpgsql security definer set search_path='' as $$
declare b public.parari_books%rowtype; ref text[]; page_id uuid;
begin
  select * into b from public.parari_books where id=new.book_id;
  if b.id is null or coalesce(b.visibility in ('public','unlisted'),false) is not true
    or b.is_deleted is true or (b.expires_at is not null and b.expires_at<=now())
    or not public.parari_is_newsletter_book(b.content)
    or not (public.parari_newsletter_free_policy(b.content) or public.parari_newsletter_paid_grant(b.id,new.user_id))
    or exists(select 1 from public.commerce_products where work_id=b.id and product_type='work' and (active is true or listing_visibility is not null)) then return new; end if;
  for ref in select regexp_matches(replace(coalesce(b.content,''),E'\r\n',E'\n'),'^[ \t]*\[PAGE_REF id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\][ \t]*$','gim') loop
    page_id:=ref[1]::uuid;
    if not exists(select 1 from public.parari_books p where p.id=page_id and p.owner=b.owner and p.visibility is distinct from 'membership' and p.is_deleted is not true
      and (p.expires_at is null or p.expires_at>now()))
      or exists(select 1 from public.commerce_products where work_id=page_id and product_type='work' and (active is true or listing_visibility is not null)) then continue; end if;
    insert into public.parari_newsletter_issue_receipts(book_id,issue_id,user_id,counted_at_publication)
      values(b.id,page_id,new.user_id,false) on conflict do nothing;
    exit;
  end loop;
  return new;
end $$;

create or replace function public.parari_newsletter_notification_eligible(p_book uuid,p_issue uuid,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
  select 1 from public.parari_newsletter_subscriptions s
  join public.parari_books b on b.id=s.book_id
  join public.parari_books i on i.id=p_issue and i.owner=b.owner
  where s.book_id=p_book and s.user_id=p_user and b.visibility in ('public','unlisted')
  and b.is_deleted is not true and i.is_deleted is not true and i.visibility is distinct from 'membership'
  and (b.expires_at is null or b.expires_at>now()) and (i.expires_at is null or i.expires_at>now())
  and public.parari_is_newsletter_book(b.content)
  and (public.parari_newsletter_free_policy(b.content) or public.parari_newsletter_paid_grant(b.id,p_user))
  and public.parari_newsletter_policy_value(b.content,'notification','all') in ('all','publication')
  and not exists(select 1 from public.parari_notification_preferences p where p.user_id=p_user and p.source='newsletter' and not p.enabled)
  and exists(select 1 from regexp_matches(replace(coalesce(b.content,''),E'\r\n',E'\n'),'^[ \t]*\[PAGE_REF id=([0-9a-f-]{36})\][ \t]*$','gim') m where lower(m[1])=p_issue::text)
  and not exists(select 1 from public.commerce_products c where c.work_id in (p_book,p_issue) and c.product_type='work' and (c.active is true or c.listing_visibility is not null))
 );
$$;
