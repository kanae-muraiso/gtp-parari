-- Preserve the original guard and restrictive read policy while accepting an
-- indexed trailing translation section. All storage remains one SSOT value.
create or replace function private.decode_page_translation_ssot(p_content text)
returns jsonb language plpgsql security invoker set search_path=pg_catalog
as $fn$
declare
  marker constant text := chr(10)||'pageTranslationData:'||chr(10);
  prefix constant text := 'pageTranslationState: ';
  pos integer; head_end integer; tail_end integer; i integer;
  src text; tail text; lines text[]; idx jsonb; st jsonb; ed jsonb; val jsonb;
  items jsonb := '[]'::jsonb;
begin
  pos:=strpos(p_content,marker);
  if pos>0 then
    src:=left(p_content,pos-1);
    tail:=substr(p_content,pos+length(marker));
    if octet_length(tail)>20971520+64 then raise exception using message='PARARI_TRANSLATION_SIZE_LIMIT',errcode='23514'; end if;
    lines:=string_to_array(tail,chr(10));
    if left(lines[1],length(prefix)) is distinct from prefix then raise exception using message='PARARI_TRANSLATION_INVALID_ENVELOPE',errcode='23514'; end if;
    idx:=substr(lines[1],length(prefix)+1)::jsonb;
    if jsonb_typeof(idx) is distinct from 'object' or idx->>'version' is distinct from '2'
      or jsonb_typeof(idx->'editions') is distinct from 'array' then raise exception using message='PARARI_TRANSLATION_INVALID_STATE',errcode='23514'; end if;
    if jsonb_array_length(idx->'editions')>18 or array_length(lines,1)<>jsonb_array_length(idx->'editions')+1 then raise exception using message='PARARI_TRANSLATION_INVALID_STATE',errcode='23514'; end if;
    for i in 0..jsonb_array_length(idx->'editions')-1 loop
      ed:=idx->'editions'->i;
      val:=lines[i+2]::jsonb;
      if jsonb_typeof(ed) is distinct from 'object' or ed ? 'values' or jsonb_typeof(val) is distinct from 'object' or octet_length(lines[i+2])>1048576 then raise exception using message='PARARI_TRANSLATION_INVALID_STATE',errcode='23514'; end if;
      items:=items||jsonb_build_array(ed||jsonb_build_object('values',val));
    end loop;
    st:=jsonb_build_object('version',1,'sourceVersion',idx->'sourceVersion','sourceDigest',idx->'sourceDigest','editions',items);
  else
    head_end:=strpos(p_content,chr(10));
    tail:=substr(p_content,head_end+1);
    tail_end:=strpos(tail,chr(10));
    if head_end<1 or tail_end<1 or left(tail,length(prefix)) is distinct from prefix then raise exception using message='PARARI_TRANSLATION_INVALID_ENVELOPE',errcode='23514'; end if;
    if octet_length(left(tail,tail_end-1))>20971520+64 then raise exception using message='PARARI_TRANSLATION_SIZE_LIMIT',errcode='23514'; end if;
    src:=left(p_content,head_end)||substr(tail,tail_end+1);
    st:=rtrim(substr(tail,length(prefix)+1,tail_end-length(prefix)-1),chr(13))::jsonb;
  end if;
  if src !~* '^\[(PAGE|PAGEINFO)([[:blank:]:][^]]*)?\]' or src ~* '(?n)^[[:blank:]]*pageTranslation(Data|State)[[:blank:]]*:'
    or jsonb_typeof(st) is distinct from 'object' or st->>'version' is distinct from '1'
    or jsonb_typeof(st->'sourceVersion') is distinct from 'number' or coalesce(st->>'sourceVersion','') !~ '^[1-9][0-9]{0,15}$'
    or jsonb_typeof(st->'editions') is distinct from 'array' or st->>'sourceDigest' is distinct from encode(sha256(convert_to(src,'UTF8')),'hex')
    then raise exception using message='PARARI_TRANSLATION_INVALID_STATE',errcode='23514'; end if;
  if (st->>'sourceVersion')::bigint>9007199254740991 or jsonb_array_length(st->'editions')>18 then raise exception using message='PARARI_TRANSLATION_INVALID_STATE',errcode='23514'; end if;
  return jsonb_build_object('source',src,'state',st);
end;
$fn$;
revoke all on function private.decode_page_translation_ssot(text) from public,anon,authenticated;
grant execute on function private.decode_page_translation_ssot(text) to service_role;

alter policy localized_page_source_owner_only on public.parari_books
using (coalesce(content,'') !~* '(?n)^[[:blank:]]*pageTranslation(Data|State)[[:blank:]]*:' or owner=(select auth.uid()));

create or replace function private.guard_page_translation_ssot()
returns trigger language plpgsql security invoker set search_path=pg_catalog
as $fn$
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
  new_decoded:=private.decode_page_translation_ssot(new.content);
  new_state:=new_decoded->'state';
  if old_has then
    old_decoded:=private.decode_page_translation_ssot(old.content);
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
$fn$;
