-- Instagram preview only. Existing PAGE/BOOK tables, authors, billing and
-- public buckets are untouched. Run on approved development project only.
begin;
lock table public.parari_instagram_reel_jobs in access exclusive mode;
-- This migration begins with no jobs; never invent a destination for old jobs.
do $$ begin if exists(select 1 from public.parari_instagram_reel_jobs) then raise exception 'Reel publication migration requires no existing jobs'; end if; end $$;
alter table public.parari_instagram_reel_jobs add column destination_username text not null check(destination_username ~ '^[A-Za-z0-9_.]{1,30}$');
create unique index parari_instagram_reel_jobs_one_active_owner on public.parari_instagram_reel_jobs(owner_user_id) where status in ('awaiting_upload','uploaded','creating','processing','ready','publishing','uncertain');
create unique index parari_instagram_reel_jobs_owner_intent on public.parari_instagram_reel_jobs(owner_user_id,idempotency_key);
-- A private Vault secret authorizes only a cleanup trigger. The secret is
-- generated in the database and never returned to the client or committed.
select vault.create_secret(encode(extensions.gen_random_bytes(32),'hex'),'parari_reel_cleanup_secret','Instagram preview cleanup trigger') where not exists(select 1 from vault.secrets where name='parari_reel_cleanup_secret');
-- Store only a verification digest in a server-only table. No SECURITY
-- DEFINER function or direct access to Vault is granted to API roles.
create table public.parari_reel_cleanup_auth (id integer primary key check(id=1),secret_sha256 text not null check(secret_sha256 ~ '^[a-f0-9]{64}$'));
alter table public.parari_reel_cleanup_auth enable row level security;
revoke all on table public.parari_reel_cleanup_auth from public,anon,authenticated;
grant select on table public.parari_reel_cleanup_auth to service_role;
insert into public.parari_reel_cleanup_auth(id,secret_sha256) select 1,encode(extensions.digest(decrypted_secret,'sha256'),'hex') from vault.decrypted_secrets where name='parari_reel_cleanup_secret';
commit;
