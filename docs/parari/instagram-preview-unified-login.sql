-- Preview only. New Meta apps use Unified Login.
-- Refuse to change a database that already has connection or job data.
begin;
lock table public.parari_instagram_connections, public.parari_instagram_reel_jobs in access exclusive mode;
do $$ begin
  if exists(select 1 from public.parari_instagram_connections)
     or exists(select 1 from public.parari_instagram_reel_jobs) then
    raise exception 'Unified Login migration requires an empty preview integration';
  end if;
end $$;
alter table public.parari_instagram_connections
  add column client_business_id text,
  add column config_id text,
  add column pending_client_business_id text,
  add column pending_config_id text,
  drop constraint instagram_active_all_or_none,
  drop constraint instagram_pending_all_or_none,
  add constraint instagram_active_all_or_none check (
    (num_nonnulls(generation,client_business_id,config_id,ig_user_id,username,account_type,granted_scopes,token_ciphertext,issued_at,expires_at)=0)
    or (num_nonnulls(generation,client_business_id,config_id,ig_user_id,username,account_type,granted_scopes,token_ciphertext,issued_at,expires_at)=10
      and ig_user_id ~ '^[0-9]{1,32}$' and username ~ '^[A-Za-z0-9_.]{1,30}$'
      and client_business_id ~ '^[0-9]{1,32}$' and config_id ~ '^[0-9]{1,32}$'
      and account_type = 'PROFESSIONAL'
      and granted_scopes @> array['instagram_basic','instagram_content_publish']::text[]
      and expires_at > issued_at and token_ciphertext like 'v1.%')
  ),
  add constraint instagram_pending_all_or_none check (
    (num_nonnulls(pending_client_business_id,pending_config_id,pending_ig_user_id,pending_username,pending_account_type,pending_granted_scopes,pending_token_ciphertext,pending_issued_at,pending_expires_at)=0)
    or (num_nonnulls(pending_client_business_id,pending_config_id,pending_ig_user_id,pending_username,pending_account_type,pending_granted_scopes,pending_token_ciphertext,pending_issued_at,pending_expires_at)=9
      and oauth_state_hash is not null and oauth_claimed_at is not null
      and pending_ig_user_id ~ '^[0-9]{1,32}$' and pending_username ~ '^[A-Za-z0-9_.]{1,30}$'
      and pending_client_business_id ~ '^[0-9]{1,32}$' and pending_config_id ~ '^[0-9]{1,32}$'
      and pending_account_type = 'PROFESSIONAL'
      and pending_granted_scopes @> array['instagram_basic','instagram_content_publish']::text[]
      and pending_expires_at > pending_issued_at and pending_token_ciphertext like 'v1.%')
  );
commit;
