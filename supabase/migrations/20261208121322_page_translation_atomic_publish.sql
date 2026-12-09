-- Atomic owner-approved translation publication. Service-only RPC.
create function public.publish_page_translation(
 p_page_id uuid, p_owner uuid, p_content text, p_revision integer,
 p_locale text, p_source_revision text, p_grammar_version text,
 p_draft_version integer, p_values jsonb
) returns boolean
language plpgsql security invoker set search_path = ''
as $fn$
declare d public.parari_page_translations%rowtype;
begin
  perform 1 from public.parari_books b
   where b.id=p_page_id and b.owner=p_owner and b.is_deleted is not true
     and b.created_at >= '2026-12-07T15:00:00Z'::timestamptz
     and b.revision=p_revision and b.content=p_content
   for update;
  if not found then return false; end if;
  select * into d from public.parari_page_translations t
    where t.page_id=p_page_id and t.locale=p_locale and t.status='draft'
      and t.row_version=p_draft_version and t.source_revision=p_source_revision
      and t.grammar_version=p_grammar_version and t.translated_values=p_values
    for update;
  if not found then return false; end if;
  insert into public.parari_page_translations as t
    (page_id,locale,source_locale,grammar_version,source_revision,status,translated_values,row_version,updated_at)
    values(d.page_id,d.locale,d.source_locale,d.grammar_version,d.source_revision,'published',d.translated_values,1,now())
    on conflict(page_id,locale,status) do update set
      source_locale=excluded.source_locale, grammar_version=excluded.grammar_version,
      source_revision=excluded.source_revision, translated_values=excluded.translated_values,
      row_version=t.row_version+1, updated_at=now();
  return true;
end;
$fn$;
revoke all on function public.publish_page_translation(uuid,uuid,text,integer,text,text,text,integer,jsonb) from public,anon,authenticated;
grant execute on function public.publish_page_translation(uuid,uuid,text,integer,text,text,text,integer,jsonb) to service_role;
