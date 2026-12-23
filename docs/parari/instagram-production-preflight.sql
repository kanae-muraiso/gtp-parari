-- READ-ONLY preflight. Run only against explicitly selected target gtp or parari-dev.
-- No existing records, secret values, DDL, cron commands or storage object writes.
select current_database() as database_name;
select c.relname as name, c.relrowsecurity as row_security,
  has_table_privilege('anon',c.oid,'SELECT') as anon_read,
  has_table_privilege('anon',c.oid,'INSERT') or has_table_privilege('anon',c.oid,'UPDATE') or has_table_privilege('anon',c.oid,'DELETE') as anon_write,
  has_table_privilege('authenticated',c.oid,'SELECT') as authenticated_read,
  has_table_privilege('authenticated',c.oid,'INSERT') or has_table_privilege('authenticated',c.oid,'UPDATE') or has_table_privilege('authenticated',c.oid,'DELETE') as authenticated_write
from pg_class c join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relkind='r'
  and (c.relname like 'parari_instagram_%' or c.relname='parari_reel_cleanup_auth')
order by c.relname;

select p.proname, p.prosecdef as security_definer,
  has_function_privilege('anon',p.oid,'EXECUTE') as anon_execute,
  has_function_privilege('authenticated',p.oid,'EXECUTE') as authenticated_execute
from pg_proc p join pg_namespace n on n.oid=p.pronamespace
where n.nspname='public' and p.proname in ('parari_begin_instagram_deletion','parari_guard_instagram_deletion','parari_claim_reel_render')
order by p.proname;

select id, public, file_size_limit, allowed_mime_types from storage.buckets
where id='parari-reel-temporary';
-- Inspect all expressions: broad policies could inadvertently grant access to the new bucket.
select policyname,cmd,roles,qual,with_check from pg_policies
where schemaname='storage' and tablename='objects' order by policyname;

select extname,extversion from pg_extension
where extname in ('pgcrypto','pg_cron','pg_net','supabase_vault')
order by extname;
