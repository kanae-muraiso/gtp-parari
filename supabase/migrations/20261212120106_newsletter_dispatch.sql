-- One replaceable TEST per title and one scheduled release per shared manuscript.
create table public.newsletter_tests(
 id uuid primary key default gen_random_uuid(),
 book_id uuid not null unique references public.newsletter_books on delete cascade,
 page_ssot text not null, title text not null, publisher text not null,
 ack boolean not null, created_at timestamptz not null default now()
);
create table public.newsletter_test_readers(
 test_id uuid references public.newsletter_tests on delete cascade,
 reader uuid references auth.users on delete cascade,
 notified boolean not null default false, confirmed_at timestamptz, primary key(test_id,reader)
);
create index newsletter_test_inbox on public.newsletter_test_readers(reader);
create table public.newsletter_test_addresses(
 book_id uuid primary key references public.newsletter_books on delete cascade,
 emails jsonb not null
);
create table public.newsletter_queue(
 book_id uuid primary key references public.newsletter_books on delete cascade,
 due timestamptz not null, payload jsonb not null,
 destination text not null check(destination in ('general','customer','both')),
 notified boolean not null default false,failed boolean not null default false
);
alter table public.newsletter_receipts add column notified boolean not null default true;
alter table public.newsletter_receipts alter column notified set default false;
create index newsletter_due on public.newsletter_queue(due) where not failed;
alter table public.newsletter_tests enable row level security;
alter table public.newsletter_test_readers enable row level security;
alter table public.newsletter_test_addresses enable row level security;
alter table public.newsletter_queue enable row level security;
revoke all on public.newsletter_tests,public.newsletter_test_readers,public.newsletter_test_addresses,public.newsletter_queue from public,anon,authenticated,service_role;

