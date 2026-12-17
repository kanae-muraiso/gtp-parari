-- Allow link-accessible NEWSLETTERs to use the existing enrollment, receipt,
-- and notification paths. Ordinary BOOK enrollment remains public-only.
-- No changes to SSOT, tables, RLS, public discovery, grants, or existing rows.

create or replace function public.parari_join_newsletter(p_book_id uuid,p_user_id uuid)
RETURNS boolean LANGUAGE plpgsql SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  PERFORM 1 FROM public.parari_books
    WHERE id=p_book_id AND (visibility='public' OR (visibility='unlisted' AND public.parari_is_newsletter_book(content))) AND is_deleted IS NOT TRUE
    AND (expires_at IS NULL OR expires_at>now())
    AND (not public.parari_is_newsletter_book(content) or public.parari_newsletter_free_policy(content)) FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'Newsletter unavailable'; END IF;
  IF EXISTS(SELECT 1 FROM public.parari_newsletter_subscriptions WHERE book_id=p_book_id AND user_id=p_user_id) THEN
    RETURN true;
  END IF;
  IF (SELECT count(*) FROM public.parari_newsletter_subscriptions WHERE book_id=p_book_id)>=100 THEN
    RETURN false;
  END IF;
  INSERT INTO public.parari_newsletter_subscriptions(book_id,user_id)
    VALUES(p_book_id,p_user_id) ON CONFLICT DO NOTHING;
  RETURN true;
END;
$$;

create or replace function public.parari_record_newsletter_read(p_book uuid,p_issue uuid,p_user uuid,p_action text)
returns boolean language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; i public.parari_books%rowtype;
begin
  if p_action not in ('open','confirm') then return false; end if;
  perform id from public.parari_books where id in (p_book,p_issue) order by id for share;
  select * into b from public.parari_books where id=p_book;
  select * into i from public.parari_books where id=p_issue;
  if b.id is null or i.id is null or b.owner is distinct from i.owner or coalesce(b.visibility in ('public','unlisted'),false) is not true
    or i.visibility='membership' or b.is_deleted is true or i.is_deleted is true
    or (b.expires_at is not null and b.expires_at<=now()) or (i.expires_at is not null and i.expires_at<=now())
    or position('[PAGE_REF id='||p_issue::text||']' in coalesce(b.content,''))=0
    or not public.parari_is_newsletter_book(b.content)
    or not public.parari_newsletter_free_policy(b.content)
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
  if b.id is null or coalesce(b.visibility in ('public','unlisted'),false) is not true
    or b.is_deleted is true or (b.expires_at is not null and b.expires_at<=now())
    or not public.parari_is_newsletter_book(b.content)
    or not public.parari_newsletter_free_policy(b.content)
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
  where s.book_id=p_book and s.user_id=p_user and b.visibility in ('public','unlisted')
  and b.is_deleted is not true and i.is_deleted is not true and i.visibility is distinct from 'membership'
  and (b.expires_at is null or b.expires_at>now()) and (i.expires_at is null or i.expires_at>now())
  and public.parari_is_newsletter_book(b.content)
  and public.parari_newsletter_free_policy(b.content)
  and public.parari_newsletter_policy_value(b.content,'notification','all') in ('all','publication')
  and not exists(select 1 from public.parari_notification_preferences p where p.user_id=p_user and p.source='newsletter' and not p.enabled)
  and exists(select 1 from regexp_matches(replace(coalesce(b.content,''),E'\r\n',E'\n'),'^[ \t]*\[PAGE_REF id=([0-9a-f-]{36})\][ \t]*$','gim') m where lower(m[1])=p_issue::text)
  and not exists(select 1 from public.commerce_products c where c.work_id in (p_book,p_issue) and c.product_type='work' and (c.active is true or c.listing_visibility is not null))
 );
$$;
