-- Baseline Storage metadata from Production schema snapshot (no objects copied).
begin;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('application-delivery', 'application-delivery', false, 20971520, NULL),
  ('cpp-company-documents', 'cpp-company-documents', false, 20971520, ARRAY['application/pdf']::text[]),
  ('cpp-documents', 'cpp-documents', false, 20971520, ARRAY['application/pdf']::text[]),
  ('cpp-profile-photos', 'cpp-profile-photos', true, 5242880, ARRAY['image/jpeg', 'image/png', 'image/webp']::text[]),
  ('parari-images', 'parari-images', true, NULL, NULL)
on conflict (id) do update set name=excluded.name, public=excluded.public, file_size_limit=excluded.file_size_limit, allowed_mime_types=excluded.allowed_mime_types;

create policy "cpp_company_documents_delete" on storage.objects as permissive for delete to "authenticated" using (((bucket_id = 'cpp-company-documents'::text) AND cpp_can_edit_company((split_part(name, '/'::text, 1))::uuid, ( SELECT auth.uid() AS uid))));
create policy "cpp_company_documents_insert" on storage.objects as permissive for insert to "authenticated" with check (((bucket_id = 'cpp-company-documents'::text) AND cpp_can_edit_company((split_part(name, '/'::text, 1))::uuid, ( SELECT auth.uid() AS uid))));
create policy "cpp_company_documents_select" on storage.objects as permissive for select to "authenticated" using (((bucket_id = 'cpp-company-documents'::text) AND cpp_can_access_company((split_part(name, '/'::text, 1))::uuid, ( SELECT auth.uid() AS uid))));
create policy "cpp_company_documents_update" on storage.objects as permissive for update to "authenticated" using (((bucket_id = 'cpp-company-documents'::text) AND cpp_can_edit_company((split_part(name, '/'::text, 1))::uuid, ( SELECT auth.uid() AS uid)))) with check (((bucket_id = 'cpp-company-documents'::text) AND cpp_can_edit_company((split_part(name, '/'::text, 1))::uuid, ( SELECT auth.uid() AS uid))));
create policy "cpp_documents_delete_own" on storage.objects as permissive for delete to "authenticated" using (((bucket_id = 'cpp-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "cpp_documents_insert_own" on storage.objects as permissive for insert to "authenticated" with check (((bucket_id = 'cpp-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "cpp_documents_select_authorized" on storage.objects as permissive for select to "authenticated" using (((bucket_id = 'cpp-documents'::text) AND (((storage.foldername(name))[1] = (auth.uid())::text) OR (storage.allow_any_operation(ARRAY['object.get_authenticated'::text, 'object.get_authenticated_info'::text]) AND (EXISTS ( SELECT 1
   FROM cpp_research_summaries s
  WHERE ((s.pdf_path = objects.name) AND cpp_security.can_read_researcher(s.user_id))))))));
create policy "cpp_documents_update_own" on storage.objects as permissive for update to "authenticated" using (((bucket_id = 'cpp-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))) with check (((bucket_id = 'cpp-documents'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "cpp_profile_photos_delete_own" on storage.objects as permissive for delete to "authenticated" using (((bucket_id = 'cpp-profile-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "cpp_profile_photos_insert_own" on storage.objects as permissive for insert to "authenticated" with check (((bucket_id = 'cpp-profile-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "cpp_profile_photos_select_own" on storage.objects as permissive for select to "authenticated" using (((bucket_id = 'cpp-profile-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "cpp_profile_photos_update_own" on storage.objects as permissive for update to "authenticated" using (((bucket_id = 'cpp-profile-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text))) with check (((bucket_id = 'cpp-profile-photos'::text) AND ((storage.foldername(name))[1] = (( SELECT auth.uid() AS uid))::text)));
create policy "parari_images_auth_delete_own" on storage.objects as permissive for delete to "authenticated" using (((bucket_id = 'parari-images'::text) AND (owner = auth.uid())));
create policy "parari_images_insert_with_plan_quota" on storage.objects as permissive for insert to "authenticated" with check (((bucket_id = 'parari-images'::text) AND (name ~~ ((( SELECT auth.uid() AS uid))::text || '/%'::text)) AND private.parari_can_upload_image(name, metadata)));
create policy "parari_images_owner_delete" on storage.objects as permissive for delete to "authenticated" using (((bucket_id = 'parari-images'::text) AND ((storage.foldername(name))[1] = (auth.uid())::text)));
create policy "parari_images_public_read" on storage.objects as permissive for select to public using ((bucket_id = 'parari-images'::text));
create policy "parari_images_update_with_plan_quota" on storage.objects as permissive for update to "authenticated" using (((bucket_id = 'parari-images'::text) AND (name ~~ ((( SELECT auth.uid() AS uid))::text || '/%'::text)))) with check (((bucket_id = 'parari-images'::text) AND (name ~~ ((( SELECT auth.uid() AS uid))::text || '/%'::text)) AND private.parari_can_upload_image(name, metadata)));
create policy "public_read 1jrbylq_0" on storage.objects as permissive for select to public using ((bucket_id = 'parari-images'::text));
commit;
