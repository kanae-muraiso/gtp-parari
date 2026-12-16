-- Operational state only. BOOK/PAGE content and publication order remain in parari_books SSOT.
create table public.parari_newsletter_issue_operations (
  book_id uuid primary key references public.parari_books(id) on delete cascade,
  issue_id uuid not null references public.parari_books(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  test_recipients uuid[] not null default '{}',
  test_revision integer,
  test_sent_at timestamptz,
  scheduled_at timestamptz,
  scheduled_book_revision integer,
  scheduled_issue_revision integer,
  schedule_token uuid,
  schedule_error text,
  updated_at timestamptz not null default now(),
  check (book_id <> issue_id),
  check (cardinality(test_recipients) <= 11),
  check ((scheduled_at is null and schedule_token is null) or
    (scheduled_at is not null and schedule_token is not null and scheduled_book_revision is not null and scheduled_issue_revision is not null))
);
create index parari_newsletter_operations_issue_idx on public.parari_newsletter_issue_operations(issue_id);
create index parari_newsletter_operations_due_idx on public.parari_newsletter_issue_operations(scheduled_at) where scheduled_at is not null;
create index parari_newsletter_operations_test_idx on public.parari_newsletter_issue_operations using gin(test_recipients);
alter table public.parari_newsletter_issue_operations enable row level security;
revoke all on public.parari_newsletter_issue_operations from public, anon, authenticated;
grant select, insert, update, delete on public.parari_newsletter_issue_operations to service_role;

-- Revisions are checked under row locks. A normal author save invalidates
-- the reservation and any live test grant; recipient IDs are retained for reuse.
-- This guard only touches operation rows associated with the changed work.
create function public.parari_invalidate_newsletter_operations()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if old.content is distinct from new.content or old.revision is distinct from new.revision
      or old.visibility is distinct from new.visibility or old.owner is distinct from new.owner
      or old.is_deleted is distinct from new.is_deleted or old.expires_at is distinct from new.expires_at then
    update public.parari_newsletter_issue_operations
      set test_revision=null, test_sent_at=null,
          schedule_error=case when scheduled_at is not null then '原稿または作品設定が変更されたため予約を解除しました。' else schedule_error end,
          scheduled_at=null, scheduled_book_revision=null, scheduled_issue_revision=null, schedule_token=null,
          updated_at=now()
      where (book_id=new.id or issue_id=new.id) and (test_revision is not null or scheduled_at is not null);
  end if;
  return new;
end $$;
revoke all on function public.parari_invalidate_newsletter_operations() from public, anon, authenticated;
create trigger parari_newsletter_operations_work_change after update on public.parari_books
for each row execute function public.parari_invalidate_newsletter_operations();

-- Only the trusted server can supply the two SSOTs derived by the same existing
-- newsletter helper. The RPC is a transaction boundary, not a second parser.
-- The token invalidates a canceled or rescheduled concurrent invocation.
create function public.parari_publish_scheduled_newsletter(
  p_book uuid, p_token uuid, p_owner uuid, p_issue uuid,
  p_book_revision integer, p_issue_revision integer,
  p_book_ssot text, p_issue_ssot text, p_issue_title text
) returns boolean language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; i public.parari_books%rowtype;
  op public.parari_newsletter_issue_operations%rowtype;
begin
  -- Lock works first, then operations (ordinary saves lock a work before trigger).
  perform 1 from public.parari_books where id in (p_book,p_issue) order by id for update;
  select * into b from public.parari_books where id=p_book;
  select * into i from public.parari_books where id=p_issue;
  select * into op from public.parari_newsletter_issue_operations where book_id=p_book for update;
  if not found or op.schedule_token is distinct from p_token or op.issue_id is distinct from p_issue
      or op.owner_id is distinct from p_owner or op.scheduled_at is null or op.scheduled_at>now()
      or op.scheduled_book_revision is distinct from p_book_revision
      or op.scheduled_issue_revision is distinct from p_issue_revision then return false; end if;
  if b.id is null or i.id is null or b.owner is distinct from p_owner or i.owner is distinct from p_owner
      or b.revision is distinct from p_book_revision or i.revision is distinct from p_issue_revision
      or i.visibility is distinct from 'private' or b.is_deleted is true or i.is_deleted is true
      or (b.expires_at is not null and b.expires_at<=now()) or (i.expires_at is not null and i.expires_at<=now())
      or position('[PAGE_REF id='||p_issue::text||']' in coalesce(b.content,''))>0
      or exists(select 1 from public.commerce_products where work_id in (p_book,p_issue) and product_type='work' and (active is true or listing_visibility is not null)) then return false; end if;
  update public.parari_books set content=p_issue_ssot,title=p_issue_title,updated_at=now(),updated_by=p_owner where id=p_issue;
  update public.parari_books set content=p_book_ssot,updated_at=now(),updated_by=p_owner where id=p_book;
  -- Triggers also invalidate; clear the scheduling message on successful publication.
  update public.parari_newsletter_issue_operations set scheduled_at=null,scheduled_book_revision=null,scheduled_issue_revision=null,
     schedule_token=null,schedule_error=null,test_revision=null,test_sent_at=null,updated_at=now()
     where book_id=p_book;
  return true;
end $$;
revoke all on function public.parari_publish_scheduled_newsletter(uuid,uuid,uuid,uuid,integer,integer,text,text,text) from public,anon,authenticated;
grant execute on function public.parari_publish_scheduled_newsletter(uuid,uuid,uuid,uuid,integer,integer,text,text,text) to service_role;

-- Auth/SSOT validation is performed in the author route. Check locked rows
-- again before storing a grant or reservation; do not overwrite a newer draft.
create function public.parari_set_newsletter_operation(
  p_book uuid,p_issue uuid,p_owner uuid,p_book_revision integer,p_issue_revision integer,
  p_action text,p_recipients uuid[] default '{}',p_due timestamptz default null
) returns boolean language plpgsql security invoker set search_path='' as $$
declare b public.parari_books%rowtype; i public.parari_books%rowtype;
begin
  perform 1 from public.parari_books where id in (p_book,p_issue) order by id for update;
  select * into b from public.parari_books where id=p_book;
  select * into i from public.parari_books where id=p_issue;
  if b.id is null or i.id is null or b.owner is distinct from p_owner or i.owner is distinct from p_owner
      or b.revision is distinct from p_book_revision or i.revision is distinct from p_issue_revision
      or i.visibility is distinct from 'private' or b.is_deleted is true or i.is_deleted is true
      or (b.expires_at is not null and b.expires_at<=now()) or (i.expires_at is not null and i.expires_at<=now())
      or position('[PAGE_REF id='||p_issue::text||']' in coalesce(b.content,''))>0
      or exists(select 1 from public.commerce_products where work_id in (p_book,p_issue) and product_type='work' and (active is true or listing_visibility is not null))
      or p_action not in ('test','stop-test','schedule','cancel') then return false; end if;
  if p_action='test' and (p_recipients is null or cardinality(p_recipients)>11 or not(p_owner=any(p_recipients))) then return false; end if;
  if p_action='schedule' and (p_due is null or p_due<=now()) then return false; end if;
  if p_action in ('test','schedule') then
    insert into public.parari_newsletter_issue_operations(book_id,issue_id,owner_id) values(p_book,p_issue,p_owner)
      on conflict(book_id) do update set issue_id=excluded.issue_id,
        test_revision=case when parari_newsletter_issue_operations.issue_id=excluded.issue_id then parari_newsletter_issue_operations.test_revision else null end,
        test_sent_at=case when parari_newsletter_issue_operations.issue_id=excluded.issue_id then parari_newsletter_issue_operations.test_sent_at else null end,
        scheduled_at=case when parari_newsletter_issue_operations.issue_id=excluded.issue_id then parari_newsletter_issue_operations.scheduled_at else null end,
        scheduled_book_revision=case when parari_newsletter_issue_operations.issue_id=excluded.issue_id then parari_newsletter_issue_operations.scheduled_book_revision else null end,
        scheduled_issue_revision=case when parari_newsletter_issue_operations.issue_id=excluded.issue_id then parari_newsletter_issue_operations.scheduled_issue_revision else null end,
        schedule_token=case when parari_newsletter_issue_operations.issue_id=excluded.issue_id then parari_newsletter_issue_operations.schedule_token else null end,
        schedule_error=null,updated_at=now()
      where parari_newsletter_issue_operations.owner_id=p_owner;
  end if;
  if p_action='test' then
    update public.parari_newsletter_issue_operations set test_recipients=p_recipients,test_revision=p_issue_revision,test_sent_at=now(),updated_at=now()
     where book_id=p_book and issue_id=p_issue and owner_id=p_owner;
  elsif p_action='stop-test' then
    update public.parari_newsletter_issue_operations set test_revision=null,test_sent_at=null,updated_at=now()
     where book_id=p_book and issue_id=p_issue and owner_id=p_owner;
  elsif p_action='schedule' then
    update public.parari_newsletter_issue_operations set scheduled_at=p_due,scheduled_book_revision=p_book_revision,
      scheduled_issue_revision=p_issue_revision,schedule_token=gen_random_uuid(),schedule_error=null,updated_at=now()
     where book_id=p_book and issue_id=p_issue and owner_id=p_owner;
  else
    update public.parari_newsletter_issue_operations set scheduled_at=null,scheduled_book_revision=null,scheduled_issue_revision=null,
      schedule_token=null,schedule_error=null,updated_at=now() where book_id=p_book and issue_id=p_issue and owner_id=p_owner;
  end if;
  return found;
end $$;
revoke all on function public.parari_set_newsletter_operation(uuid,uuid,uuid,integer,integer,text,uuid[],timestamptz) from public,anon,authenticated;
grant execute on function public.parari_set_newsletter_operation(uuid,uuid,uuid,integer,integer,text,uuid[],timestamptz) to service_role;
