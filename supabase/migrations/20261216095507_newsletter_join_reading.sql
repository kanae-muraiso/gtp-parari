-- A late subscriber receives the current latest readable issue as unopened,
-- but does not become part of that issue's historical publication cohort.
create function public.parari_start_newsletter_reading()
returns trigger language plpgsql security definer set search_path='' as $$
declare b public.parari_books%rowtype; ref text[]; page_id uuid;
begin
  select * into b from public.parari_books where id=new.book_id;
  if b.id is null or b.visibility is distinct from 'public'
    or b.is_deleted is true or (b.expires_at is not null and b.expires_at<=now())
    or split_part(replace(coalesce(b.content,''),E'\r\n',E'\n'),E'\n\n',1) !~* '(^|\n)authoringSet:[ \t]*newsletter[ \t]*(\n|$)'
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
revoke all on function public.parari_start_newsletter_reading() from public,anon,authenticated;
create trigger parari_newsletter_start_reading after insert on public.parari_newsletter_subscriptions
for each row execute function public.parari_start_newsletter_reading();
