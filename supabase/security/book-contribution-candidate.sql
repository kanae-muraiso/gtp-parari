-- Candidate: apply only to isolated development DB after regression tests.
-- Explicit contribution grants, never foreign PAGE_REF alone.
create table public.parari_contribution_books (
 book_id uuid primary key references public.parari_books(id) on delete cascade,
 created_at timestamptz not null default now()
);
create table public.parari_book_contributions (
 book_id uuid not null references public.parari_contribution_books(book_id) on delete cascade,
 page_id uuid not null unique references public.parari_books(id) on delete cascade,
 author_id uuid not null,
 request_id uuid not null,
 created_at timestamptz not null default now(),
 primary key(book_id,page_id),
 unique(book_id,author_id,request_id)
);
alter table public.parari_contribution_books enable row level security;
alter table public.parari_book_contributions enable row level security;
revoke all on public.parari_contribution_books,public.parari_book_contributions from public,anon,authenticated;
grant select,insert,update,delete on public.parari_contribution_books,public.parari_book_contributions to service_role;

-- Internal trigger only: ordinary RLS-authorized owner writes cannot publish a
-- shared diary, remove its mode, or rewrite its outline outside the atomic RPC.
create or replace function private.parari_guard_contribution_book() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.parari_contribution_books m where m.book_id=old.id) then
  if new.owner is distinct from old.owner or new.visibility is distinct from 'private' or new.is_public is distinct from false
   or new.show_in_profile_works is true then
   raise exception 'CONTRIBUTION_BOOK_PRIVATE_ONLY' using errcode='42501';
  end if;
  if (new.content is distinct from old.content or new.title is distinct from old.title)
   and not (coalesce(current_setting('role',true),'')='service_role'
      and coalesce(current_setting('parari.contribution_write',true),'')=old.id::text) then
   raise exception 'CONTRIBUTION_BOOK_USE_DEDICATED_EDITOR' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
revoke all on function private.parari_guard_contribution_book() from public,anon,authenticated;
create trigger parari_guard_contribution_book before update on public.parari_books
 for each row execute function private.parari_guard_contribution_book();

-- Serialize sale registration with activation on the parent row.
create or replace function private.parari_guard_contribution_sale() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.product_type='work' and new.work_id is not null then
  perform 1 from public.parari_books where id=new.work_id for update;
  if exists(select 1 from public.parari_contribution_books where book_id=new.work_id) then
   raise exception 'CONTRIBUTION_BOOK_NOT_FOR_SALE' using errcode='42501';
  end if;
 end if;
 return new;
end $$;
revoke all on function private.parari_guard_contribution_sale() from public,anon,authenticated;
create trigger parari_guard_contribution_sale before insert or update of work_id,product_type,active,listing_visibility
 on public.commerce_products for each row execute function private.parari_guard_contribution_sale();

-- A contributed PAGE belongs to its writer, not the entire BOOK membership.
-- Do not allow the ordinary same-PAGE collaborator grant on these entries.
create or replace function private.parari_guard_contribution_invite() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.parari_book_contributions where page_id=new.work_id) then
  raise exception 'CONTRIBUTION_PAGE_AUTHOR_ONLY' using errcode='42501';
 end if;
 return new;
end $$;
revoke all on function private.parari_guard_contribution_invite() from public,anon,authenticated;
create trigger parari_guard_contribution_invite before insert or update of work_id,user_id,role
 on public.parari_work_collaborators for each row execute function private.parari_guard_contribution_invite();

