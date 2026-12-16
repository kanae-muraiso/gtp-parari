-- NEWSLETTER STEP 5: operational notification records only; SSOT is not changed.
alter table public.parari_notifications drop constraint parari_notifications_source_check;
alter table public.parari_notifications add constraint parari_notifications_source_check
  check(source in ('collaboration','writers','class','application','messages','system','newsletter'));
alter table public.parari_notification_preferences drop constraint parari_notification_preferences_source_check;
alter table public.parari_notification_preferences add constraint parari_notification_preferences_source_check
  check(source in ('collaboration','writers','class','application','messages','newsletter'));

-- Devices are scoped to the verified Auth session and browser origin.
create table public.parari_newsletter_push_devices (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references auth.sessions(id) on delete cascade,
  origin text not null,
  endpoint text not null unique check(length(endpoint)<=2048),
  p256dh text not null check(length(p256dh)=87),
  auth text not null check(length(auth)=22),
  created_at timestamptz not null default now(),
  last_test_at timestamptz not null default '1970-01-01',
  unique(id,user_id)
);
create index parari_newsletter_push_device_user_idx on public.parari_newsletter_push_devices(user_id);
create table public.parari_newsletter_push_deliveries (
  id uuid primary key default gen_random_uuid(),
  device_id uuid not null,
  book_id uuid not null,
  issue_id uuid not null,
  user_id uuid not null,
  attempts integer not null default 0 check(attempts between 0 and 3),
  due_at timestamptz not null default now(),
  expires_at timestamptz not null default (now()+interval '72 hours'),
  unique(device_id,book_id,issue_id),
  foreign key(device_id,user_id) references public.parari_newsletter_push_devices(id,user_id) on delete cascade,
  foreign key(book_id,issue_id,user_id) references public.parari_newsletter_issue_receipts(book_id,issue_id,user_id) on delete cascade,
  foreign key(book_id,user_id) references public.parari_newsletter_subscriptions(book_id,user_id) on delete cascade
);
create index parari_newsletter_push_due_idx on public.parari_newsletter_push_deliveries(due_at) where attempts<3;
create index parari_newsletter_push_subscription_idx on public.parari_newsletter_push_deliveries(book_id,user_id);
alter table public.parari_newsletter_push_devices enable row level security;
alter table public.parari_newsletter_push_deliveries enable row level security;
revoke all on public.parari_newsletter_push_devices,public.parari_newsletter_push_deliveries from public,anon,authenticated;
grant select,insert,update,delete on public.parari_newsletter_push_devices,public.parari_newsletter_push_deliveries to service_role;

-- Shared visibility gate for both notification inbox and Push. Re-read the current
-- canonical BOOK reference; private/membership/sale/deleted/expired works fail closed.
create function public.parari_newsletter_notification_eligible(p_book uuid,p_issue uuid,p_user uuid)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(
  select 1 from public.parari_newsletter_subscriptions s
  join public.parari_books b on b.id=s.book_id
  join public.parari_books i on i.id=p_issue and i.owner=b.owner
  where s.book_id=p_book and s.user_id=p_user and b.visibility='public'
  and b.is_deleted is not true and i.is_deleted is not true and i.visibility is distinct from 'membership'
  and (b.expires_at is null or b.expires_at>now()) and (i.expires_at is null or i.expires_at>now())
  and split_part(replace(coalesce(b.content,''),E'\r\n',E'\n'),E'\n\n',1) ~* '(^|\n)authoringSet:[ \t]*newsletter[ \t]*(\n|$)'
  and exists(select 1 from regexp_matches(replace(coalesce(b.content,''),E'\r\n',E'\n'),'^[ \t]*\[PAGE_REF id=([0-9a-f-]{36})\][ \t]*$','gim') m where lower(m[1])=p_issue::text)
  and not exists(select 1 from public.commerce_products c where c.work_id in (p_book,p_issue) and c.product_type='work' and (c.active is true or c.listing_visibility is not null))
 );
