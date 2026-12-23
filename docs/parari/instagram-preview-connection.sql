-- Instagram OAuth connection: apply only to the explicitly approved preview DB.
-- 2026-12-23 JST. One owner row, independent of all PAGE/BOOK SSOT.
-- Pending authorization is staged separately from the confirmed connection.
-- Atomic compare-and-set on the pending state prevents replay and reconnect races.
begin;
create table public.parari_instagram_connections (
  owner_user_id uuid primary key references auth.users(id) on delete cascade,
  generation uuid,
  ig_user_id text,
  username text,
  account_type text,
  granted_scopes text[],
  token_ciphertext text,
  issued_at timestamptz,
  expires_at timestamptz,
  oauth_state_hash text unique,
  oauth_browser_hash text,
  oauth_expires_at timestamptz,
  oauth_claimed_at timestamptz,
  oauth_work_id uuid,
  oauth_locale text,
  pending_ig_user_id text,
  pending_username text,
  pending_account_type text,
  pending_granted_scopes text[],
  pending_token_ciphertext text,
  pending_issued_at timestamptz,
  pending_expires_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint instagram_active_all_or_none check (
    (num_nonnulls(generation,ig_user_id,username,account_type,granted_scopes,token_ciphertext,issued_at,expires_at)=0)
    or (num_nonnulls(generation,ig_user_id,username,account_type,granted_scopes,token_ciphertext,issued_at,expires_at)=8
      and ig_user_id ~ '^[0-9]{1,32}$' and username ~ '^[A-Za-z0-9_.]{1,30}$'
      and account_type in ('BUSINESS','CREATOR','MEDIA_CREATOR')
      and granted_scopes @> array['instagram_business_basic','instagram_business_content_publish']::text[]
      and expires_at > issued_at and token_ciphertext like 'v1.%')
  ),
  constraint instagram_state_all_or_none check (
    (num_nonnulls(oauth_state_hash,oauth_browser_hash,oauth_expires_at,oauth_work_id,oauth_locale,oauth_claimed_at)=0)
    or (num_nonnulls(oauth_state_hash,oauth_browser_hash,oauth_expires_at,oauth_work_id,oauth_locale)=5
      and oauth_state_hash ~ '^[a-f0-9]{64}$' and oauth_browser_hash ~ '^[a-f0-9]{64}$'
      and oauth_locale in ('ja','en','ko','zh-CN','zh-TW','es','pt-BR','de','fr','it'))
  ),
  constraint instagram_pending_all_or_none check (
    (num_nonnulls(pending_ig_user_id,pending_username,pending_account_type,pending_granted_scopes,pending_token_ciphertext,pending_issued_at,pending_expires_at)=0)
    or (num_nonnulls(pending_ig_user_id,pending_username,pending_account_type,pending_granted_scopes,pending_token_ciphertext,pending_issued_at,pending_expires_at)=7
      and oauth_state_hash is not null and oauth_claimed_at is not null
      and pending_ig_user_id ~ '^[0-9]{1,32}$' and pending_username ~ '^[A-Za-z0-9_.]{1,30}$'
      and pending_account_type in ('BUSINESS','CREATOR','MEDIA_CREATOR')
      and pending_granted_scopes @> array['instagram_business_basic','instagram_business_content_publish']::text[]
      and pending_expires_at > pending_issued_at and pending_token_ciphertext like 'v1.%')
  )
);
alter table public.parari_instagram_connections enable row level security;
revoke all on table public.parari_instagram_connections from public, anon, authenticated;
grant select, insert, update, delete on table public.parari_instagram_connections to service_role;
-- No client RLS policies: only the server service-role API may access this table.
comment on table public.parari_instagram_connections is 'Server-only Instagram OAuth state and encrypted confirmed/pending connection; never contains work SSOT.';
commit;
