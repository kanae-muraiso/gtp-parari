-- PARARI NOTIFICATION v1. Server-only event/recipient tables; no mail delivery.
alter table public.parari_book_contributions add column delivered_at timestamptz;
create table public.parari_notifications (
 id uuid primary key default gen_random_uuid(),
 source text not null check(source in ('collaboration','writers','class','application','messages','system')),
 kind text not null, actor_id uuid, book_id uuid references public.parari_books(id) on delete cascade,
 page_id uuid references public.parari_books(id) on delete cascade,
 dedupe_key text not null unique, created_at timestamptz not null default now()
);
create table public.parari_notification_recipients (
 notification_id uuid not null references public.parari_notifications(id) on delete cascade,
 user_id uuid not null references auth.users(id) on delete cascade,
 read_at timestamptz, dismissed_at timestamptz,
 primary key(notification_id,user_id)
);
create index parari_notification_recipients_user_idx on public.parari_notification_recipients(user_id,read_at);
create table public.parari_notification_preferences (
 user_id uuid not null references auth.users(id) on delete cascade,
 source text not null check(source in ('collaboration','writers','class','application','messages')),
 enabled boolean not null default true,
 primary key(user_id,source)
);
alter table public.parari_notifications enable row level security;
alter table public.parari_notification_recipients enable row level security;
alter table public.parari_notification_preferences enable row level security;
revoke all on public.parari_notifications,public.parari_notification_recipients,public.parari_notification_preferences from public,anon,authenticated;
grant select,insert,update,delete on public.parari_notifications,public.parari_notification_recipients,public.parari_notification_preferences to service_role;

-- Return only notifications whose underlying contribution is still accessible.
-- Other producers must add their own authorization branch before being enabled.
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
 and (b.owner=p_actor or exists(select 1 from public.parari_work_collaborators x where x.work_id=b.id and x.user_id=p_actor and x.role='editor'));
$$;
create or replace function public.parari_notification_inbox(p_actor uuid,p_unread boolean default false,p_offset int default 0)
returns jsonb language sql stable security invoker set search_path='' as $$
 select jsonb_build_object(
 'unread',(select count(*) from public.parari_visible_notifications(p_actor) where read_at is null),
 'items',coalesce((select jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc) from (
  select * from public.parari_visible_notifications(p_actor) where not coalesce(p_unread,false) or read_at is null
  order by created_at desc,id desc limit 50 offset greatest(0,least(coalesce(p_offset,0),10000))
 ) x),'[]'::jsonb));
$$;
create or replace function public.parari_notification_read(p_actor uuid,p_id uuid default null)
returns integer language plpgsql security invoker set search_path='' as $$
declare n integer;
begin
 update public.parari_notification_recipients r set read_at=now()
 where r.user_id=p_actor and r.read_at is null and (p_id is null or r.notification_id=p_id)
 and exists(select 1 from public.parari_visible_notifications(p_actor) v where v.id=r.notification_id);
 get diagnostics n=row_count;return n;
end $$;

