-- Approval is scoped to one active subscription. It never charges the reader.
create table public.newsletter_upgrades (
 book_id uuid not null, reader uuid not null, requested_at timestamptz not null default now(),
 approved_at timestamptz, first_number int check(first_number>0),
 primary key(book_id,reader),
 foreign key(book_id,reader) references public.newsletter_subscriptions(book_id,reader) on delete cascade,
 check ((approved_at is null)=(first_number is null))
);
alter table public.newsletter_upgrades enable row level security;
revoke all on public.newsletter_upgrades from public,anon,authenticated,service_role;

create function public.newsletter_end_upgrade() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 delete from public.newsletter_upgrades where book_id=new.book_id and reader=new.reader;
 return new;
end $$;
revoke all on function public.newsletter_end_upgrade() from public,anon,authenticated,service_role;
create trigger newsletter_end_upgrade after update of ended_at on public.newsletter_subscriptions
 for each row when (new.ended_at is not null) execute function public.newsletter_end_upgrade();

alter function public.newsletter_action(uuid,text,uuid,uuid,jsonb) rename to newsletter_before_access;
revoke all on function public.newsletter_before_access(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated,service_role;
create function public.newsletter_action(p_actor uuid,p_action text,p_book uuid,p_issue uuid,p_data jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 b public.newsletter_books;
 result jsonb;
 request public.newsletter_upgrades;
begin
 if p_action in ('upgrade','cancelUpgrade','approveUpgrade','removeUpgrade','upgrades') then
   if p_actor is null then raise exception 'login'; end if;
   select * into b from public.newsletter_books where id=p_book for update;
   if not found then raise exception 'missing'; end if;
   if p_action in ('upgrade','cancelUpgrade') then
     if not exists(select from public.newsletter_subscriptions where book_id=p_book and reader=p_actor and ended_at is null)
       then raise exception 'missing'; end if;
     if p_action='upgrade' then
       insert into public.newsletter_upgrades(book_id,reader) values(p_book,p_actor) on conflict do nothing;
     else
       delete from public.newsletter_upgrades where book_id=p_book and reader=p_actor and approved_at is null;
       if not found then raise exception 'stale'; end if;
     end if;
   else
     if b.owner_id is distinct from p_actor then raise exception 'missing'; end if;
     if p_action='upgrades' then
       select jsonb_agg(jsonb_build_object('reader',u.reader,'email',a.email,'requested',u.requested_at,
          'approved',u.approved_at,'first',u.first_number) order by u.requested_at desc)
       into result from public.newsletter_upgrades u join auth.users a on a.id=u.reader where u.book_id=p_book;
       return jsonb_build_object('rows',coalesce(result,'[]'::jsonb));
     elsif p_action='approveUpgrade' then
       update public.newsletter_upgrades set approved_at=now(),first_number=greatest(b.last_number-1,1)
       where book_id=p_book and reader=(p_data->>'reader')::uuid and approved_at is null
         and requested_at=(p_data->>'requested')::timestamptz;
     else
       delete from public.newsletter_upgrades where book_id=p_book and reader=(p_data->>'reader')::uuid
         and requested_at=(p_data->>'requested')::timestamptz;
     end if;
     if not found then raise exception 'stale'; end if;
   end if;
   return jsonb_build_object('ok',true);
 end if;
 if p_action='readEdition' then
   result:=public.newsletter_before_access(p_actor,'read',p_book,p_issue,'{}'::jsonb);
   if (result->>'member')::boolean then
     select * into request from public.newsletter_upgrades where book_id=p_book and reader=p_actor;
     if found then
       return result||jsonb_build_object('upgrade',case when request.approved_at is null then 'pending' else 'paid' end,
          'firstPaid',request.first_number);
     end if;
   end if;
   return result;
 end if;
 result:=public.newsletter_before_access(p_actor,p_action,p_book,p_issue,p_data);
 -- Earlier previews only understand full-issue access. Never give them a mixed issue as unlocked.
 if p_action='read' and position('"editions":' in (result->>'source'))>0 then
   result:=result||jsonb_build_object('allowed',false);
 end if;
 return result;
end $$;
revoke all on function public.newsletter_action(uuid,text,uuid,uuid,jsonb) from public,anon,authenticated;
grant execute on function public.newsletter_action(uuid,text,uuid,uuid,jsonb) to service_role;