-- All three RPCs are invoker functions callable only by service_role. Actor ID
-- must come from verified auth.getUser, never a caller-provided actor field.
create or replace function public.parari_activate_contribution_book(p_book uuid,p_actor uuid)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; src text;
begin
 select * into b from public.parari_books where id=p_book for update;
 if not found or p_actor is null or b.owner<>p_actor or b.is_deleted is true or (b.expires_at is not null and b.expires_at<=now()) then
  raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501';
 end if;
 if b.visibility is distinct from 'private' or b.is_public is distinct from false then
  raise exception 'CONTRIBUTION_BOOK_PRIVATE_ONLY' using errcode='22023';
 end if;
 if exists(select 1 from public.parari_contribution_books where book_id=p_book) then
  return jsonb_build_object('active',true,'bookId',p_book);
 end if;
 src:=replace(b.content,E'\r\n',E'\n');
 -- Initial release intentionally accepts only an empty reference BOOK.
 if src !~* '^\s*\[BOOK(INFO)?\]' or exists(
  select 1 from regexp_split_to_table(ltrim(src),E'\n') with ordinality as lines(line,n)
  where n>1 and btrim(line)<>'' and line !~ '^\s*[A-Za-z][A-Za-z0-9_]*\s*:'
 ) or src ~* '(^|\n)\s*collaborationMode\s*:' then
  raise exception 'CONTRIBUTION_EMPTY_BOOK_REQUIRED' using errcode='22023';
 end if;
 if exists(select 1 from public.commerce_products where work_id=p_book and product_type='work') then
  raise exception 'CONTRIBUTION_BOOK_NOT_FOR_SALE' using errcode='22023';
 end if;
 insert into public.parari_contribution_books(book_id) values(p_book);
 perform set_config('parari.contribution_write',p_book::text,true);
 update public.parari_books set content=rtrim(src,E'\n')||E'\ncollaborationMode: contributions\n',
  show_in_profile_works=false,updated_by=p_actor,updated_at=now() where id=p_book;
 perform set_config('parari.contribution_write','',true);
 return jsonb_build_object('active',true,'bookId',p_book);
end $$;

