-- Preview-only bounded fallback encoder. One durable row per connected owner.
begin;
create table public.parari_instagram_reel_render_limits (
  owner_user_id uuid primary key references auth.users(id) on delete cascade,
  window_day date not null,
  attempts integer not null check (attempts between 1 and 10),
  last_render_at timestamptz not null
);
alter table public.parari_instagram_reel_render_limits enable row level security;
revoke all on table public.parari_instagram_reel_render_limits from public,anon,authenticated;
grant select,insert,update on table public.parari_instagram_reel_render_limits to service_role;
create function public.parari_claim_reel_render(p_owner uuid) returns boolean
language sql security invoker set search_path='' as $$
with claimed as (
  insert into public.parari_instagram_reel_render_limits as limits(owner_user_id,window_day,attempts,last_render_at)
  values (p_owner,(now() at time zone 'UTC')::date,1,now())
  on conflict (owner_user_id) do update
    set window_day=excluded.window_day,attempts=case when limits.window_day=excluded.window_day then limits.attempts+1 else 1 end,last_render_at=excluded.last_render_at
  where limits.last_render_at<=now()-interval '60 seconds' and (limits.window_day<>excluded.window_day or limits.attempts<10)
  returning owner_user_id
) select exists(select 1 from claimed)
$$;
revoke all on function public.parari_claim_reel_render(uuid) from public,anon,authenticated;
grant execute on function public.parari_claim_reel_render(uuid) to service_role;
commit;
