-- Canonical localized PAGEs: raw SSOT is author-only; readers use authorized projections.
-- Existing unlocalized works retain their current policies.
create policy localized_page_source_owner_only
on public.parari_books as restrictive for select to anon, authenticated
using (
  coalesce(content,'') !~* '(?n)^[[:blank:]]*pageTranslationState[[:blank:]]*:'
  or owner = (select auth.uid())
);

-- Guard every content-writing route, including direct client writes and
-- older service-side editors. The canonical server save APIs remain responsible
-- for full field validation and the existing revision compare-and-swap.
create function private.guard_page_translation_ssot()
returns trigger
language plpgsql
security invoker
set search_path = pg_catalog
as $function$
declare
  old_has boolean := false;
  new_has boolean;
  old_state jsonb;
  new_state jsonb;
  old_source text;
  new_source text;
  tail text;
  head_end integer;
  tail_end integer;
  new_version bigint;
  old_version bigint;
begin
  if tg_op = 'UPDATE' then
    if new.content is not distinct from old.content then return new; end if;
    old_has := coalesce(old.content,'') ~* '(?n)^[[:blank:]]*pageTranslationState[[:blank:]]*:';
  end if;
  new_has := coalesce(new.content,'') ~* '(?n)^[[:blank:]]*pageTranslationState[[:blank:]]*:';
  if not old_has and not new_has then return new; end if;

  if current_user not in ('service_role','postgres','supabase_admin') then
    raise exception using message='PARARI_TRANSLATION_SERVER_SAVE_REQUIRED',errcode='42501';
  end if;
  -- Copy/import of localized SSOT requires an explicit verified import path.
  if tg_op = 'INSERT' or not new_has then
    raise exception using message='PARARI_TRANSLATION_STATE_PROTECTED',errcode='23514';
  end if;
  head_end := strpos(new.content,chr(10));
  tail := substr(new.content,head_end+1);
  tail_end := strpos(tail,chr(10));
  if head_end<1 or tail_end<1
     or rtrim(left(new.content,head_end-1),chr(13)) !~* '^\[(PAGE|PAGEINFO)([[:blank:]:][^]]*)?\]'
     or left(tail,length('pageTranslationState: ')) <> 'pageTranslationState: ' then
    raise exception using message='PARARI_TRANSLATION_INVALID_ENVELOPE',errcode='23514';
  end if;
  new_source := left(new.content,head_end)||substr(tail,tail_end+1);
  if new_source ~* '(?n)^[[:blank:]]*pageTranslationState[[:blank:]]*:' then
    raise exception using message='PARARI_TRANSLATION_DUPLICATE_ENVELOPE',errcode='23514';
  end if;
  if octet_length(left(tail,tail_end-1)) > 20971520+64 then
    raise exception using message='PARARI_TRANSLATION_SIZE_LIMIT',errcode='23514';
  end if;
  new_state := rtrim(substr(tail,length('pageTranslationState: ')+1,tail_end-length('pageTranslationState: ')-1),chr(13))::jsonb;
  if jsonb_typeof(new_state) is distinct from 'object'
     or new_state->>'version' is distinct from '1'
     or jsonb_typeof(new_state->'sourceVersion') is distinct from 'number'
     or coalesce(new_state->>'sourceVersion','') !~ '^[1-9][0-9]{0,15}$'
     or jsonb_typeof(new_state->'editions') is distinct from 'array'
     or new_state->>'sourceDigest' is distinct from encode(sha256(convert_to(new_source,'UTF8')),'hex') then
    raise exception using message='PARARI_TRANSLATION_INVALID_STATE',errcode='23514';
  end if;
  new_version := (new_state->>'sourceVersion')::bigint;
  if new_version>9007199254740991 or jsonb_array_length(new_state->'editions')>18 then
    raise exception using message='PARARI_TRANSLATION_INVALID_STATE',errcode='23514';
  end if;

  if old_has then
    head_end := strpos(old.content,chr(10));
    tail := substr(old.content,head_end+1);
    tail_end := strpos(tail,chr(10));
    if head_end<1 or tail_end<1 or left(tail,length('pageTranslationState: ')) <> 'pageTranslationState: ' then
      raise exception using message='PARARI_TRANSLATION_INVALID_PREVIOUS_STATE',errcode='23514';
    end if;
    old_state := rtrim(substr(tail,length('pageTranslationState: ')+1,tail_end-length('pageTranslationState: ')-1),chr(13))::jsonb;
    old_source := left(old.content,head_end)||substr(tail,tail_end+1);
    old_version := (old_state->>'sourceVersion')::bigint;
    if old_state->>'sourceDigest' is distinct from encode(sha256(convert_to(old_source,'UTF8')),'hex') then
      raise exception using message='PARARI_TRANSLATION_INVALID_PREVIOUS_STATE',errcode='23514';
    end if;
    if new_source is distinct from old_source then
      if new_version is distinct from old_version+1 or new_state->'editions' is distinct from old_state->'editions' then
        raise exception using message='PARARI_TRANSLATION_SOURCE_REVISION_REQUIRED',errcode='23514';
      end if;
    elsif new_version is distinct from old_version then
      raise exception using message='PARARI_TRANSLATION_SOURCE_REVISION_REQUIRED',errcode='23514';
    end if;
  end if;
  return new;
end;
$function$;
revoke all on function private.guard_page_translation_ssot() from public,anon,authenticated;
create trigger aa_guard_page_translation_ssot
before insert or update of content on public.parari_books
for each row execute function private.guard_page_translation_ssot();
