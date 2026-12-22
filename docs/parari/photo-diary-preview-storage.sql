-- PHOTO DIARY phase 1: DEV project only (nthvimbghnxiqrilwgkp).
-- Do not run automatically in production. Existing buckets and policies unchanged.
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values ('parari-photo-diary','parari-photo-diary',false,1048576,array['image/jpeg']);

create function private.parari_can_upload_photo_diary(p_name text,p_metadata jsonb)
returns boolean language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := (select auth.uid());
  v_size bigint;
  v_used bigint;
begin
  if v_user is null or p_name is null or p_name !~ ('^'||v_user::text||'/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$') then
    return false;
  end if;
  v_size:=coalesce((p_metadata->>'size')::bigint,(p_metadata->>'contentLength')::bigint,0);
  if v_size<=0 or v_size>1048576 then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('parari-photo-diary:'||v_user::text,0));
  select coalesce(sum(coalesce(nullif(o.metadata->>'size','')::bigint,0)),0)
    into v_used from storage.objects o
    where o.bucket_id='parari-photo-diary' and o.name like v_user::text||'/%' and o.name<>p_name;
  return v_used+v_size<=31457280;
exception when invalid_text_representation or numeric_value_out_of_range then return false;
end;
$$;
revoke all on function private.parari_can_upload_photo_diary(text,jsonb) from public, anon;
grant execute on function private.parari_can_upload_photo_diary(text,jsonb) to authenticated;
create policy parari_photo_diary_select_own on storage.objects
for select to authenticated using (
  bucket_id='parari-photo-diary' and (storage.foldername(name))[1]=(select auth.uid())::text
);
create policy parari_photo_diary_insert_own on storage.objects
for insert to authenticated with check (
  bucket_id='parari-photo-diary' and (storage.foldername(name))[1]=(select auth.uid())::text
  and private.parari_can_upload_photo_diary(name,metadata)
);
create policy parari_photo_diary_delete_own on storage.objects
for delete to authenticated using (
  bucket_id='parari-photo-diary' and (storage.foldername(name))[1]=(select auth.uid())::text
);