-- The existing publisher is used for both immediate and scheduled editions.
alter function public.newsletter_action(uuid,text,uuid,uuid,jsonb) rename to newsletter_core;
revoke all on function public.newsletter_core(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated,service_role;

create function public.newsletter_expire_test() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from public.newsletter_tests where book_id=new.book_id;
 return new;
end $$;
revoke all on function public.newsletter_expire_test() from public,anon,authenticated,service_role;
create trigger newsletter_test_expiry after insert on public.newsletter_issues
 for each row execute function public.newsletter_expire_test();

create function public.newsletter_action(p_actor uuid,p_action text,p_book uuid,p_issue uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b public.newsletter_books;
 dest public.newsletter_books;
 item public.newsletter_tests;
 result jsonb;
 entry jsonb;
 when_due timestamptz;
 rev int;
begin
 if p_actor is null and p_action not in ('read','cover') then raise exception 'login'; end if;
 -- Notifications are acknowledgements of delivery only, separate from reading.
 if p_action in ('notices','dismiss') then
  if p_action='dismiss' then
   update public.newsletter_test_readers set notified=true
    where reader=p_actor and not notified and (p_issue is null or test_id=p_issue);
   update public.newsletter_receipts set notified=true
    where reader=p_actor and not notified and (p_issue is null or issue_id=p_issue);
   update public.newsletter_queue q set notified=true from public.newsletter_books n
    where q.failed and q.book_id=n.id and n.owner_id=p_actor and (p_issue is null or q.book_id=p_issue);
   return jsonb_build_object('ok',true);
  end if;
  return (select jsonb_build_object('unread',coalesce(max(x.total),0),'items',coalesce(jsonb_agg(x order by x.created desc),'[]'))
   from (select messages.*,count(*) over() as total from (
    select t.id,t.book_id as book,t.title,t.created_at as created,'test' as kind from public.newsletter_tests t
    join public.newsletter_test_readers r on r.test_id=t.id where r.reader=p_actor and not r.notified
    union all
    select i.id,i.book_id,i.title,i.published_at,'issue' from public.newsletter_receipts r
    join public.newsletter_issues i on i.id=r.issue_id
    join public.newsletter_subscriptions s on s.book_id=i.book_id and s.reader=r.reader
    where r.reader=p_actor and r.targeted and not r.notified and s.ended_at is null and s.started_at<=i.published_at
    union all
    select n.id,n.id,n.title,q.due,'failed' from public.newsletter_queue q join public.newsletter_books n on q.book_id=n.id
    where n.owner_id=p_actor and q.failed and not q.notified
   ) messages order by created desc limit 50) x);
 end if;
 if p_action='studio' then
  result:=public.newsletter_core(p_actor,p_action,p_book,p_issue,p_data);
  if result->'book'->>'id' is null then return result; end if;
  p_book:=(result->'book'->>'id')::uuid;
  return result||jsonb_build_object(
   'schedule',(select jsonb_build_object('due',due,'destination',destination,'failed',failed) from public.newsletter_queue where book_id=p_book),
   'emails',coalesce((select emails from public.newsletter_test_addresses where book_id=p_book),'[]'),
   'test',(select jsonb_build_object('id',t.id,'title',t.title,'ack',t.ack,'created',t.created_at,
       'confirmed',(select count(*) from public.newsletter_test_readers r where r.test_id=t.id and confirmed_at is not null))
     from public.newsletter_tests t where t.book_id=p_book));
 elsif p_action='shelf' then
  result:=public.newsletter_core(p_actor,p_action,p_book,p_issue,p_data);
  return result||jsonb_build_object('tests',coalesce((select jsonb_agg(jsonb_build_object(
   'id',t.id,'book',t.book_id,'title',n.title,'headline',t.title,'confirmed',r.confirmed_at is not null) order by t.created_at desc)
   from public.newsletter_test_readers r join public.newsletter_tests t on t.id=r.test_id
   join public.newsletter_books n on n.id=t.book_id where r.reader=p_actor),'[]'));
 elsif p_action in ('proof','ackTest') then
  select t.* into item from public.newsletter_tests t join public.newsletter_test_readers r on t.id=r.test_id
   where t.book_id=p_book and t.id=p_issue and r.reader=p_actor for share of t;
  if not found then raise exception 'missing'; end if;
  if p_action='ackTest' then
   if not item.ack then raise exception 'missing'; end if;
   update public.newsletter_test_readers set confirmed_at=coalesce(confirmed_at,now()) where test_id=item.id and reader=p_actor;
   return jsonb_build_object('ok',true);
  end if;
  return jsonb_build_object('source',item.page_ssot,'allowed',true,
   'book',(select jsonb_build_object('title',title,'customer',customer,'publisher',item.publisher) from public.newsletter_books where id=p_book),
   'issue',jsonb_build_object('id',item.id,'title',item.title,'requires_ack',item.ack),
   'confirmed',(select confirmed_at is not null from public.newsletter_test_readers where test_id=item.id and reader=p_actor));
 elsif p_action='dropTest' then
  delete from public.newsletter_tests t using public.newsletter_books n
   where t.id=p_issue and t.book_id=p_book and n.id=t.book_id and n.owner_id=p_actor;
  if not found then raise exception 'missing'; end if;
  return jsonb_build_object('ok',true);
 end if;

 -- Lock the general title first. No queue update may overtake publication.
 if p_action in ('schedule','reschedule','cancel','test','save','publish','bind','pair') then
  select * into b from public.newsletter_books where owner_id=p_actor and not customer for update;
  if not found or (p_book<>b.id and p_action<>'bind') then raise exception 'missing'; end if;
  if p_action in ('schedule','reschedule') then
   when_due:=(p_data->>'due')::timestamptz;
   if when_due is null or when_due<=clock_timestamp() or not isfinite(when_due) then raise exception 'past'; end if;
  end if;
  if p_action in ('cancel','reschedule') then
   if b.revision is distinct from (p_data->>'revision')::int then raise exception 'stale'; end if;
   if p_action='cancel' then
    delete from public.newsletter_queue where book_id=b.id;
   else
    update public.newsletter_queue set due=when_due,failed=false,
      payload=jsonb_set(payload,'{revision}',to_jsonb(b.revision+1)) where book_id=b.id and not failed;
   end if;
   if not found then raise exception 'stale'; end if;
   update public.newsletter_books set revision=revision+1 where id=b.id;
   return jsonb_build_object('revision',b.revision+1);
  end if;
  if exists(select from public.newsletter_queue where book_id=b.id) then raise exception 'reserved'; end if;
  if p_action in ('test','schedule') then
   result:=public.newsletter_core(p_actor,'save',b.id,null,p_data->'draft');
   rev:=(result->>'revision')::int;
   if p_action='schedule' then
    insert into public.newsletter_queue(book_id,due,payload,destination)
     values(b.id,when_due,jsonb_set(p_data->'release','{revision}',to_jsonb(rev)),p_data->>'destination');
    return result;
   end if;
   select * into dest from public.newsletter_books where owner_id=p_actor and customer=(p_data->>'destination'='customer');
   if not found then raise exception 'missing'; end if;
   entry:=case when dest.customer then p_data->'release'->'customer' else p_data->'release' end;
   delete from public.newsletter_tests where book_id=dest.id;
   insert into public.newsletter_tests(book_id,page_ssot,title,publisher,ack)
    values(dest.id,entry->>'source',entry->>'title',coalesce(entry->>'publisher',dest.publisher),(entry->>'ack')::boolean) returning * into item;
   insert into public.newsletter_test_addresses values(dest.id,p_data->'emails')
    on conflict(book_id) do update set emails=excluded.emails;
   insert into public.newsletter_test_readers(test_id,reader)
    select item.id,p_actor union select item.id,u.id from auth.users u
     where u.email_confirmed_at is not null and lower(u.email) in (select jsonb_array_elements_text(p_data->'emails'));
   return result||jsonb_build_object('test',item.id);
  end if;
 end if;
 return public.newsletter_core(p_actor,p_action,p_book,p_issue,p_data);
end $$;
revoke all on function public.newsletter_action(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.newsletter_action(uuid,text,uuid,uuid,jsonb) to service_role;

create function public.newsletter_dispatch_due() returns int
language plpgsql security definer set search_path='' as $$
declare job record; entry_payload jsonb; total int:=0;
begin
 for job in select b.owner_id,q.book_id from public.newsletter_queue q
   join public.newsletter_books b on b.id=q.book_id
   where not q.failed and q.due<=now() order by q.due limit 25 for update of b skip locked
 loop
  -- Recheck under the same title lock in case another session changed the reservation.
  select payload into entry_payload from public.newsletter_queue
   where book_id=job.book_id and not failed and due<=now() for update;
  if not found then continue; end if;
  begin
   perform public.newsletter_core(job.owner_id,'publish',job.book_id,null,entry_payload);
   delete from public.newsletter_queue where book_id=job.book_id;
   total:=total+1;
  exception when others then
   update public.newsletter_queue set failed=true where book_id=job.book_id;
  end;
 end loop;
 return total;
end $$;
revoke all on function public.newsletter_dispatch_due() from public,anon,authenticated,service_role;

-- Scheduler (omitted from in-memory PostgreSQL fixtures)
create extension if not exists pg_cron;
select cron.schedule('parari-newsletter-dispatch','* * * * *','select public.newsletter_dispatch_due()');