create or replace function public.parari_append_contribution(p_book uuid,p_actor uuid,p_request uuid,p_date text,p_time text,p_page_cap int,p_writer_cap int)
returns jsonb language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; new_id uuid; old_id uuid; title_text text; source_text text; owner_id uuid; key_a bigint; key_b bigint;
begin
 if p_request is null or p_actor is null or p_page_cap is null or p_page_cap<1 or p_page_cap>300
  or p_writer_cap is null or p_writer_cap<0 or p_date is null or p_date !~ '^\d{4}-\d{2}-\d{2}$'
  or p_time is null or (p_time<>'' and p_time !~ '^([01][0-9]|2[0-3]):[0-5][0-9]$') then
  raise exception 'CONTRIBUTION_INVALID' using errcode='22023';
 end if;
 if to_char(p_date::date,'YYYY-MM-DD')<>p_date then raise exception 'CONTRIBUTION_INVALID' using errcode='22023'; end if;
 select owner into owner_id from public.parari_books where id=p_book;
 if not found then raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501'; end if;
 -- Match existing plan guard's owner advisory locks; acquire in a stable order.
 key_a:=hashtextextended(owner_id::text,0); key_b:=hashtextextended(p_actor::text,0);
 perform pg_advisory_xact_lock(least(key_a,key_b));
 if key_a<>key_b then perform pg_advisory_xact_lock(greatest(key_a,key_b)); end if;
 select * into b from public.parari_books where id=p_book for update;
 if not found or b.owner<>owner_id or b.visibility is distinct from 'private' or b.is_public is distinct from false
  or b.is_deleted is true or (b.expires_at is not null and b.expires_at<=now())
  or not exists(select 1 from public.parari_contribution_books where book_id=p_book) then
  raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501';
 end if;
 if b.owner<>p_actor then
  perform 1 from public.parari_work_collaborators where work_id=p_book and user_id=p_actor and role='editor' for key share;
  if not found then raise exception 'CONTRIBUTION_NOT_FOUND' using errcode='42501'; end if;
 end if;
 select page_id into old_id from public.parari_book_contributions where book_id=p_book and author_id=p_actor and request_id=p_request;
 if found then return jsonb_build_object('pageId',old_id,'reused',true); end if;
 if (select count(*) from regexp_split_to_table(b.content,E'\n') as lines(line) where line ~ '^\s*\[PAGE_REF\s+id=[^\]]+\]')>=p_page_cap then
  raise exception 'CONTRIBUTION_BOOK_LIMIT' using errcode='22023';
 end if;
 -- Keep the existing standalone PAGE allowance for the author until contribution
 -- quota accounting is explicitly integrated. The DB's current plan trigger still runs.
 if (select count(*) from public.parari_books w where w.owner=p_actor and not coalesce(w.is_deleted,false)
  and coalesce(w.content,'') !~* '^\s*\[BOOK(INFO)?\M'
  and not exists(select 1 from public.parari_books ownbook
    where ownbook.owner=p_actor and not coalesce(ownbook.is_deleted,false)
    and ownbook.content ~* '^\s*\[BOOK(INFO)?\M'
    and ownbook.content ~ ('(^|\n)\s*\[PAGE_REF id='||w.id::text||'\]\s*($|\n)')))>=p_writer_cap then
  raise exception 'CONTRIBUTION_WRITER_LIMIT' using errcode='22023';
 end if;
 new_id:=gen_random_uuid();
 title_text:=p_date||case when p_time='' then '' else ' '||p_time end;
 source_text:='[PAGE] '||title_text||E'\ntitle: '||title_text||E'\ncalendarDate: '||p_date||E'\ncalendarTime: '||p_time
  ||E'\nvisibility: private\nworkType: page\noriginBookId: '||p_book::text||E'\n\n[T]\n'||chr(8203)||E'\n';
 insert into public.parari_books(id,owner,title,content,stable_slug,visibility,is_public,is_deleted,render_mode,physical_pagination,updated_by)
 values(new_id,p_actor,title_text,source_text,'p-'||replace(new_id::text,'-',''),'private',false,false,'scroll',false,p_actor);
 insert into public.parari_book_contributions(book_id,page_id,author_id,request_id) values(p_book,new_id,p_actor,p_request);
 perform set_config('parari.contribution_write',p_book::text,true);
 update public.parari_books set content=rtrim(b.content,E'\n')||E'\n[PAGE_REF id='||new_id::text||E']\n',
  updated_by=p_actor,updated_at=now() where id=p_book;
 perform set_config('parari.contribution_write','',true);
 return jsonb_build_object('pageId',new_id,'reused',false);
end $$;

-- One database snapshot for membership and explicitly registered entries.
-- Called only by a trusted server; never expose this raw JSON as an HTTP response.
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
 select coalesce(jsonb_agg(jsonb_build_object('id',p.id,'authorId',c.author_id,'title',p.title,'content',p.content,'createdAt',c.created_at)
  order by c.created_at,p.id),'[]'::jsonb) into entries
 from public.parari_book_contributions c join public.parari_books p on p.id=c.page_id and p.owner=c.author_id
 where c.book_id=p_book and not coalesce(p.is_deleted,false) and (p.expires_at is null or p.expires_at>now())
  and not exists(select 1 from public.commerce_products s where s.work_id=p.id and s.product_type='work' and (s.active or s.listing_visibility is not null));
 return jsonb_build_object('bookId',b.id,'owner',b.owner,'title',b.title,'source',b.content,'entries',entries);
end $$;
revoke all on function public.parari_activate_contribution_book(uuid,uuid) from public,anon,authenticated;
revoke all on function public.parari_append_contribution(uuid,uuid,uuid,text,text,int,int) from public,anon,authenticated;
revoke all on function public.parari_contribution_snapshot(uuid,uuid) from public,anon,authenticated;
grant execute on function public.parari_activate_contribution_book(uuid,uuid),public.parari_append_contribution(uuid,uuid,uuid,text,text,int,int),public.parari_contribution_snapshot(uuid,uuid) to service_role;
