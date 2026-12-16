-- STEP 1: BOOK purpose is mode, not the PAGE panel-set marker.
-- No work rows, tables, triggers, grants of the four existing functions or
-- publication history are changed. The PAGE draft marker remains unchanged.
-- Match newsletterBookMode in src/lib/parari/newsletter/issues.ts:
-- only one contiguous BOOK header mode, reference-only, no other purpose.
create function public.parari_is_newsletter_book(source text)
returns boolean language plpgsql immutable security invoker set search_path='' as $$
declare lines text[]; line text; n integer; in_header boolean:=true; modes integer:=0;
begin
  lines:=regexp_split_to_array(regexp_replace(replace(coalesce(source,''),E'\r\n',E'\n'),'^\s+',''),E'\n');
  if coalesce(lines[1],'') !~* '^\[(BOOK|BOOKINFO)(?=[:\s\]])[^\]\r\n]*\]' then return false; end if;
  for n in 2..coalesce(array_length(lines,1),1) loop
    line:=lines[n];
    if line !~ '^[ \t]*[A-Za-z][A-Za-z0-9_]*[ \t]*:' then
      in_header:=false;
      if line !~ '^\s*$' and line !~* '^\s*\[PAGE_REF\s+id=[^\]\s]+\]\s*$' then return false; end if;
    end if;
    if line ~* '^[ \t]*(diaryMode[ \t]*:|collaborationMode[ \t]*:[ \t]*contributions[ \t]*$|authoringSet[ \t]*:[ \t]*kindle[ \t]*$)' then return false; end if;
    if line ~* '^[ \t]*mode[ \t]*:' then
      if not in_header or line !~* '^[ \t]*mode[ \t]*:[ \t]*newsletter[ \t]*$' then return false; end if;
      modes:=modes+1;
    end if;
  end loop;
  return modes=1;
end $$;
revoke all on function public.parari_is_newsletter_book(text) from public,anon,authenticated;
grant execute on function public.parari_is_newsletter_book(text) to service_role;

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
  and exists(select 1 from regexp_matches(replace(coalesce(b.content,''),E'\r\n',E'\n'),'^[ \t]*\[PAGE_REF id=([0-9a-f-]{36})\][ \t]*$','gim') m where lower(m[1])=p_issue::text)
  and not exists(select 1 from public.commerce_products c where c.work_id in (p_book,p_issue) and c.product_type='work' and (c.active is true or c.listing_visibility is not null))
 );
$$;
