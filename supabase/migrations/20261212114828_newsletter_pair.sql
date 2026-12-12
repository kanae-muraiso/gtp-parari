-- One shared manuscript, two independent sets of published issues.
alter table public.newsletter_books
 drop constraint newsletter_books_owner_id_key,
 add column customer boolean not null default false,
 add column org_id uuid references public.parari_organizations(id) on delete set null,
 add unique(owner_id,customer),
 add check(not customer or not open_latest);

-- Pre-upgrade issues have no name in their SSOT. Keep their original credit
-- as a fallback without changing their authored content.
alter table public.newsletter_issues add column original_credit text;
update public.newsletter_issues i set original_credit=b.publisher
 from public.newsletter_books b where i.book_id=b.id;

create table public.newsletter_invites(
 book_id uuid not null references public.newsletter_books on delete cascade,
 email text not null check(email=lower(trim(email)) and length(email) between 3 and 254),
 accepted_by uuid references auth.users on delete cascade,
 primary key(book_id,email),
 unique(book_id,accepted_by)
);
alter table public.newsletter_invites enable row level security;
revoke all on public.newsletter_invites from public,anon,authenticated;

-- All writes for a title lock the same row. A revision can be published at most once.
create or replace function public.newsletter_action(p_actor uuid,p_action text,p_book uuid,p_issue uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b public.newsletter_books;
 i public.newsletter_issues;
 dest public.newsletter_books;
 partner public.newsletter_books;
 entry jsonb;
 org uuid;
 org_name text;
 orgs jsonb;
 addr text;
 uid uuid;
 member boolean;
 total integer;
 result jsonb;
begin
 if p_actor is null and p_action not in ('read','cover') then raise exception 'login'; end if;
 if p_action in ('create','pair','bind') then
  org:=(p_data->>'org')::uuid;
  if org is not null then
   select name into org_name from public.parari_organizations
    where id=org and owner_id=p_actor and not archived for share;
   if not found or org_name is distinct from p_data->>'publisher' then raise exception 'stale'; end if;
  end if;
  if p_action='bind' then
   if org is null then raise exception 'missing'; end if;
   update public.newsletter_books set org_id=org,publisher=org_name,revision=revision+1
    where id=p_book and owner_id=p_actor and revision=(p_data->>'revision')::int;
   if not found then raise exception 'stale'; end if;
   return jsonb_build_object('ok',true);
  end if;
  if p_action='pair' then
   if p_data->>'eligible' is distinct from 'true' then raise exception 'plan'; end if;
   update public.newsletter_books set revision=revision+1 where id=p_book and owner_id=p_actor and not customer
    and revision=(p_data->>'revision')::int;
   if not found then raise exception 'stale'; end if;
  end if;
  insert into public.newsletter_books(owner_id,title,publisher,intro,design,open_latest,book_ssot,customer,org_id)
  values(p_actor,p_data->>'title',p_data->>'publisher',p_data->>'intro',(p_data->>'design')::int,
    (p_data->>'open')::boolean,p_data->>'source',p_action='pair',org) returning id into p_book;
  return jsonb_build_object('id',p_book);
 elsif p_action='studio' then
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'parent',parent_id) order by created_at),'[]') into orgs
   from public.parari_organizations where owner_id=p_actor and not archived;
  select * into b from public.newsletter_books where owner_id=p_actor and
   (case when p_book is null then not customer else id=p_book end);
  if not found then return jsonb_build_object('book',null,'organizations',orgs); end if;
  select name into org_name from public.parari_organizations where id=b.org_id and owner_id=p_actor and not archived;
  if not b.customer then
   select * into partner from public.newsletter_books where owner_id=p_actor and customer;
  end if;
  select count(*) into total from public.newsletter_subscriptions where book_id=b.id and ended_at is null;
  select jsonb_agg(jsonb_build_object('id',x.id,'number',x.number,'title',x.title,'date',x.published_at,
    'total',x.audience_count,'ack',x.requires_ack,'opened',x.opened,'confirmed',x.confirmed) order by x.number desc)
   into result from (
    select n.*,count(r.first_open) opened,count(r.confirmed_at) confirmed from public.newsletter_issues n
    left join public.newsletter_receipts r on n.id=r.issue_id and r.targeted where n.book_id=b.id group by n.id
   ) x;
  return jsonb_build_object('organizations',orgs,
   'partner',case when partner.id is not null then public.newsletter_action(p_actor,'studio',partner.id,null,'{}') end,
   'invites',(select coalesce(jsonb_agg(jsonb_build_object('email',v.email,'active',s.reader is not null) order by v.email),'[]')
    from public.newsletter_invites v left join public.newsletter_subscriptions s on s.book_id=v.book_id and s.reader=v.accepted_by and s.ended_at is null where v.book_id=b.id),
   'book',(to_jsonb(b)-'book_ssot'-'owner_id')||jsonb_build_object('publisher',coalesce(org_name,b.publisher)),'subscribers',total,'issues',coalesce(result,'[]'::jsonb));
 elsif p_action='shelf' then
  select jsonb_agg(jsonb_build_object('id',n.id,'title',n.title,'publisher',n.publisher,'design',n.design,
   'number',x.number,'headline',x.title,'issue_id',x.id,'fresh',x.id is not null and r.first_open is null)
   order by coalesce(x.published_at,s.started_at) desc) into result
  from public.newsletter_subscriptions s join public.newsletter_books n on n.id=s.book_id
   left join public.newsletter_issues x on x.book_id=n.id and x.number=n.last_number
   left join public.newsletter_receipts r on r.issue_id=x.id and r.reader=p_actor
  where s.reader=p_actor and s.ended_at is null;
  return jsonb_build_object('items',coalesce(result,'[]'::jsonb));
 end if;

 if p_action in ('read','report','cover') then
  select * into b from public.newsletter_books where id=p_book for share;
 else
  select * into b from public.newsletter_books where id=p_book for update;
 end if;
 if not found then raise exception 'missing'; end if;
 member:=exists(select from public.newsletter_subscriptions where book_id=b.id and reader=p_actor and ended_at is null);

 if p_action in ('invite','revoke') then
  if not b.customer or b.owner_id is distinct from p_actor then raise exception 'missing'; end if;
  if p_action='invite' then
   insert into public.newsletter_invites(book_id,email)
    select b.id,value from jsonb_array_elements_text(p_data->'emails') on conflict do nothing;
   get diagnostics total=row_count;
   return jsonb_build_object('added',total);
  end if;
  delete from public.newsletter_invites where book_id=b.id and email=p_data->>'email' returning accepted_by into uid;
  update public.newsletter_subscriptions set ended_at=now() where book_id=b.id and reader=uid and ended_at is null;
  return jsonb_build_object('ok',true);
 end if;
 if p_action in ('publish','save','report') then
  if b.owner_id is distinct from p_actor then raise exception 'missing'; end if;
  if p_action='report' then
   -- Never return a list for an issue belonging to a different publisher.
   select jsonb_agg(jsonb_build_object('email',u.email,'first',r.first_open,'last',r.last_open,
      'opens',r.opens,'confirmed',r.confirmed_at,'targeted',coalesce(r.targeted,false)) order by s.started_at)
    into result from public.newsletter_subscriptions s join auth.users u on u.id=s.reader
    left join public.newsletter_receipts r on r.reader=s.reader and r.issue_id=(
       select id from public.newsletter_issues where id=p_issue and book_id=b.id)
    where s.book_id=b.id and s.ended_at is null;
   return jsonb_build_object('readers',coalesce(result,'[]'::jsonb));
  end if;
  if b.customer then raise exception 'missing'; end if;
  select * into partner from public.newsletter_books where owner_id=p_actor and customer for update;
  if partner.id is not null and (p_data->>'partner')::uuid is distinct from partner.id then raise exception 'stale'; end if;
  if b.revision is distinct from (p_data->>'revision')::int then raise exception 'stale'; end if;
  -- An outdated editor cannot overwrite a structured draft with a flat TEXT.
  if position(E'\nnewsletterPanels: ' in b.draft)>0 and coalesce(p_data->>'version','') not in ('2','3') then
    raise exception 'stale';
  end if;
  if p_action='save' then
   update public.newsletter_books set draft_ack=(p_data->>'ack')::boolean,draft=p_data->>'source',revision=revision+1 where id=b.id;
  else
   if p_data ? 'customer' and partner.id is null then raise exception 'missing'; end if;
   if p_data->>'source' is null and p_data->'customer'->>'source' is null then raise exception 'missing'; end if;
   for dest in select * from public.newsletter_books where owner_id=p_actor order by customer loop
    entry:=case when dest.customer then p_data->'customer' else p_data end;
    if entry->>'source' is null then continue; end if;
    org_name:=dest.publisher;
    if dest.org_id is not null then
     select name into org_name from public.parari_organizations where id=dest.org_id and owner_id=p_actor and not archived for share;
     if not found or org_name is distinct from entry->>'publisher' then raise exception 'stale'; end if;
    end if;
    insert into public.newsletter_issues(book_id,number,page_ssot,title,requires_ack)
    values(dest.id,dest.last_number+1,overlay(entry->>'source' placing E'\npublisherName: '||to_json(org_name)::text from 7 for 0),
     entry->>'title',(entry->>'ack')::boolean) returning * into i;
    insert into public.newsletter_receipts(issue_id,reader,targeted)
    select i.id,reader,true from public.newsletter_subscriptions where book_id=dest.id and ended_at is null;
    get diagnostics total=row_count;
    update public.newsletter_issues set audience_count=total where id=i.id;
    update public.newsletter_books set last_number=i.number,publisher=org_name,
      book_ssot=book_ssot||E'\n[PAGE_REF id='||i.id::text||']' where id=dest.id;
   end loop;
   update public.newsletter_books set revision=revision+1,draft=p_data->>'remaining',
     draft_ack=(p_data->>'remaining' is not null and (p_data->>'ack')::boolean) where id=b.id;
  end if;
  return jsonb_build_object('revision',b.revision+1,'id',i.id);
 elsif p_action='subscribe' then
  if p_actor=b.owner_id then raise exception 'owner'; end if;
  if not member then
   if b.customer then
    select lower(trim(email)) into addr from auth.users where id=p_actor and email_confirmed_at is not null;
    if not exists(select from public.newsletter_invites where book_id=b.id and accepted_by=p_actor) then
     update public.newsletter_invites set accepted_by=p_actor where book_id=b.id and email=addr and accepted_by is null;
     if not found then raise exception 'invitation'; end if;
    end if;
   end if;
   if (select count(*) from public.newsletter_subscriptions where book_id=b.id and ended_at is null)>=100 then raise exception 'full'; end if;
   insert into public.newsletter_subscriptions(book_id,reader) values(b.id,p_actor)
    on conflict(book_id,reader) do update set started_at=now(),ended_at=null;
  end if;
  return jsonb_build_object('member',true);
 elsif p_action='unsubscribe' then
  update public.newsletter_subscriptions set ended_at=now() where book_id=b.id and reader=p_actor and ended_at is null;
  return jsonb_build_object('member',false);
 end if;

 select * into i from public.newsletter_issues where book_id=b.id and
   (case when p_issue is null then number=b.last_number else id=p_issue end);
 if not found and (p_issue is not null or p_action<>'read') then raise exception 'missing'; end if;
 if b.customer and i.number<>b.last_number and not member and b.owner_id is distinct from p_actor and p_action='read' then raise exception 'missing'; end if;
 if p_action='cover' then return jsonb_build_object('source',split_part(i.page_ssot,E'\n[T]\n',1)); end if;
 if p_action='read' then
  select jsonb_agg(jsonb_build_object('id',id,'number',number,'title',title,'date',published_at) order by number desc)
   into result from public.newsletter_issues where book_id=b.id;
  -- source is server-only. The server returns a TOC or compiled reader blocks.
  return jsonb_build_object('book',(to_jsonb(b)-'book_ssot'-'owner_id'-'org_id'-'draft'-'draft_ack'-'revision')||jsonb_build_object('publisher',coalesce(i.original_credit,b.publisher)),
    'member',member,'owner',b.owner_id is not distinct from p_actor,
    'issues',case when b.customer and not member and b.owner_id is distinct from p_actor then '[]'::jsonb else coalesce(result,'[]'::jsonb) end,'issue',to_jsonb(i)-'page_ssot'-'audience_count'-'original_credit',
    'source',i.page_ssot,'confirmed',exists(select from public.newsletter_receipts where issue_id=i.id and reader=p_actor and confirmed_at is not null),
    'allowed',coalesce(member or b.owner_id=p_actor or (b.open_latest and i.number=b.last_number),false));
 end if;
 if not member then raise exception 'missing'; end if;
 if p_action='open' then
  insert into public.newsletter_receipts(issue_id,reader,targeted,first_open,last_open,opens)
    values(i.id,p_actor,false,now(),now(),1) on conflict(issue_id,reader) do update
    set first_open=coalesce(newsletter_receipts.first_open,now()),last_open=now(),opens=newsletter_receipts.opens+1;
 elsif p_action='confirm' and i.requires_ack then
  update public.newsletter_receipts set confirmed_at=coalesce(confirmed_at,now())
   where issue_id=i.id and reader=p_actor and first_open is not null;
  if not found then raise exception 'unopened'; end if;
 else raise exception 'invalid'; end if;
 return jsonb_build_object('ok',true);
end $$;
revoke all on function public.newsletter_action(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.newsletter_action(uuid,text,uuid,uuid,jsonb) to service_role;