-- Delivery is an explicit action, separate from autosave. Notification and
-- recipients commit atomically with the delivered timestamp; retries dedupe.
create or replace function public.parari_deliver_contribution(p_book uuid,p_page uuid,p_actor uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; p public.parari_books%rowtype; c public.parari_book_contributions%rowtype; event_id uuid; body_text text;
begin
 select * into b from public.parari_books where id=p_book for update;
 if not found or p_actor is null or b.visibility is distinct from 'private' or b.is_public is distinct from false or b.is_deleted is true
  or (b.expires_at is not null and b.expires_at<=now()) or not exists(select 1 from public.parari_contribution_books where book_id=p_book) then
  raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501';
 end if;
 if b.owner<>p_actor then
  perform 1 from public.parari_work_collaborators where work_id=p_book and user_id=p_actor and role='editor' for key share;
  if not found then raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501';end if;
 end if;
 select * into c from public.parari_book_contributions where book_id=p_book and page_id=p_page and author_id=p_actor for update;
 if not found then raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501'; end if;
 select * into p from public.parari_books where id=p_page and owner=p_actor for update;
 if not found or p.is_deleted is true or p.visibility is distinct from 'private' or p.is_public is distinct from false
  or (p.expires_at is not null and p.expires_at<=now()) or exists(select 1 from public.commerce_products s where s.work_id=p_page and s.product_type='work' and (s.active or s.listing_visibility is not null)) then
  raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501'; end if;
 if c.delivered_at is not null then return jsonb_build_object('deliveredAt',c.delivered_at,'reused',true);end if;
 -- Require a dated PAGE with substantive content after the first header.
 if p.content !~* '^\s*\[PAGE(INFO)?\M' or p.content !~* '(^|\n)calendarDate:\s*[0-9]{4}-[0-9]{2}-[0-9]{2}' then
  raise exception 'CONTRIBUTION_INVALID' using errcode='22023';end if;
 body_text:=regexp_replace(replace(p.content,E'\r\n',E'\n'),'^[^\n]*(\n[[:blank:]]*[A-Za-z][A-Za-z0-9_-]*[[:blank:]]*:[^\n]*)*','');
 body_text:=regexp_replace(body_text,'(^|\n)[[:blank:]]*\[[A-Z_]+[^\]\n]*\][[:blank:]]*($|\n)',E'\n','gi');
 if regexp_replace(replace(body_text,chr(8203),''),'[[:space:]]','','g')='' then raise exception 'CONTRIBUTION_EMPTY_PAGE' using errcode='22023';end if;
 update public.parari_book_contributions set delivered_at=now() where book_id=p_book and page_id=p_page returning delivered_at into c.delivered_at;
 insert into public.parari_notifications(source,kind,actor_id,book_id,page_id,dedupe_key)
 values('collaboration','contribution.delivered',p_actor,p_book,p_page,'contribution.delivered:'||p_page::text) returning id into event_id;
 insert into public.parari_notification_recipients(notification_id,user_id)
 select event_id,u.user_id from (
  select b.owner as user_id union select user_id from public.parari_work_collaborators where work_id=p_book and role='editor'
 ) u where u.user_id<>p_actor and not exists(select 1 from public.parari_notification_preferences pref where pref.user_id=u.user_id and pref.source='collaboration' and not pref.enabled)
 on conflict do nothing;
 return jsonb_build_object('deliveredAt',c.delivered_at,'reused',false);
end $$;
create or replace function public.parari_contribution_snapshot(p_book uuid,p_actor uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; entries jsonb;
begin
 select * into b from public.parari_books where id=p_book;
 if not found or p_actor is null or b.visibility is distinct from 'private' or b.is_public is distinct from false
  or b.is_deleted is true or (b.expires_at is not null and b.expires_at<=now())
  or not exists(select 1 from public.parari_contribution_books where book_id=p_book)
  or (b.owner<>p_actor and not exists(select 1 from public.parari_work_collaborators where work_id=p_book and user_id=p_actor and role='editor')) then
  raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501';
 end if;
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'authorId',c.author_id,'title',p.title,'content',p.content,'createdAt',c.created_at,'deliveredAt',c.delivered_at)
  order by c.created_at,p.id),'[]'::jsonb) into entries
 from public.parari_book_contributions c join public.parari_books p on p.id=c.page_id and p.owner=c.author_id
 where c.book_id=p_book and (c.delivered_at is not null or c.author_id=p_actor) and not coalesce(p.is_deleted,false) and (p.expires_at is null or p.expires_at>now())
  and not exists(select 1 from public.commerce_products s where s.work_id=p.id and s.product_type='work' and (s.active or s.listing_visibility is not null));
 return jsonb_build_object('bookId',b.id,'owner',b.owner,'title',b.title,'source',b.content,'entries',entries);
end $$;

revoke all on function public.parari_visible_notifications(uuid),public.parari_notification_inbox(uuid,boolean,int),public.parari_notification_read(uuid,uuid),public.parari_deliver_contribution(uuid,uuid,uuid),public.parari_contribution_snapshot(uuid,uuid) from public,anon,authenticated;
grant execute on function public.parari_visible_notifications(uuid),public.parari_notification_inbox(uuid,boolean,int),public.parari_notification_read(uuid,uuid),public.parari_deliver_contribution(uuid,uuid,uuid),public.parari_contribution_snapshot(uuid,uuid) to service_role;