$$;
revoke all on function public.parari_newsletter_notification_eligible(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.parari_newsletter_notification_eligible(uuid,uuid,uuid) to service_role;

-- Publication receipt trigger covers normal and scheduled publication, NOT test
-- grants or historical / late-subscriber receipts. No old-issue notification backfill.
create function public.parari_notify_newsletter_receipt()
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
 insert into public.parari_newsletter_push_deliveries(device_id,book_id,issue_id,user_id)
 select d.id,new.book_id,new.issue_id,new.user_id from public.parari_newsletter_push_devices d where d.user_id=new.user_id
 on conflict do nothing;
 return new;
end $$;
revoke all on function public.parari_notify_newsletter_receipt() from public,anon,authenticated;
create trigger parari_newsletter_notify_receipt after insert or update of counted_at_publication on public.parari_newsletter_issue_receipts
for each row execute function public.parari_notify_newsletter_receipt();

-- Registration is idempotent for the same session and endpoint. If the browser
-- changes account, revoke the old device (and its queued deliveries).
create function public.parari_register_newsletter_push(p_user uuid,p_session uuid,p_origin text,p_endpoint text,p_key text,p_auth text)
returns uuid language plpgsql security invoker set search_path='' as $$
declare d public.parari_newsletter_push_devices%rowtype; device uuid;
begin
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 perform pg_advisory_xact_lock(hashtextextended(p_endpoint,1));
 select * into d from public.parari_newsletter_push_devices where endpoint=p_endpoint for update;
 if d.id is not null and d.user_id=p_user and d.session_id=p_session and d.origin=p_origin and d.p256dh=p_key and d.auth=p_auth then return d.id; end if;
 if d.id is not null then delete from public.parari_newsletter_push_devices where id=d.id; end if;
 if (select count(*) from public.parari_newsletter_push_devices where user_id=p_user)>=10 then return null; end if;
 insert into public.parari_newsletter_push_devices(user_id,session_id,origin,endpoint,p256dh,auth)
 values(p_user,p_session,p_origin,p_endpoint,p_key,p_auth) returning id into device;
 return device;
end $$;
revoke all on function public.parari_register_newsletter_push(uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.parari_register_newsletter_push(uuid,uuid,text,text,text,text) to service_role;

-- Claim a slot BEFORE making the network request. Concurrent workers cannot
-- consume the same slot; ambiguous timeouts never produce additional retries.
-- Failed network attempts count toward the three-attempt ceiling.
create function public.parari_claim_newsletter_push(p_origin text,p_limit integer default 20)
returns table(id uuid,device_id uuid,endpoint text,p256dh text,auth text,attempt integer)
language sql volatile security invoker set search_path='' as $$
 with due as (
  select q.id from public.parari_newsletter_push_deliveries q
  join public.parari_newsletter_push_devices d on d.id=q.device_id and d.origin=p_origin
  join public.parari_newsletter_issue_receipts r on (r.book_id,r.issue_id,r.user_id)=(q.book_id,q.issue_id,q.user_id)
  where q.attempts<3 and q.due_at<=now() and q.expires_at>now() and r.confirmed_at is null and r.counted_at_publication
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
revoke all on function public.parari_claim_newsletter_push(text,integer) from public,anon,authenticated;
grant execute on function public.parari_claim_newsletter_push(text,integer) to service_role;

-- Recheck after claim, just before delivery. The read-confirmation and current
-- subscription are authoritative, not notification inbox read/unread.
create function public.parari_newsletter_push_still_due(p_id uuid,p_attempt integer,p_origin text)
returns boolean language sql stable security invoker set search_path='' as $$
 select exists(select 1 from public.parari_newsletter_push_deliveries q
 join public.parari_newsletter_push_devices d on d.id=q.device_id
 join public.parari_newsletter_issue_receipts r on (r.book_id,r.issue_id,r.user_id)=(q.book_id,q.issue_id,q.user_id)
 where q.id=p_id and q.attempts=p_attempt and q.expires_at>now() and d.origin=p_origin
 and r.confirmed_at is null and r.counted_at_publication
 and public.parari_newsletter_notification_eligible(q.book_id,q.issue_id,q.user_id)
 and not exists(select 1 from public.parari_notification_preferences p where p.user_id=q.user_id and p.source='newsletter' and not p.enabled));
$$;
revoke all on function public.parari_newsletter_push_still_due(uuid,integer,text) from public,anon,authenticated;
grant execute on function public.parari_newsletter_push_still_due(uuid,integer,text) to service_role;

create or replace function public.parari_visible_notifications(p_actor uuid)
returns table(id uuid,source text,kind text,book_id uuid,page_id uuid,created_at timestamptz,read_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select n.id,n.source,n.kind,n.book_id,n.page_id,n.created_at,r.read_at
 from public.parari_notification_recipients r join public.parari_notifications n on n.id=r.notification_id
 join public.parari_books b on b.id=n.book_id
 join public.parari_contribution_books m on m.book_id=b.id
 join public.parari_book_contributions c on c.book_id=b.id and c.page_id=n.page_id
 join public.parari_books p on p.id=c.page_id and p.owner=c.author_id
 where r.user_id=p_actor and r.dismissed_at is null
 and n.source='collaboration' and n.kind='contribution.delivered'
 and b.visibility='private' and b.is_public=false and not coalesce(b.is_deleted,false)
 and (b.expires_at is null or b.expires_at>now())
 and c.delivered_at is not null and not coalesce(p.is_deleted,false)
 and (p.expires_at is null or p.expires_at>now())
 and not exists(select 1 from public.commerce_products s where s.work_id=p.id and s.product_type='work' and (s.active or s.listing_visibility is not null))
 and (b.owner=p_actor or exists(select 1 from public.parari_work_collaborators x where x.work_id=b.id and x.user_id=p_actor and x.role='editor'))
 union all
 select n.id,n.source,n.kind,n.book_id,n.page_id,n.created_at,r.read_at
 from public.parari_notification_recipients r join public.parari_notifications n on n.id=r.notification_id
 join public.message_threads t on t.id=n.thread_id
 join public.messages m on m.id=n.message_id and m.thread_id=t.id and m.sender_user_id=n.actor_id
 where r.user_id=p_actor and r.dismissed_at is null and n.source='messages' and n.kind='message.received'
 and ((t.user_a_id=p_actor and t.user_b_id=m.sender_user_id) or (t.user_b_id=p_actor and t.user_a_id=m.sender_user_id))
 union all
 select n.id,n.source,n.kind,n.book_id,n.page_id,n.created_at,r.read_at
 from public.parari_notification_recipients r join public.parari_notifications n on n.id=r.notification_id
 where r.user_id=p_actor and r.dismissed_at is null
 and n.source='newsletter' and n.kind='newsletter.published'
 and public.parari_newsletter_notification_eligible(n.book_id,n.page_id,p_actor);
$$;
