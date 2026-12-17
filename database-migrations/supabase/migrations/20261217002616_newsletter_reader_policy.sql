-- STEP 4: interpret the already designed BOOK SSOT policies. No new columns,
-- tables, manuscript writes, notification backfill, or changes to old receipts.
-- All new helpers are service-role only. Existing triggers/RPCs keep their
-- original permissions, locks, recipients, limits and operational records.
create function public.parari_newsletter_policy_value(source text, policy_key text, fallback text)
returns text language plpgsql immutable security invoker set search_path='' as $$
declare lines text[]; line text; n integer; hits integer:=0; value text;
begin
  lines:=regexp_split_to_array(regexp_replace(replace(coalesce(source,''),E'\r\n',E'\n'),'^\s+',''),E'\n');
  for n in 2..coalesce(array_length(lines,1),1) loop
    line:=lines[n];
    if line !~ '^[ \t]*[A-Za-z][A-Za-z0-9_-]*[ \t]*:' then exit; end if;
    if lower(btrim(split_part(line,':',1),E' \t'))=lower(policy_key) then
      hits:=hits+1;
      value:=btrim(substring(line from position(':' in line)+1),E' \t');
    end if;
  end loop;
  if hits=0 then return fallback; end if;
  if hits<>1 then return null; end if;
  return value;
end $$;
revoke all on function public.parari_newsletter_policy_value(text,text,text) from public,anon,authenticated;
grant execute on function public.parari_newsletter_policy_value(text,text,text) to service_role;

create function public.parari_newsletter_free_policy(source text)
returns boolean language sql immutable security invoker set search_path='' as $$
  select coalesce(
    public.parari_newsletter_policy_value(source,'newsletterMode','general') in ('general','')
    and public.parari_newsletter_policy_value(source,'subscription','free')='free'
    and public.parari_newsletter_policy_value(source,'subscriptionAccess','everyone')='everyone'
    and public.parari_newsletter_policy_value(source,'archiveAccess','all')='all',false)
$$;
revoke all on function public.parari_newsletter_free_policy(text) from public,anon,authenticated;
grant execute on function public.parari_newsletter_free_policy(text) to service_role;

-- Missing policies retain old all/button/automatic behavior. An unsupported
-- notification value never authorizes a send. Publication-only and manual/none
-- reminders never authorize attempts 2 or 3.
create function public.parari_newsletter_push_policy(source text, attempt integer, opened_at timestamptz, confirmed_at timestamptz)
returns boolean language sql immutable security invoker set search_path='' as $$
 select coalesce(
  attempt between 1 and 3 and confirmed_at is null
  and (public.parari_newsletter_policy_value(source,'readConfirmation','button')='button'
      or public.parari_newsletter_policy_value(source,'readConfirmation','button')='open' and opened_at is null)
  and public.parari_newsletter_policy_value(source,'notification','all') in ('all','publication')
  and (attempt=1 or (
    public.parari_newsletter_policy_value(source,'notification','all')='all'
    and public.parari_newsletter_policy_value(source,'reminder','automatic')='automatic')),false)
$$;
revoke all on function public.parari_newsletter_push_policy(text,integer,timestamptz,timestamptz) from public,anon,authenticated;
grant execute on function public.parari_newsletter_push_policy(text,integer,timestamptz,timestamptz) to service_role;


create or replace function public.parari_join_newsletter(p_book_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.parari_books
    WHERE id=p_book_id AND visibility='public' AND is_deleted IS NOT TRUE
    AND (expires_at IS NULL OR expires_at>now())
    AND (not public.parari_is_newsletter_book(content) or public.parari_newsletter_free_policy(content)) FOR UPDATE;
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
    select coalesce(array_agg(user_id),'{}'::uuid[]) into recipients from public.parari_newsletter_subscriptions where book_id=new.id and public.parari_newsletter_free_policy(new.content);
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
  if b.id is null or i.id is null or b.owner is distinct from i.owner or b.visibility is distinct from 'public'
    or i.visibility='membership' or b.is_deleted is true or i.is_deleted is true
    or (b.expires_at is not null and b.expires_at<=now()) or (i.expires_at is not null and i.expires_at<=now())
    or position('[PAGE_REF id='||p_issue::text||']' in coalesce(b.content,''))=0
    or not public.parari_is_newsletter_book(b.content)
    or not public.parari_newsletter_free_policy(b.content)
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
  if b.id is null or b.visibility is distinct from 'public'
    or b.is_deleted is true or (b.expires_at is not null and b.expires_at<=now())
    or not public.parari_is_newsletter_book(b.content)
    or not public.parari_newsletter_free_policy(b.content)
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
  where s.book_id=p_book and s.user_id=p_user and b.visibility='public'
  and b.is_deleted is not true and i.is_deleted is not true and i.visibility is distinct from 'membership'
  and (b.expires_at is null or b.expires_at>now()) and (i.expires_at is null or i.expires_at>now())
  and public.parari_is_newsletter_book(b.content)
  and public.parari_newsletter_free_policy(b.content)
  and public.parari_newsletter_policy_value(b.content,'notification','all') in ('all','publication')
  and not exists(select 1 from public.parari_notification_preferences p where p.user_id=p_user and p.source='newsletter' and not p.enabled)
  and exists(select 1 from regexp_matches(replace(coalesce(b.content,''),E'\r\n',E'\n'),'^[ \t]*\[PAGE_REF id=([0-9a-f-]{36})\][ \t]*$','gim') m where lower(m[1])=p_issue::text)
  and not exists(select 1 from public.commerce_products c where c.work_id in (p_book,p_issue) and c.product_type='work' and (c.active is true or c.listing_visibility is not null))
 );
