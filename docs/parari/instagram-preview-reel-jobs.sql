-- 2026-12-23 JST — Instagram-only temporary Reel media/job infrastructure.
-- Apply to the approved development project, never to production without review.
begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('parari-reel-temporary','parari-reel-temporary',false,25*1024*1024,array['video/mp4']);
-- Existing storage.objects policies are scoped to their own buckets. No new
-- public/client policies for this bucket; future server-created signed URLs only.
create table public.parari_instagram_reel_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_user_id uuid not null references auth.users(id) on delete cascade,
  work_id uuid not null,
  account_generation uuid not null,
  ig_user_id text not null check (ig_user_id ~ '^[0-9]{1,32}$'),
  idempotency_key uuid not null,
  video_sha256 text not null check (video_sha256 ~ '^[a-f0-9]{64}$'),
  video_bytes integer not null check (video_bytes between 1 and 25*1024*1024),
  caption text not null check (char_length(caption)<=2200),
  share_to_feed boolean not null default false,
  status text not null default 'awaiting_upload' check (status in ('awaiting_upload','uploaded','creating','processing','ready','publishing','published','uncertain','failed','cancelled','expired')),
  container_id text check (container_id ~ '^[0-9]{1,32}$'),
  media_id text check (media_id ~ '^[0-9]{1,32}$'),
  permalink text,
  error_code text check (error_code is null or error_code ~ '^[A-Za-z0-9_]{1,64}$'),
  confirmed_at timestamptz not null default now(),
  expires_at timestamptz not null default now()+interval '2 hours',
  updated_at timestamptz not null default now(),
  media_removed_at timestamptz,
  unique(owner_user_id,account_generation,idempotency_key),
  check (status<>'published' or media_id is not null),
  check (status not in ('processing','ready','publishing','published') or container_id is not null)
);
create index parari_instagram_reel_jobs_owner_updated_idx on public.parari_instagram_reel_jobs(owner_user_id,updated_at desc);
create index parari_instagram_reel_jobs_cleanup_idx on public.parari_instagram_reel_jobs(expires_at) where media_removed_at is null;
alter table public.parari_instagram_reel_jobs enable row level security;
revoke all on table public.parari_instagram_reel_jobs from public,anon,authenticated;
grant select,insert,update,delete on table public.parari_instagram_reel_jobs to service_role;
comment on table public.parari_instagram_reel_jobs is 'Server-only short-lived Reel publication jobs, derivative video digest and consent; no original work content or token.';
commit;
