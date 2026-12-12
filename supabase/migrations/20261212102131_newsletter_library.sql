-- Private BOOK/PAGE sources, deliberately unreachable from the generic public works API.
-- The application server authenticates p_actor. Only service_role can execute the RPC.
create table public.newsletter_books (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null unique references auth.users on delete cascade,
 book_ssot text not null,
 title text not null,
 publisher text not null,
 intro text not null,
 design smallint not null check (design between 0 and 7),
 open_latest boolean not null default false,
 draft text, draft_ack boolean not null default false,
 revision int not null default 0,
 last_number int not null default 0
);
create table public.newsletter_issues (
 id uuid primary key default gen_random_uuid(),
 book_id uuid not null references public.newsletter_books on delete cascade,
 number int not null check(number>0),
 published_at timestamptz not null default now(),
 page_ssot text not null,
 title text not null,
 requires_ack boolean not null,
 audience_count int not null default 0,
 unique(book_id,number)
);
create table public.newsletter_subscriptions (
 book_id uuid references public.newsletter_books on delete cascade,
 reader uuid references auth.users on delete cascade,
 started_at timestamptz not null default now(),
 ended_at timestamptz,
 primary key(book_id,reader)
);
create index newsletter_by_reader on public.newsletter_subscriptions(reader) where ended_at is null;
create table public.newsletter_receipts (
 issue_id uuid references public.newsletter_issues on delete cascade,
 reader uuid references auth.users on delete cascade,
 targeted boolean not null,
 first_open timestamptz,
 last_open timestamptz,
 opens integer not null default 0,
 confirmed_at timestamptz,
 primary key(issue_id,reader)
);
create index newsletter_receipts_reader on public.newsletter_receipts(reader);
alter table public.newsletter_books enable row level security;
alter table public.newsletter_issues enable row level security;
alter table public.newsletter_subscriptions enable row level security;
alter table public.newsletter_receipts enable row level security;
revoke all on public.newsletter_books, public.newsletter_issues, public.newsletter_subscriptions, public.newsletter_receipts from public,anon,authenticated;
grant select,insert,update on public.newsletter_books, public.newsletter_issues, public.newsletter_subscriptions, public.newsletter_receipts to service_role;

-- All writes for a title lock the same row. A revision can be published at most once.
create function public.newsletter_action(p_actor uuid,p_action text,p_book uuid,p_issue uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b public.newsletter_books;
 i public.newsletter_issues;
 member boolean;
 total integer;
 result jsonb;
begin
 if p_actor is null and p_action not in ('read','cover') then raise exception 'login'; end if;
 if p_action='create' then
  insert into public.newsletter_books(owner_id,title,publisher,intro,design,open_latest,book_ssot)
  values(p_actor,p_data->>'title',p_data->>'publisher',p_data->>'intro',(p_data->>'design')::int,
    (p_data->>'open')::boolean,p_data->>'source') returning id into p_book;
  return jsonb_build_object('id',p_book);
 elsif p_action='studio' then
  select * into b from public.newsletter_books where owner_id=p_actor;
  if not found then return jsonb_build_object('book',null); end if;
  select count(*) into total from public.newsletter_subscriptions where book_id=b.id and ended_at is null;
  select jsonb_agg(jsonb_build_object('id',x.id,'number',x.number,'title',x.title,'date',x.published_at,
    'total',x.audience_count,'ack',x.requires_ack,'opened',x.opened,'confirmed',x.confirmed) order by x.number desc)
   into result from (
    select n.*,count(r.first_open) opened,count(r.confirmed_at) confirmed from public.newsletter_issues n
    left join public.newsletter_receipts r on n.id=r.issue_id and r.targeted where n.book_id=b.id group by n.id
   ) x;
  return jsonb_build_object('book',to_jsonb(b)-'book_ssot'-'owner_id','subscribers',total,'issues',coalesce(result,'[]'::jsonb));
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
  if b.revision is distinct from (p_data->>'revision')::int then raise exception 'stale'; end if;
  if p_action='save' then
   update public.newsletter_books set draft_ack=(p_data->>'ack')::boolean,draft=p_data->>'source',revision=revision+1 where id=b.id;
  else
   insert into public.newsletter_issues(book_id,number,page_ssot,title,requires_ack)
   values(b.id,b.last_number+1,p_data->>'source',p_data->>'title',(p_data->>'ack')::boolean) returning * into i;
   insert into public.newsletter_receipts(issue_id,reader,targeted)
   select i.id,reader,true from public.newsletter_subscriptions where book_id=b.id and ended_at is null;
   get diagnostics total=row_count;
   update public.newsletter_issues set audience_count=total where id=i.id;
   update public.newsletter_books set last_number=i.number,revision=revision+1,draft=null,draft_ack=false,
     book_ssot=book_ssot||E'\n[PAGE_REF id='||i.id::text||']' where id=b.id;
  end if;
  return jsonb_build_object('revision',b.revision+1,'id',i.id);
 elsif p_action='subscribe' then
  if p_actor=b.owner_id then raise exception 'owner'; end if;
  if not member then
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
 if p_action='cover' then return jsonb_build_object('source',split_part(i.page_ssot,E'\n[T]\n',1)); end if;
 if p_action='read' then
  select jsonb_agg(jsonb_build_object('id',id,'number',number,'title',title,'date',published_at) order by number desc)
   into result from public.newsletter_issues where book_id=b.id;
  -- source is server-only. The server returns a TOC or compiled reader blocks.
  return jsonb_build_object('book',to_jsonb(b)-'book_ssot'-'owner_id'-'draft'-'draft_ack'-'revision',
    'member',member,'owner',b.owner_id is not distinct from p_actor,
    'issues',coalesce(result,'[]'::jsonb),'issue',to_jsonb(i)-'page_ssot'-'audience_count',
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
