-- Approved development project only; deploy parari-reel-cleanup first.
select cron.schedule('parari-preview-reel-cleanup','*/10 * * * *',$cron$
select net.http_post(url:='https://YOUR_APPROVED_DEVELOPMENT_PROJECT.supabase.co/functions/v1/parari-reel-cleanup',
  headers:=jsonb_build_object('Content-Type','application/json','x-parari-cleanup-secret',(select decrypted_secret from vault.decrypted_secrets where name='parari_reel_cleanup_secret')),
  body:='{}'::jsonb,timeout_milliseconds:=55000);
$cron$);
