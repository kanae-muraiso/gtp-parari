-- Operational publication cohort and reading receipts. No manuscript is duplicated.
create table public.parari_newsletter_issue_publications (
  book_id uuid not null references public.parari_books(id) on delete cascade,
  issue_id uuid not null references public.parari_books(id) on delete cascade,
  published_at timestamptz not null default now(),
  recipient_count integer not null check(recipient_count>=0),
  primary key(book_id,issue_id)
);
create table public.parari_newsletter_issue_receipts (
  book_id uuid not null references public.parari_books(id) on delete cascade,
  issue_id uuid not null references public.parari_books(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  counted_at_publication boolean not null default false,
  opened_at timestamptz,
  confirmed_at timestamptz,
  primary key(book_id,issue_id,user_id),
  check(confirmed_at is null or (opened_at is not null and confirmed_at>=opened_at))
);
create index parari_newsletter_receipts_user_idx on public.parari_newsletter_issue_receipts(user_id,book_id);
alter table public.parari_newsletter_issue_publications enable row level security;
alter table public.parari_newsletter_issue_receipts enable row level security;
revoke all on public.parari_newsletter_issue_publications,public.parari_newsletter_issue_receipts from public,anon,authenticated;
grant select,insert,update on public.parari_newsletter_issue_publications,public.parari_newsletter_issue_receipts to service_role;

-- Observe the canonical PAGE_REF emitted by the existing BOOK save helpers.
-- Neither the BOOK outline nor any original content is changed here.
-- The same transaction captures the cohort for immediate AND scheduled publication.
create function public.parari_snapshot_newsletter_issue()
returns trigger language plpgsql security definer set search_path='' as $$
declare ref text[]; page_id uuid; recipients uuid[]; header text; old_source text;
begin
  if new.content is not distinct from old.content or new.is_deleted is true then return new; end if;
  header:=split_part(replace(coalesce(new.content,''),E'\r\n',E'\n'),E'\n\n',1);
  if header !~* '^\[BOOK(INFO)?([[:space:]:]|\])' or header !~* '(^|\n)authoringSet:[ \t]*newsletter[ \t]*(\n|$)' then return new; end if;
  old_source:=replace(coalesce(old.content,''),E'\r\n',E'\n');
  for ref in select regexp_matches(replace(coalesce(new.content,''),E'\r\n',E'\n'),'^\[PAGE_REF id=([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\][ \t]*$','gim') loop
    page_id:=ref[1]::uuid;
    if position(lower('[PAGE_REF id='||page_id::text||']') in lower(old_source))>0 then continue; end if;
    -- Only original, owned newsletter issue PAGEs are issued by the existing publisher.
    if not exists(select 1 from public.parari_books p where p.id=page_id and p.owner=new.owner and p.visibility='private' and p.is_deleted is not true
      and (p.expires_at is null or p.expires_at>now())
      and split_part(replace(coalesce(p.content,''),E'\r\n',E'\n'),E'\n\n',1) ~* '(^|\n)authoringSet:[ \t]*newsletter[ \t]*(\n|$)'
      and position('originBookId: '||new.id::text in split_part(coalesce(p.content,''),E'\n\n',1))>0) then continue; end if;
    select coalesce(array_agg(user_id),'{}'::uuid[]) into recipients from public.parari_newsletter_subscriptions where book_id=new.id;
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
revoke all on function public.parari_snapshot_newsletter_issue() from public,anon,authenticated;
create trigger parari_newsletter_snapshot_issue after update of content on public.parari_books
for each row execute function public.parari_snapshot_newsletter_issue();

-- The service route independently checks SSOT and authorization. Repeat the
-- current subscription and work protection checks here and preserve first times.
create function public.parari_record_newsletter_read(p_book uuid,p_issue uuid,p_user uuid,p_action text)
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
    or split_part(replace(coalesce(b.content,''),E'\r\n',E'\n'),E'\n\n',1) !~* '(^|\n)authoringSet:[ \t]*newsletter[ \t]*(\n|$)'
    or exists(select 1 from public.commerce_products where work_id in (p_book,p_issue) and product_type='work' and (active is true or listing_visibility is not null))
    or not exists(select 1 from public.parari_newsletter_subscriptions where book_id=p_book and user_id=p_user) then return false; end if;
  insert into public.parari_newsletter_issue_receipts(book_id,issue_id,user_id,opened_at,confirmed_at)
    values(p_book,p_issue,p_user,now(),case when p_action='confirm' then now() else null end)
    on conflict(book_id,issue_id,user_id) do update set
      opened_at=coalesce(parari_newsletter_issue_receipts.opened_at,excluded.opened_at),
      confirmed_at=coalesce(parari_newsletter_issue_receipts.confirmed_at,excluded.confirmed_at);
  return true;
end $$;
revoke all on function public.parari_record_newsletter_read(uuid,uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.parari_record_newsletter_read(uuid,uuid,uuid,text) to service_role;