$$;

create or replace function public.parari_notify_newsletter_receipt()
returns trigger language plpgsql security definer set search_path='' as $$
declare event_id uuid;
begin
 if not new.counted_at_publication or (tg_op='UPDATE' and old.counted_at_publication) then return new; end if;
 if not public.parari_newsletter_notification_eligible(new.book_id,new.issue_id,new.user_id)
    or exists(select 1 from public.parari_notification_preferences where user_id=new.user_id and source='newsletter' and not enabled) then return new; end if;
 insert into public.parari_notifications(source,kind,book_id,page_id,dedupe_key)
 values('newsletter','newsletter.published',new.book_id,new.issue_id,'newsletter.published:'||new.book_id::text||':'||new.issue_id::text)
 on conflict(dedupe_key) do nothing returning id into event_id;
 if event_id is null then select id into event_id from public.parari_notifications where dedupe_key='newsletter.published:'||new.book_id::text||':'||new.issue_id::text; end if;
 insert into public.parari_notification_recipients(notification_id,user_id) values(event_id,new.user_id) on conflict do nothing;
 -- A first-only queue expires before a second attempt could be due.
 -- Changing the BOOK settings never creates or extends old delivery records.
 insert into public.parari_newsletter_push_deliveries(device_id,book_id,issue_id,user_id,expires_at)
 select d.id,new.book_id,new.issue_id,new.user_id,
   now()+case when public.parari_newsletter_push_policy(b.content,2,null,null)
      then interval '72 hours' else interval '24 hours' end
 from public.parari_newsletter_push_devices d
 join public.parari_books b on b.id=new.book_id where d.user_id=new.user_id
 on conflict do nothing;
 return new;
end $$;

create or replace function public.parari_claim_newsletter_push(p_origin text,p_limit integer default 20)
returns table(id uuid,device_id uuid,endpoint text,p256dh text,auth text,attempt integer)
language sql volatile security invoker set search_path='' as $$
 with due as (
  select q.id from public.parari_newsletter_push_deliveries q
  join public.parari_newsletter_push_devices d on d.id=q.device_id and d.origin=p_origin
  join public.parari_books b on b.id=q.book_id
  join public.parari_newsletter_issue_receipts r on (r.book_id,r.issue_id,r.user_id)=(q.book_id,q.issue_id,q.user_id)
  where q.attempts<3 and q.due_at<=now() and q.expires_at>now() and r.counted_at_publication
  and public.parari_newsletter_push_policy(b.content,q.attempts+1,r.opened_at,r.confirmed_at)
  and public.parari_newsletter_notification_eligible(q.book_id,q.issue_id,q.user_id)
  and not exists(select 1 from public.parari_notification_preferences p where p.user_id=q.user_id and p.source='newsletter' and not p.enabled)
  order by q.due_at,q.id limit greatest(0,least(p_limit,25)) for update of q skip locked
 ), claimed as (
  update public.parari_newsletter_push_deliveries q set attempts=q.attempts+1,due_at=now()+interval '24 hours'
  from due where q.id=due.id returning q.id,q.device_id,q.attempts
 )
 select c.id,c.device_id,d.endpoint,d.p256dh,d.auth,c.attempts
 from claimed c join public.parari_newsletter_push_devices d on d.id=c.device_id;
$$;

create or replace function public.parari_newsletter_push_still_due(p_id uuid,p_attempt integer,p_origin text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.parari_newsletter_push_deliveries q
 join public.parari_newsletter_push_devices d on d.id=q.device_id
 join public.parari_books b on b.id=q.book_id
 join public.parari_newsletter_issue_receipts r on (r.book_id,r.issue_id,r.user_id)=(q.book_id,q.issue_id,q.user_id)
 where q.id=p_id and q.attempts=p_attempt and q.expires_at>now() and d.origin=p_origin
 and r.counted_at_publication
 and public.parari_newsletter_push_policy(b.content,p_attempt,r.opened_at,r.confirmed_at)
 and public.parari_newsletter_notification_eligible(q.book_id,q.issue_id,q.user_id)
 and not exists(select 1 from public.parari_notification_preferences p where p.user_id=q.user_id and p.source='newsletter' and not p.enabled));
$$;
