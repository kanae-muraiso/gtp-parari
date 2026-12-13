-- Count official issues per title, independently of numbering and TESTs.
-- Recheck at dispatch since the publisher's plan may change after scheduling.
create function public.newsletter_check_free_capacity()
returns trigger language plpgsql security definer set search_path='' as $$
declare
  publisher_id uuid;
  target_id uuid;
  destination_name text;
begin
  select owner_id into strict publisher_id from public.newsletter_books
    where id=new.book_id for update;
  if exists(select from public.profiles where user_id=publisher_id and is_monitor)
    or exists(select from public.user_billing where user_id=publisher_id
      and plan in ('plus','organizer','host','pro') and billing_status in ('active','trialing'))
    then return new;
  end if;
  if tg_table_name='newsletter_queue' then
    destination_name := new.destination;
  end if;
  for target_id in
    select id from public.newsletter_books where owner_id=publisher_id and
      (case when destination_name is null then id=new.book_id
        else destination_name='both' or customer=(destination_name='customer') end)
      order by customer for update
  loop
    if (select count(*) from public.newsletter_issues where book_id=target_id)>=10 then
      raise exception 'issue_limit';
    end if;
  end loop;
  return new;
end; $$;
revoke all on function public.newsletter_check_free_capacity() from public,anon,authenticated;
create trigger newsletter_free_issue_limit before insert on public.newsletter_issues
  for each row execute function public.newsletter_check_free_capacity();
create trigger newsletter_free_schedule_limit before insert or update of due on public.newsletter_queue
  for each row execute function public.newsletter_check_free_capacity();
