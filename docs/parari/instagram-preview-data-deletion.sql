-- 2026-12-23 JST — Instagram preview-only owner data deletion.
-- Dedicated integration data only. No PAGE/BOOK/SSOT, original images, billing,
-- Auth user deletion, storage.objects SQL mutation, or production migration.
begin;
create table public.parari_instagram_deletions (
  owner_user_id uuid primary key references auth.users(id) on delete cascade,
  requested_at timestamptz not null default now(),
  finish_after timestamptz not null default now()+interval '4 hours',
  last_checked_at timestamptz,
  lease_id uuid,
  lease_until timestamptz,
  check(finish_after>=requested_at+interval '4 hours'),
  check((lease_id is null)=(lease_until is null))
);
alter table public.parari_instagram_deletions enable row level security;
revoke all on table public.parari_instagram_deletions from public,anon,authenticated;
grant select,insert,update,delete on table public.parari_instagram_deletions to service_role;
grant delete on table public.parari_instagram_reel_render_limits to service_role;
comment on table public.parari_instagram_deletions is 'Temporary owner-only cleanup marker. No Meta identifiers, tokens, work contents or captions. Removed after final sweep.';

-- Protect all existing mutation paths, including old preview builds. Ordinary
-- PostgREST writes take a row-exclusive table lock. The begin RPC serializes
-- these short transactions using share-row-exclusive locks on the three tables.
-- After deletion, an already-running OAuth callback cannot recreate its row.
create function public.parari_guard_instagram_deletion() returns trigger
language plpgsql security invoker set search_path='' as $$
begin
  if tg_op='UPDATE' and new.owner_user_id<>old.owner_user_id then
    raise exception 'instagram_owner_immutable' using errcode='23514';
  end if;
  if exists(select 1 from public.parari_instagram_deletions d where d.owner_user_id=new.owner_user_id) then
    raise exception 'instagram_deletion_pending' using errcode='23514';
  end if;
  return new;
end;
$$;
revoke all on function public.parari_guard_instagram_deletion() from public,anon,authenticated;
grant execute on function public.parari_guard_instagram_deletion() to service_role;
create trigger parari_instagram_connections_deletion_guard before insert or update
on public.parari_instagram_connections for each row execute function public.parari_guard_instagram_deletion();
create trigger parari_instagram_jobs_deletion_guard before insert or update
on public.parari_instagram_reel_jobs for each row execute function public.parari_guard_instagram_deletion();
create trigger parari_instagram_render_deletion_guard before insert or update
on public.parari_instagram_reel_render_limits for each row execute function public.parari_guard_instagram_deletion();

-- Only server-verified owners are passed by the API. No public/authenticated
-- execute grant. Never accept the owner from the browser body.
create function public.parari_begin_instagram_deletion(p_owner uuid) returns text
language plpgsql security invoker set search_path='' as $$
begin
  if p_owner is null then raise exception 'owner_required'; end if;
  lock table public.parari_instagram_connections, public.parari_instagram_reel_jobs,
    public.parari_instagram_reel_render_limits in share row exclusive mode;
  if exists(select 1 from public.parari_instagram_deletions where owner_user_id=p_owner) then
    return 'pending';
  end if;
  -- A worker that already holds a creating/publishing claim may have begun
  -- an external side effect. Do not claim deletion succeeded in that window.
  if exists(select 1 from public.parari_instagram_reel_jobs
      where owner_user_id=p_owner and status in ('creating','publishing')) then
    return 'busy';
  end if;
  insert into public.parari_instagram_deletions(owner_user_id) values(p_owner);
  delete from public.parari_instagram_connections where owner_user_id=p_owner;
  delete from public.parari_instagram_reel_jobs where owner_user_id=p_owner;
  delete from public.parari_instagram_reel_render_limits where owner_user_id=p_owner;
  return 'queued';
end;
$$;
revoke all on function public.parari_begin_instagram_deletion(uuid) from public,anon,authenticated;
grant execute on function public.parari_begin_instagram_deletion(uuid) to service_role;
commit;
