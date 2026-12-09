-- Pure decoder only; service-role invocation must not require broad private schema access.
ALTER FUNCTION private.decode_page_translation_ssot(text) SET SCHEMA public;
CREATE OR REPLACE FUNCTION private.guard_page_translation_ssot()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog'
AS $function$
declare
  old_has boolean:=false; new_has boolean; old_decoded jsonb; new_decoded jsonb; old_state jsonb; new_state jsonb;
begin
  if tg_op='UPDATE' then
    if new.content is not distinct from old.content then return new; end if;
    old_has:=coalesce(old.content,'') ~* '(?n)^[[:blank:]]*pageTranslation(Data|State)[[:blank:]]*:';
  end if;
  new_has:=coalesce(new.content,'') ~* '(?n)^[[:blank:]]*pageTranslation(Data|State)[[:blank:]]*:';
  if not old_has and not new_has then return new; end if;
  if current_user not in ('service_role','postgres','supabase_admin') then raise exception using message='PARARI_TRANSLATION_SERVER_SAVE_REQUIRED',errcode='42501'; end if;
  if tg_op='INSERT' or not new_has then raise exception using message='PARARI_TRANSLATION_STATE_PROTECTED',errcode='23514'; end if;
  new_decoded:=public.decode_page_translation_ssot(new.content);
  new_state:=new_decoded->'state';
  if old_has then
    old_decoded:=public.decode_page_translation_ssot(old.content);
    old_state:=old_decoded->'state';
    if strpos(old.content,chr(10)||'pageTranslationData:'||chr(10))>0 and strpos(new.content,chr(10)||'pageTranslationData:'||chr(10))=0 then
      raise exception using message='PARARI_TRANSLATION_STATE_PROTECTED',errcode='23514';
    end if;
    if new_decoded->>'source' is distinct from old_decoded->>'source' then
      if (new_state->>'sourceVersion')::bigint is distinct from (old_state->>'sourceVersion')::bigint+1
        or new_state->'editions' is distinct from old_state->'editions' then
        raise exception using message='PARARI_TRANSLATION_SOURCE_REVISION_REQUIRED',errcode='23514';
      end if;
    elsif new_state->>'sourceVersion' is distinct from old_state->>'sourceVersion' then
      raise exception using message='PARARI_TRANSLATION_SOURCE_REVISION_REQUIRED',errcode='23514';
    end if;
  end if;
  return new;
end;
$function$
;
REVOKE ALL ON FUNCTION public.decode_page_translation_ssot(text) FROM public,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.decode_page_translation_ssot(text) TO service_role;
