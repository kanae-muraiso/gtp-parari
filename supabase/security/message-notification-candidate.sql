-- MESSAGE adapter for PARARI NOTIFICATION. Existing threads and bodies unchanged.
-- Apply after notification-candidate.sql. No retroactive notification of old messages.
alter table public.parari_notifications add column thread_id uuid references public.message_threads(id) on delete cascade;
alter table public.parari_notifications add column message_id uuid references public.messages(id) on delete cascade;
create index parari_notifications_thread_idx on public.parari_notifications(thread_id) where thread_id is not null;
-- Invoker trigger: existing trusted MESSAGE API inserts with service_role.
-- Message and notification commit together.
create or replace function private.parari_notify_message_insert() returns trigger
language plpgsql security invoker set search_path='' as $$
declare receiver uuid; event_id uuid;
begin
 select case when t.user_a_id=new.sender_user_id then t.user_b_id
             when t.user_b_id=new.sender_user_id then t.user_a_id end into receiver
 from public.message_threads t where t.id=new.thread_id;
 if receiver is null or receiver=new.sender_user_id then
  raise exception 'MESSAGE_NOTIFICATION_INVALID_PARTICIPANT' using errcode='42501';
 end if;
 if exists(select 1 from public.parari_notification_preferences where user_id=receiver and source='messages' and not enabled) then return new; end if;
 insert into public.parari_notifications(source,kind,actor_id,thread_id,message_id,dedupe_key)
 values('messages','message.received',new.sender_user_id,new.thread_id,new.id,'message.received:'||new.id::text)
 on conflict(dedupe_key) do nothing returning id into event_id;
 if event_id is not null then
  insert into public.parari_notification_recipients(notification_id,user_id) values(event_id,receiver) on conflict do nothing;
 end if;
 return new;
end $$;
revoke all on function private.parari_notify_message_insert() from public,anon,authenticated;
grant execute on function private.parari_notify_message_insert() to service_role;
create trigger parari_notify_message_insert after insert on public.messages
 for each row execute function private.parari_notify_message_insert();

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
 and ((t.user_a_id=p_actor and t.user_b_id=m.sender_user_id) or (t.user_b_id=p_actor and t.user_a_id=m.sender_user_id));
$$;
create or replace function public.parari_notification_inbox(p_actor uuid,p_unread boolean default false,p_offset int default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'unread',(select count(*) from public.parari_visible_notifications(p_actor) where read_at is null),
 'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc) from (
  select v.*,n.thread_id,n.message_id from public.parari_visible_notifications(p_actor) v join public.parari_notifications n on n.id=v.id where not coalesce(p_unread,false) or v.read_at is null
  order by v.created_at desc,v.id desc limit 50 offset greatest(0,least(coalesce(p_offset,0),10000))
 ) x),'[]'::jsonb));
$$;

create or replace function public.parari_notification_read_messages(p_actor uuid,p_thread uuid,p_messages uuid[])
returns integer language plpgsql security invoker set search_path='' as $$
declare affected integer;
begin
 if coalesce(cardinality(p_messages),0)>1000 then raise exception 'TOO_MANY_MESSAGES' using errcode='22023';end if;
 update public.parari_notification_recipients r set read_at=now()
 from public.parari_notifications n
 where r.notification_id=n.id and r.user_id=p_actor and r.read_at is null
 and n.source='messages' and n.kind='message.received' and n.thread_id=p_thread
 and n.message_id=any(p_messages)
 and exists(select 1 from public.parari_visible_notifications(p_actor) v where v.id=n.id);
 get diagnostics affected=row_count;return affected;
end $$;
revoke all on function public.parari_notification_read_messages(uuid,uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.parari_notification_read_messages(uuid,uuid,uuid[]) to service_role;
