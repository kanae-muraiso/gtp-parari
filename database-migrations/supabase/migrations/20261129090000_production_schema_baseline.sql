


SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;


CREATE SCHEMA IF NOT EXISTS "archive";


ALTER SCHEMA "archive" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "cpp_private";


ALTER SCHEMA "cpp_private" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "cpp_security";


ALTER SCHEMA "cpp_security" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "parari_internal";


ALTER SCHEMA "parari_internal" OWNER TO "postgres";


CREATE SCHEMA IF NOT EXISTS "private";


ALTER SCHEMA "private" OWNER TO "postgres";


COMMENT ON SCHEMA "public" IS 'standard public schema';



CREATE EXTENSION IF NOT EXISTS "btree_gist" WITH SCHEMA "public";






CREATE EXTENSION IF NOT EXISTS "pg_stat_statements" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "pgcrypto" WITH SCHEMA "extensions";






CREATE EXTENSION IF NOT EXISTS "supabase_vault" WITH SCHEMA "vault";






CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA "extensions";






CREATE OR REPLACE FUNCTION "cpp_private"."alumni_can_read"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select auth.uid() is not null and
    (private.is_cpp_alumni_member(auth.uid()) or cpp_private.alumni_is_admin());
$$;


ALTER FUNCTION "cpp_private"."alumni_can_read"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."alumni_is_admin"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists(select 1 from cpp_private.mode_users where user_id = auth.uid() and mode = 'admin');
$$;


ALTER FUNCTION "cpp_private"."alumni_is_admin"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."cpp_live_gate_open"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT p_user_id IS NOT NULL AND p_user_id=auth.uid() AND EXISTS (
   SELECT 1 FROM public.cpp_live_events e
   WHERE e.status='scheduled' AND now()>=e.starts_at AND now()<e.ends_at
     AND (
       EXISTS(SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=p_user_id AND u.mode='admin')
       OR (e.is_development AND (
         EXISTS(SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=p_user_id)
         OR EXISTS(SELECT 1 FROM public.cpp_matching_context())
       ))
       OR (NOT e.is_development AND
         (('alumni'=ANY(e.audience) AND EXISTS(SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=p_user_id))
           OR (NOT EXISTS(SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=p_user_id)
             AND EXISTS(SELECT 1 FROM public.cpp_matching_context() ctx
                WHERE (ctx.organization_key='CPP-R' AND 'researcher'=ANY(e.audience))
                   OR (ctx.organization_key='CPP-C' AND 'company'=ANY(e.audience))))
         ))
     )
 );
$$;


ALTER FUNCTION "cpp_private"."cpp_live_gate_open"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."enforce_alumni_profile_visibility"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 if new.visibility='published' and exists(select 1 from public.cpp_alumni where user_id=new.user_id) and not exists(select 1 from cpp_private.mode_users where user_id=new.user_id) and not exists(select 1 from cpp_private.alumni_participation where user_id=new.user_id and choice='researcher') then
 raise exception '研究者として参加する設定を選択してから公開してください。';
 end if; return new;
end $$;


ALTER FUNCTION "cpp_private"."enforce_alumni_profile_visibility"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."initialize_alumni_participation"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 if exists(select 1 from cpp_private.mode_users where user_id=new.user_id) then return new; end if;
 insert into cpp_private.alumni_participation(user_id,choice)
 values(new.user_id,case when exists(select 1 from public.cpp_profiles where user_id=new.user_id)
  or exists(select 1 from public.membership_members mm join public.memberships m on m.id=mm.membership_id
   join public.membership_organizations o on o.id=mm.organization_id
   where mm.user_id=new.user_id and m.name='CPP' and m.membership_mode='matching' and o.organization_key='CPP-R')
  then 'researcher' else 'alumni' end) on conflict do nothing;
 return new;
end $$;


ALTER FUNCTION "cpp_private"."initialize_alumni_participation"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."is_operator_account"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$ SELECT EXISTS(SELECT 1 FROM cpp_private.mode_users WHERE user_id=p_user_id); $$;


ALTER FUNCTION "cpp_private"."is_operator_account"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."live_event_can_enter"("p_event" "uuid", "p_user" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT p_user IS NOT NULL AND p_user=auth.uid() AND EXISTS(
   SELECT 1 FROM public.cpp_live_events e
   WHERE e.id=p_event AND e.status='scheduled'
     AND now()>=e.starts_at AND now()<e.ends_at
     AND (
       EXISTS(SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=p_user AND u.mode='admin')
       OR (e.is_development AND (
         EXISTS(SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=p_user)
         OR EXISTS(SELECT 1 FROM public.cpp_matching_context())
       ))
       OR (NOT e.is_development AND (
         ('alumni'=ANY(e.audience) AND EXISTS(SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=p_user))
         OR (NOT EXISTS(SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=p_user)
           AND EXISTS(SELECT 1 FROM public.cpp_matching_context() ctx
             WHERE (ctx.organization_key='CPP-R' AND 'researcher'=ANY(e.audience))
                OR (ctx.organization_key='CPP-C' AND 'company'=ANY(e.audience))))
       ))
     )
 );
$$;


ALTER FUNCTION "cpp_private"."live_event_can_enter"("p_event" "uuid", "p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."message_eligible"("p_user" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
 select exists(select 1 from public.cpp_alumni where user_id=p_user);
$$;


ALTER FUNCTION "cpp_private"."message_eligible"("p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."message_pair_lock"("p_other" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
 perform pg_advisory_xact_lock(hashtextextended(least(auth.uid(),p_other)::text||':'||greatest(auth.uid(),p_other)::text,0));
end $$;


ALTER FUNCTION "cpp_private"."message_pair_lock"("p_other" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."protect_mode_owner"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
 if old.protected and (TG_OP='DELETE' or new.user_id<>old.user_id or not new.protected) then
 raise exception 'この管理者は削除・保護解除できません'; end if;
 if TG_OP='DELETE' then return old; end if; return new;
end $$;


ALTER FUNCTION "cpp_private"."protect_mode_owner"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."require_admin_mode"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 if auth.uid() is null or not exists(select 1 from cpp_private.mode_users where user_id=auth.uid() and mode='admin') then raise exception '管理者モード限定です' using errcode='42501'; end if;
end $$;


ALTER FUNCTION "cpp_private"."require_admin_mode"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."require_message_user"() RETURNS "uuid"
    LANGUAGE "plpgsql" STABLE
    SET "search_path" TO ''
    AS $$
begin
 if auth.uid() is null then raise exception 'ログインしてください' using errcode='42501'; end if;
 return auth.uid();
end $$;


ALTER FUNCTION "cpp_private"."require_message_user"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."researcher_missing_fields"("p_user" "uuid") RETURNS "text"[]
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 select array_remove(array[
  case when nullif(btrim(p.public_name),'') is null then '氏名' end,
  case when nullif(btrim(c.email),'') is null then 'メールアドレス' end,
  case when nullif(btrim(c.phone),'') is null then '電話番号' end,
  case when nullif(btrim(c.address),'') is null then '住所' end,
  case when p.degree_status is null then '学位の取得状況' end,
  case when p.degree_level is null then '最終学位' end,
  case when nullif(btrim(p.degree_institution),'') is null then '学位の取得場所' end,
  case when p.degree_date is null then '学位の取得・取得予定日' end
 ],null)
 from (values(p_user)) u(id)
 left join public.cpp_profiles p on p.user_id=u.id
 left join public.cpp_private_contacts c on c.user_id=u.id;
$$;


ALTER FUNCTION "cpp_private"."researcher_missing_fields"("p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."researcher_news_can_read"() RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select auth.uid() is not null and case
    when exists(select 1 from cpp_private.mode_users where user_id=auth.uid()) then
      exists(select 1 from cpp_private.mode_users where user_id=auth.uid() and mode in ('admin','researcher'))
    else exists(select 1 from public.cpp_profiles where user_id=auth.uid()) and (
      not exists(select 1 from public.cpp_alumni where user_id=auth.uid()) or
      exists(select 1 from cpp_private.alumni_participation where user_id=auth.uid() and choice='researcher')
    )
  end;
$$;


ALTER FUNCTION "cpp_private"."researcher_news_can_read"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."researcher_registration_changed"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 perform cpp_private.sync_researcher_membership(case when tg_op='DELETE' then old.user_id else new.user_id end);
 return null;
end $$;


ALTER FUNCTION "cpp_private"."researcher_registration_changed"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_private"."sync_researcher_membership"("p_user" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare mid uuid; own_org uuid; other_org uuid; member public.membership_members%rowtype; next_status text; paused uuid;
begin
 if not exists(select 1 from auth.users where id=p_user)
 or exists(select 1 from cpp_private.mode_users where user_id=p_user) then return; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,0));
 select id into mid from public.memberships where name='CPP' and membership_mode='matching' order by created_at desc limit 1;
 if mid is null then return; end if;
 select id into own_org from public.membership_organizations where membership_id=mid and organization_key='CPP-R';
 select id into other_org from public.membership_organizations where membership_id=mid and organization_key='CPP-C';
 if own_org is null or other_org is null then return; end if;
 select * into member from public.membership_members where user_id=p_user and membership_id=mid for update;
 select paused_membership_id into paused from cpp_private.alumni_participation where user_id=p_user;
 -- Never change company participation or an administrative suspension/termination.
 if member.user_id is not null and (member.organization_id is distinct from own_org
   or member.status='suspended' or (member.status='ended' and paused is distinct from mid)) then return; end if;
 if member.user_id is null and not exists(select 1 from public.cpp_profiles where user_id=p_user) then return; end if;
 next_status:=case when cardinality(cpp_private.researcher_missing_fields(p_user))=0
  and (not exists(select 1 from public.cpp_alumni where user_id=p_user)
    or exists(select 1 from cpp_private.alumni_participation where user_id=p_user and choice='researcher'))
  then 'active' else 'pending' end;
 insert into public.membership_members(membership_id,user_id,organization_id,view_organization_id,status)
 values(mid,p_user,own_org,other_org,next_status)
 on conflict(membership_id,user_id) do update set status=excluded.status,updated_at=now()
 where membership_members.status is distinct from excluded.status;
 if next_status<>'active' then
  update public.live_member_preferences set is_live=false,live_until=null where user_id=p_user and is_live;
 end if;
end $$;


ALTER FUNCTION "cpp_private"."sync_researcher_membership"("p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "cpp_security"."can_read_researcher"("p_user" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 select auth.uid() is not null and (
 auth.uid()=p_user
 or exists(select 1 from cpp_private.mode_users u where u.user_id=auth.uid() and
 (u.mode='admin' or (u.mode='company' and exists(select 1 from public.cpp_profiles p where p.user_id=p_user and p.visibility='published'))))
 or (public.cpp_is_staff(auth.uid()) and not exists(select 1 from cpp_private.mode_users u where u.user_id=auth.uid()))
 or (
 exists(select 1 from public.cpp_profiles p where p.user_id=p_user and p.visibility='published')
 and exists(
 select 1 from public.cpp_company_members cm join cpp_private.company_researcher_access access on access.company_id=cm.company_id
 where cm.user_id=auth.uid() and cm.role in ('owner','editor')
 and (cm.access_expires_at is null or cm.access_expires_at>now())
 and access.revoked_at is null and access.valid_until>now()
 )
 and exists(
 select 1 from public.cpp_matching_context() v join public.membership_members target on target.membership_id=v.membership_id and target.user_id=p_user and target.organization_id=v.view_organization_id and target.status='active'
 where v.organization_key='CPP-C' and v.view_organization_key='CPP-R'
 )
 )
 );
$$;


ALTER FUNCTION "cpp_security"."can_read_researcher"("p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "parari_internal"."require_free_before_studio_pause"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if new.studio_paused = true
    and exists (
      select 1 from public.user_billing billing
      where billing.user_id = new.user_id
        and billing.billing_status in ('active', 'trialing', 'past_due', 'unpaid')
        and (
          billing.plan <> 'free'
          or billing.stripe_subscription_id is not null
        )
    )
  then
    raise exception 'PAID_STUDIO_PAUSE_NOT_ALLOWED'
      using errcode = 'P0001',
            hint = '有料プランの契約が終了してFreeへ戻ってからSTUDIOを休止してください。';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "parari_internal"."require_free_before_studio_pause"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."add_work_to_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN

  IF NOT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.id = p_membership_id
      AND m.owner_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'You do not own this membership';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.parari_books b
    WHERE b.id = p_book_id
      AND b.owner = auth.uid()
  ) THEN
    RAISE EXCEPTION 'You do not own this work';
  END IF;

  IF p_organization_id IS NOT NULL
     AND NOT EXISTS (
       SELECT 1
       FROM public.membership_organizations o
       WHERE o.id = p_organization_id
         AND o.membership_id = p_membership_id
     )
  THEN
    RAISE EXCEPTION 'Invalid organization for this membership';
  END IF;

  INSERT INTO public.membership_works (
    membership_id,
    book_id,
    organization_id
  )
  VALUES (
    p_membership_id,
    p_book_id,
    p_organization_id
  )
  ON CONFLICT (membership_id, book_id)
  DO UPDATE SET
    organization_id = EXCLUDED.organization_id;

  UPDATE public.parari_books
  SET
    visibility = 'membership',
    is_public = false
  WHERE id = p_book_id;

END;
$$;


ALTER FUNCTION "private"."add_work_to_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."can_access_membership_work"("p_book_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE
  v_user_id uuid;
BEGIN

  v_user_id := auth.uid();

  -- 未ログイン
  IF v_user_id IS NULL THEN
    RETURN false;
  END IF;


  -- ----------------------------------------------------------
  -- 作品所有者本人
  -- ----------------------------------------------------------

  IF EXISTS (
    SELECT 1
    FROM public.parari_books b
    WHERE b.id = p_book_id
      AND b.owner = v_user_id
  ) THEN
    RETURN true;
  END IF;


  -- ----------------------------------------------------------
  -- この作品が登録されているMembershipの
  -- active Memberか
  --
  -- 同じ作品が複数Membershipに登録されている場合は、
  -- どれか1つのactive Memberなら閲覧可能
  -- ----------------------------------------------------------

  IF EXISTS (
    SELECT 1
    FROM public.membership_works mw

    JOIN public.membership_members mm
      ON mm.membership_id = mw.membership_id

    WHERE mw.book_id = p_book_id
      AND mm.user_id = v_user_id
      AND mm.status = 'active'
  ) THEN
    RETURN true;
  END IF;


  RETURN false;

END;
$$;


ALTER FUNCTION "private"."can_access_membership_work"("p_book_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."enforce_profile_collection_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  is_monitor boolean := false;
  has_active_paid_plan boolean := false;
  selected_work_count bigint := 0;
begin
  if coalesce(new.is_deleted, false)
    or new.show_in_profile_works is not true
  then
    return new;
  end if;

  select coalesce(profile.is_monitor, false)
  into is_monitor
  from public.profiles as profile
  where profile.user_id = new.owner;

  if coalesce(is_monitor, false) then
    return new;
  end if;

  select exists (
    select 1
    from public.user_billing as billing
    where billing.user_id = new.owner
      and billing.plan in ('plus', 'organizer', 'host', 'pro')
      and billing.billing_status in ('active', 'trialing')
  )
  into has_active_paid_plan;

  if has_active_paid_plan then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.owner::text, 1)
  );

  select count(*)
  into selected_work_count
  from public.parari_books as book
  where book.owner = new.owner
    and coalesce(book.is_deleted, false) = false
    and book.show_in_profile_works is true
    and (
      tg_op = 'INSERT'
      or book.id <> new.id
    );

  if selected_work_count >= 3 then
    raise exception using
      errcode = 'P0001',
      message = 'FREE_PROFILE_COLLECTION_LIMIT_REACHED',
      detail = 'Free plan users can select up to 3 representative works.';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "private"."enforce_profile_collection_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."enforce_profile_link_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  is_monitor boolean := false;
  has_active_paid_plan boolean := false;
  enabled_link_count bigint := 0;
begin
  if new.is_enabled is not true then
    return new;
  end if;

  select coalesce(profile.is_monitor, false)
  into is_monitor
  from public.profiles as profile
  where profile.user_id = new.user_id;

  if coalesce(is_monitor, false) then
    return new;
  end if;

  select exists (
    select 1
    from public.user_billing as billing
    where billing.user_id = new.user_id
      and billing.plan in ('plus', 'organizer', 'host', 'pro')
      and billing.billing_status in ('active', 'trialing')
  )
  into has_active_paid_plan;

  if has_active_paid_plan then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.user_id::text, 0)
  );

  select count(*)
  into enabled_link_count
  from public.profile_links as link
  where link.user_id = new.user_id
    and link.is_enabled is true
    and (
      tg_op = 'INSERT'
      or link.id <> new.id
    );

  if enabled_link_count >= 3 then
    raise exception using
      errcode = 'P0001',
      message = 'FREE_PROFILE_LINK_LIMIT_REACHED',
      detail = 'Free plan users can enable up to 3 profile links.';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "private"."enforce_profile_link_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."enforce_web_work_limit"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare
  is_monitor boolean := false;
  effective_plan text := 'free';
  web_work_limit integer := 1;
  current_web_work_count bigint := 0;
  old_was_active_web boolean := false;
begin
  if coalesce(new.is_deleted, false)
    or coalesce(new.content, '') !~*
      '^[[:space:]]*\[(WEB|WEBINFO)([^[:alnum:]_]|$)'
  then
    return new;
  end if;

  if tg_op = 'UPDATE' then
    old_was_active_web :=
      coalesce(old.is_deleted, false) = false
      and coalesce(old.content, '') ~*
        '^[[:space:]]*\[(WEB|WEBINFO)([^[:alnum:]_]|$)';

    if old_was_active_web
      and new.owner = old.owner
    then
      return new;
    end if;
  end if;

  select coalesce(profile.is_monitor, false)
  into is_monitor
  from public.profiles as profile
  where profile.user_id = new.owner;

  if coalesce(is_monitor, false) then
    return new;
  end if;

  select case
    when billing.plan in ('plus', 'organizer', 'host', 'pro')
      and billing.billing_status in ('active', 'trialing')
    then billing.plan
    else 'free'
  end
  into effective_plan
  from public.user_billing as billing
  where billing.user_id = new.owner;

  effective_plan := coalesce(effective_plan, 'free');

  case effective_plan
    when 'pro' then
      web_work_limit := null;
    when 'plus', 'organizer', 'host' then
      web_work_limit := 3;
    else
      web_work_limit := 1;
  end case;

  if web_work_limit is null then
    return new;
  end if;

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended(new.owner::text, 2)
  );

  select count(*)
  into current_web_work_count
  from public.parari_books as book
  where book.owner = new.owner
    and coalesce(book.is_deleted, false) = false
    and coalesce(book.content, '') ~*
      '^[[:space:]]*\[(WEB|WEBINFO)([^[:alnum:]_]|$)'
    and (
      tg_op = 'INSERT'
      or book.id <> new.id
    );

  if current_web_work_count >= web_work_limit then
    raise exception using
      errcode = 'P0001',
      message = 'PARARI_WEB_WORK_LIMIT_REACHED',
      detail = format(
        '%s plan allows %s WEB works. Current: %s.',
        effective_plan,
        web_work_limit,
        current_web_work_count
      );
  end if;

  return new;
end;
$_$;


ALTER FUNCTION "private"."enforce_web_work_limit"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."is_cpp_alumni_member"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select
    p_user_id is not null
    and exists (
      select 1
      from public.cpp_alumni
      where user_id = p_user_id
    );
$$;


ALTER FUNCTION "private"."is_cpp_alumni_member"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "private"."parari_can_upload_image"("p_name" "text", "p_metadata" "jsonb") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_user_id uuid := (select auth.uid());
  v_is_monitor boolean := false;
  v_plan text := 'free';
  v_billing_status text := 'none';
  v_new_size bigint := 0;
  v_used_size bigint := 0;
  v_limit bigint := 104857600; -- FREE: 100 MiB
begin
  if v_user_id is null then
    return false;
  end if;

  if p_name is null or p_name not like v_user_id::text || '/%' then
    return false;
  end if;

  -- Storage's upload preflight supplies contentLength, not the persisted size.
  -- Only server-provided object metadata is used; never trust user_metadata.
  v_new_size := coalesce(
    (p_metadata ->> 'size')::bigint,
    (p_metadata ->> 'contentLength')::bigint,
    0
  );

  -- Missing, invalid, or empty size metadata must never bypass the quota.
  if v_new_size <= 0 then
    return false;
  end if;

  select coalesce(p.is_monitor, false)
  into v_is_monitor
  from public.profiles p
  where p.user_id = v_user_id;

  -- Monitors need unrestricted storage while testing every plan feature.
  if v_is_monitor then
    return true;
  end if;

  select
    coalesce(ub.plan, 'free'),
    coalesce(ub.billing_status, 'none')
  into
    v_plan,
    v_billing_status
  from public.user_billing ub
  where ub.user_id = v_user_id;

  -- Inactive paid subscriptions fall back to the FREE quota.
  if v_billing_status in ('active', 'trialing') then
    v_limit := case v_plan
      when 'plus' then 1073741824       -- 1 GiB
      when 'organizer' then 5368709120  -- 5 GiB
      when 'host' then 21474836480      -- 20 GiB
      when 'pro' then 53687091200       -- 50 GiB
      else v_limit
    end;
  end if;

  -- Serialize this quota calculation for the same user. Storage preflight
  -- and final object persistence occur in separate transactions.
  perform pg_advisory_xact_lock(
    hashtextextended(v_user_id::text, 0)
  );

  select coalesce(
    sum(
      coalesce(
        nullif(o.metadata ->> 'size', '')::bigint,
        0
      )
    ),
    0
  )
  into v_used_size
  from storage.objects o
  where o.bucket_id = 'parari-images'
    and o.name like v_user_id::text || '/%'
    -- On overwrite, replace the existing object's size instead of adding twice.
    and o.name <> p_name;

  return v_used_size + v_new_size <= v_limit;
exception
  when invalid_text_representation or numeric_value_out_of_range then
    return false;
end;
$$;


ALTER FUNCTION "private"."parari_can_upload_image"("p_name" "text", "p_metadata" "jsonb") OWNER TO "postgres";


COMMENT ON FUNCTION "private"."parari_can_upload_image"("p_name" "text", "p_metadata" "jsonb") IS 'RLS helper: image quota is FREE 100 MiB, PLUS 1 GiB, ORGANIZER 5 GiB, HOST 20 GiB, and PRO 50 GiB; monitors are exempt.';



CREATE OR REPLACE FUNCTION "private"."remove_work_from_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN

  IF NOT EXISTS (
    SELECT 1
    FROM public.memberships m
    WHERE m.id = p_membership_id
      AND m.owner_user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'You do not own this membership';
  END IF;

  IF NOT EXISTS (
    SELECT 1
    FROM public.parari_books b
    WHERE b.id = p_book_id
      AND b.owner = auth.uid()
  ) THEN
    RAISE EXCEPTION 'You do not own this work';
  END IF;

  DELETE FROM public.membership_works
  WHERE membership_id = p_membership_id
    AND book_id = p_book_id;

  IF NOT EXISTS (
    SELECT 1
    FROM public.membership_works mw
    WHERE mw.book_id = p_book_id
  ) THEN
    UPDATE public.parari_books
    SET
      visibility = 'private',
      is_public = false
    WHERE id = p_book_id;
  END IF;

END;
$$;


ALTER FUNCTION "private"."remove_work_from_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."add_class_a_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_class uuid;
  v_member uuid;
begin
  select c.id into strict v_class
  from public.school_classes c
  join public.class_schools s on s.id = c.school_id
  where s.id = p_school and s.owner_user_id = p_owner and s.tier = 'a' order by c.starts_on,c.id limit 1;

  if p_user is null then
    insert into public.school_enrollments (id, school_id, name) values (p_member, p_school, p_name)
    on conflict (id) do nothing
    returning id into v_member;
  else
    insert into public.school_enrollments (id, school_id, name, user_id) values (p_member, p_school, p_name, p_user)
    on conflict (school_id, user_id) do update set status = 'active'
    returning id into v_member;
  end if;

  if v_member is not null then
    insert into public.school_class_assignments (school_id, enrollment_id, class_id)
    values (p_school, v_member, v_class) on conflict do nothing;
  end if;
end;
$$;


ALTER FUNCTION "public"."add_class_a_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."add_school_slot_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid", "p_class" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  existing uuid;
  target uuid;
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner for update;
  if not found then raise no_data_found; end if;
  select product_id into target from public.school_classes where school_id=p_school and id=p_class;
  if not found then raise no_data_found; end if;
  select id into existing from public.school_enrollments where school_id=p_school and (id=p_member or (p_user is not null and user_id=p_user));
  if existing is not null then
    if exists(select 1 from public.school_class_assignments a join public.school_classes c on c.id=a.class_id
      where a.enrollment_id=existing and c.product_id is distinct from target) then raise invalid_parameter_value; end if;
    update public.school_enrollments set status='active' where id=existing;
    insert into public.school_class_assignments(school_id,enrollment_id,class_id)
      values(p_school,existing,p_class) on conflict do nothing;
    update public.school_enrollments set class_participation='multiple' where id=existing and class_participation='fixed'
      and (select count(*) from public.school_class_assignments where enrollment_id=existing)>1;
    return;
  end if;
  insert into public.school_enrollments(id,school_id,name,user_id,contract_fee_yen)
    select p_member,p_school,p_name,p_user,coalesce(c.fee_override_yen,(public.class_product_for_slot(p_school,p_class)->>'monthlyFee')::integer,0)
    from public.school_classes c where c.id=p_class and c.school_id=p_school;
  insert into public.school_class_assignments(school_id,enrollment_id,class_id) values(p_school,p_member,p_class);
end;
$$;


ALTER FUNCTION "public"."add_school_slot_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid", "p_class" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."add_work_to_membership"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid" DEFAULT NULL::"uuid") RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  SELECT private.add_work_to_membership_internal(
    p_membership_id,
    p_book_id,
    p_organization_id
  );
$$;


ALTER FUNCTION "public"."add_work_to_membership"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."apply_commerce_square_refund"("p_purchase_id" "uuid", "p_refund_id" "text", "p_amount" numeric, "p_currency" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
 purchase public.commerce_purchases%rowtype;
 total_refunded numeric;
 existing_refund public.commerce_refunds%rowtype;
begin
 select * into strict purchase from public.commerce_purchases where id=p_purchase_id for update;
 if p_amount<=0 or upper(p_currency)<>upper(purchase.currency) then raise exception 'Refund amount/currency mismatch'; end if;
 select * into existing_refund from public.commerce_refunds where provider_refund_id=p_refund_id;
 if found and (existing_refund.purchase_id<>p_purchase_id or existing_refund.amount<>p_amount or upper(existing_refund.currency)<>upper(p_currency)) then raise exception 'Refund identity mismatch'; end if;
 insert into public.commerce_refunds(purchase_id,owner_user_id,buyer_user_id,provider_refund_id,amount,currency,status,completed_at)
 values(purchase.id,purchase.owner_user_id,purchase.buyer_user_id,p_refund_id,p_amount,upper(p_currency),'completed',now())
 on conflict(provider_refund_id) do nothing;
 select coalesce(sum(amount),0) into total_refunded from public.commerce_refunds where purchase_id=p_purchase_id and status='completed';
 update public.commerce_purchases set refunded_amount=total_refunded,
 status=case when total_refunded>=amount then 'refunded' else status end,
 refunded_at=case when total_refunded>=amount then coalesce(refunded_at,now()) else refunded_at end,
 updated_at=now() where id=p_purchase_id;
 if total_refunded>=purchase.amount then
  update public.commerce_entitlements set status='revoked',updated_at=now() where source_purchase_id=p_purchase_id and user_id=purchase.buyer_user_id;
 end if;
end $$;


ALTER FUNCTION "public"."apply_commerce_square_refund"("p_purchase_id" "uuid", "p_refund_id" "text", "p_amount" numeric, "p_currency" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."apply_school_admission"("p_application" "uuid", "p_user" "uuid", "p_name" "text") RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  with destination as (
    select a.school_id, a.class_id from public.school_admission_applications a
    join public.class_schools s on s.id=a.school_id and s.archived_at is null where a.application_id = p_application
  ), enrolled as (
    insert into public.school_enrollments (school_id, user_id, name)
    select d.school_id, p_user,
      left(coalesce(nullif(btrim(p_name), ''), nullif(btrim(p.display_name), ''), nullif(p.username, ''), '受講者'), 120)
    from destination d
    left join public.profiles p on p.user_id = p_user
    where p_user is not null
    on conflict (school_id, user_id) do nothing
    returning school_id, id
  )
  insert into public.school_class_assignments (school_id, enrollment_id, class_id)
  select e.school_id, e.id, d.class_id from enrolled e join destination d using (school_id)
  on conflict do nothing;
$$;


ALTER FUNCTION "public"."apply_school_admission"("p_application" "uuid", "p_user" "uuid", "p_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."available_class_recruitment_slots"("p_school" "uuid") RETURNS TABLE("id" "uuid", "starts_at" timestamp with time zone, "channel" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  with options as (
    select s.id,s.starts_at,s.channel,s.duration_minutes,s.capacity
    from public.school_recruitment_slots s where s.school_id=p_school and not s.closed and not s.generated
      and extract(epoch from s.starts_at) % 1800 = 0
    union all
    select g.id,g.starts_at,g.channel,r.office_duration,1
    from public.generated_class_briefings(p_school) g join public.school_recruitment r on r.school_id=p_school
    where not exists(select 1 from public.school_recruitment_slots s where s.id=g.id and s.closed)
  )
  select o.id,o.starts_at,o.channel from options o
  join public.school_recruitment r on r.school_id=p_school
  where public.class_briefing_available(p_school,o.starts_at,o.duration_minutes,r.booking_weeks,o.id)
    and (select count(*) from public.school_admission_cases c where c.intake_slot_id=o.id and c.decision<>'withdrawn') < o.capacity
  order by o.starts_at,o.channel,o.id;
$$;


ALTER FUNCTION "public"."available_class_recruitment_slots"("p_school" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."book_school_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text" DEFAULT NULL::"text") RETURNS TABLE("case_id" "uuid", "starts_at" timestamp with time zone, "school_name" "text", "kind" "text")
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  r public.school_recruitment%rowtype;
  slot public.school_recruitment_slots%rowtype;
  school public.class_schools%rowtype;
  candidate uuid;
  generated_slot record;
begin
  select * into strict r from public.school_recruitment where public_id=p_public and enabled and route='briefing' for no key update;
  select * into strict school from public.class_schools where id=r.school_id;
  if not exists(select 1 from public.profiles where user_id=school.owner_user_id and is_monitor) then raise no_data_found; end if;
  if r.information is distinct from p_agreement then raise invalid_parameter_value; end if;
  select * into slot from public.school_recruitment_slots
    where id=p_slot and school_id=r.school_id for update;
  if not found then
    select * into generated_slot from public.generated_class_briefings(r.school_id) g where g.id=p_slot;
    if not found then raise exception 'slot unavailable' using errcode='P0001'; end if;
    insert into public.school_recruitment_slots(id,school_id,starts_at,capacity,duration_minutes,location,channel,generated)
    values(p_slot,r.school_id,generated_slot.starts_at,1,r.office_duration,
      case when generated_slot.channel='onsite' then r.office_location end,generated_slot.channel,true)
    returning * into slot;
  end if;
  select id into candidate from public.school_admission_cases
    where intake_slot_id=p_slot and applicant_email=p_email and name=p_name and decision<>'withdrawn';
  if candidate is null then
    if slot.closed or extract(epoch from slot.starts_at) % 1800 <> 0
      or not public.class_briefing_available(r.school_id,slot.starts_at,
        case when slot.generated then r.office_duration else slot.duration_minutes end,r.booking_weeks,slot.id)
      or (slot.generated and not exists (select 1 from public.generated_class_briefings(r.school_id) g where g.id=p_slot)) then
      raise exception 'slot unavailable' using errcode='P0001';
    end if;
    if (select count(*) from public.school_admission_cases where intake_slot_id=p_slot and decision<>'withdrawn') >= slot.capacity then
      raise exception 'slot full' using errcode='P0001';
    end if;
    if slot.generated then
      update public.school_recruitment_slots set duration_minutes=r.office_duration,
        location=case when slot.channel='onsite' then r.office_location end where id=slot.id;
    end if;
    if slot.channel='phone' and (p_phone is null or length(p_phone) not between 7 and 30) then
      raise invalid_parameter_value;
    end if;
    candidate := gen_random_uuid();
    insert into public.school_admission_cases
      (id,school_id,name,contact,source,briefing,briefing_at,test,decision,payment,intake_slot_id,applicant_email,applicant_name,intake_agreement,applicant_phone)
    values(candidate,r.school_id,p_name,p_email,'public','booked',slot.starts_at,
      case when exists(select 1 from public.school_admission_settings where school_id=r.school_id and test) then 'pending' else 'skip' end,
      'pending','free',p_slot,p_email,p_applicant,p_agreement,case when slot.channel='phone' then p_phone end);
  end if;
  return query select candidate, slot.starts_at, school.name, r.kind;
end;
$$;


ALTER FUNCTION "public"."book_school_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."book_school_offer_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text", "p_offer" "uuid") RETURNS TABLE("case_id" "uuid", "starts_at" timestamp with time zone, "school_name" "text", "kind" "text")
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  r public.school_recruitment%rowtype;
  slot public.school_recruitment_slots%rowtype;
  school public.class_schools%rowtype;
  candidate uuid;
  generated_slot record;
begin
  select * into strict r from public.school_recruitment where public_id=p_public and enabled for no key update;
  if not exists(select 1 from public.school_recruitment_offers o where o.id=p_offer and o.school_id=r.school_id
    and o.enabled and coalesce(o.route_override,r.route)='briefing') then raise no_data_found; end if;
  select * into strict school from public.class_schools where id=r.school_id;
  if not exists(select 1 from public.profiles where user_id=school.owner_user_id and is_monitor) then raise no_data_found; end if;
  if r.information is distinct from p_agreement then raise invalid_parameter_value; end if;
  select * into slot from public.school_recruitment_slots
    where id=p_slot and school_id=r.school_id for update;
  if not found then
    select * into generated_slot from public.generated_class_briefings(r.school_id) g where g.id=p_slot;
    if not found then raise exception 'slot unavailable' using errcode='P0001'; end if;
    insert into public.school_recruitment_slots(id,school_id,starts_at,capacity,duration_minutes,location,channel,generated)
    values(p_slot,r.school_id,generated_slot.starts_at,1,r.office_duration,
      case when generated_slot.channel='onsite' then r.office_location end,generated_slot.channel,true)
    returning * into slot;
  end if;
  select id into candidate from public.school_admission_cases
    where intake_slot_id=p_slot and applicant_email=p_email and name=p_name and decision<>'withdrawn';
  if candidate is null then
    if slot.closed or extract(epoch from slot.starts_at) % 1800 <> 0
      or not public.class_briefing_available(r.school_id,slot.starts_at,
        case when slot.generated then r.office_duration else slot.duration_minutes end,r.booking_weeks,slot.id)
      or (slot.generated and not exists (select 1 from public.generated_class_briefings(r.school_id) g where g.id=p_slot)) then
      raise exception 'slot unavailable' using errcode='P0001';
    end if;
    if (select count(*) from public.school_admission_cases where intake_slot_id=p_slot and decision<>'withdrawn') >= slot.capacity then
      raise exception 'slot full' using errcode='P0001';
    end if;
    if slot.generated then
      update public.school_recruitment_slots set duration_minutes=r.office_duration,
        location=case when slot.channel='onsite' then r.office_location end where id=slot.id;
    end if;
    if slot.channel='phone' and (p_phone is null or length(p_phone) not between 7 and 30) then
      raise invalid_parameter_value;
    end if;
    candidate := gen_random_uuid();
    insert into public.school_admission_cases
      (id,school_id,name,contact,source,briefing,briefing_at,test,decision,payment,intake_slot_id,applicant_email,applicant_name,intake_agreement,applicant_phone)
    values(candidate,r.school_id,p_name,p_email,'public','booked',slot.starts_at,
      case when exists(select 1 from public.school_admission_settings where school_id=r.school_id and test) then 'pending' else 'skip' end,
      'pending','free',p_slot,p_email,p_applicant,p_agreement,case when slot.channel='phone' then p_phone end);
  end if;
  return query select candidate, slot.starts_at, school.name, r.kind;
end;
$$;


ALTER FUNCTION "public"."book_school_offer_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text", "p_offer" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."bump_parari_book_revision"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  -- 公開設定やシステム管理情報だけの変更は、
  -- 作品本文のrevisionとして扱わない。
  if (
    to_jsonb(new)
      - array[
          'visibility',
          'is_public',
          'published_at',
          'revision',
          'updated_at',
          'updated_by'
        ]
  ) is not distinct from (
    to_jsonb(old)
      - array[
          'visibility',
          'is_public',
          'published_at',
          'revision',
          'updated_at',
          'updated_by'
        ]
  ) then
    return new;
  end if;

  new.revision := old.revision + 1;

  -- 通常のログインユーザーからの更新なら記録。
  -- service role等で auth.uid() がNULLの場合は、
  -- 明示された updated_by を維持する。
  if auth.uid() is not null then
    new.updated_by := auth.uid();
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."bump_parari_book_revision"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cancel_application_check_in_start_atomic"("p_application_id" "uuid", "p_occurrence_id" "uuid" DEFAULT NULL::"uuid") RETURNS "text"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_origin text;
  v_calendar_item_id uuid;
  v_started_at timestamptz;
begin
  select a.origin, a.calendar_item_id, a.check_in_started_at
  into v_origin, v_calendar_item_id, v_started_at
  from public.applications a
  where a.id = p_application_id
  for update;

  if not found then
    raise exception 'application_not_found'
      using errcode = 'P0002';
  end if;

  if v_origin = 'calendar' then
    if p_occurrence_id is null then
      raise exception 'calendar_occurrence_required'
        using errcode = '22023';
    end if;

    select o.check_in_started_at
    into v_started_at
    from public.calendar_occurrences o
    where o.id = p_occurrence_id
      and o.calendar_item_id = v_calendar_item_id
    for update;

    if not found then
      raise exception 'calendar_occurrence_not_found'
        using errcode = 'P0002';
    end if;

    if v_started_at is null then
      return 'not_started';
    end if;

    if exists (
      select 1
      from public.application_entries e
      where e.application_id = p_application_id
        and e.calendar_occurrence_id = p_occurrence_id
        and e.checked_in_at is not null
    ) then
      return 'has_checkins';
    end if;

    update public.calendar_occurrences o
    set check_in_started_at = null
    where o.id = p_occurrence_id
      and o.calendar_item_id = v_calendar_item_id;

    return 'cancelled';
  end if;

  if p_occurrence_id is not null then
    raise exception 'calendar_occurrence_not_allowed'
      using errcode = '22023';
  end if;

  if v_started_at is null then
    return 'not_started';
  end if;

  if exists (
    select 1
    from public.application_entries e
    where e.application_id = p_application_id
      and e.calendar_occurrence_id is null
      and e.checked_in_at is not null
  ) then
    return 'has_checkins';
  end if;

  update public.applications a
  set check_in_started_at = null
  where a.id = p_application_id;

  return 'cancelled';
end;
$$;


ALTER FUNCTION "public"."cancel_application_check_in_start_atomic"("p_application_id" "uuid", "p_occurrence_id" "uuid") OWNER TO "postgres";

SET default_tablespace = '';

SET default_table_access_method = "heap";


CREATE TABLE IF NOT EXISTS "public"."application_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "application_id" "uuid" NOT NULL,
    "application_version" integer NOT NULL,
    "user_id" "uuid",
    "form_submission_id" "uuid",
    "status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "application_snapshot" "jsonb" NOT NULL,
    "agreed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "payment_status" "text" DEFAULT 'not_required'::"text" NOT NULL,
    "payment_reported_at" timestamp with time zone,
    "payment_confirmed_at" timestamp with time zone,
    "qualification_status" "text" DEFAULT 'not_required'::"text" NOT NULL,
    "calendar_occurrence_id" "uuid",
    "calendar_recurring_booking_id" "uuid",
    "answers" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "applicant_name" "text",
    "applicant_email" "text",
    "pass_code" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(8), 'hex'::"text") NOT NULL,
    "checked_in_at" timestamp with time zone,
    "checked_in_by" "uuid",
    "pricing_source" "text" NOT NULL,
    "pricing_amount" numeric NOT NULL,
    "pricing_currency" "text" NOT NULL,
    "cancellation_token" "text" DEFAULT "encode"("extensions"."gen_random_bytes"(16), 'hex'::"text") NOT NULL,
    "cancelled_at" timestamp with time zone,
    "payment_hold_expires_at" timestamp with time zone,
    "expired_at" timestamp with time zone,
    "applicant_email_verified_at" timestamp with time zone,
    "class_event_attendance" "text",
    CONSTRAINT "application_entries_applicant_email_length_check" CHECK ((("applicant_email" IS NULL) OR (("char_length"("btrim"("applicant_email")) >= 3) AND ("char_length"("btrim"("applicant_email")) <= 320)))),
    CONSTRAINT "application_entries_applicant_name_length_check" CHECK ((("applicant_name" IS NULL) OR (("char_length"("btrim"("applicant_name")) >= 1) AND ("char_length"("btrim"("applicant_name")) <= 120)))),
    CONSTRAINT "application_entries_cancellation_token_format_check" CHECK (("cancellation_token" ~ '^[0-9a-f]{32}$'::"text")),
    CONSTRAINT "application_entries_class_event_attendance_check" CHECK (("class_event_attendance" = ANY (ARRAY['present'::"text", 'absent'::"text"]))),
    CONSTRAINT "application_entries_pass_code_format_check" CHECK (("pass_code" ~ '^[0-9a-f]{16}$'::"text")),
    CONSTRAINT "application_entries_payment_status_check" CHECK (("payment_status" = ANY (ARRAY['not_required'::"text", 'unpaid'::"text", 'reported'::"text", 'paid'::"text"]))),
    CONSTRAINT "application_entries_pricing_amount_check" CHECK (("pricing_amount" >= (0)::numeric)),
    CONSTRAINT "application_entries_pricing_source_check" CHECK (("pricing_source" = ANY (ARRAY['application'::"text", 'calendar_occurrence'::"text"]))),
    CONSTRAINT "application_entries_qualification_status_check" CHECK (("qualification_status" = ANY (ARRAY['not_required'::"text", 'pending'::"text", 'approved'::"text", 'rejected'::"text"]))),
    CONSTRAINT "application_entries_snapshot_object" CHECK (("jsonb_typeof"("application_snapshot") = 'object'::"text")),
    CONSTRAINT "application_entries_status_check" CHECK (("status" = ANY (ARRAY['submitted'::"text", 'confirmed'::"text", 'rejected'::"text", 'withdrawn'::"text", 'cancelled'::"text", 'expired'::"text"]))),
    CONSTRAINT "application_entries_version_positive" CHECK (("application_version" >= 1))
);


ALTER TABLE "public"."application_entries" OWNER TO "postgres";


COMMENT ON COLUMN "public"."application_entries"."applicant_email_verified_at" IS 'When a guest applicant proved control of applicant_email by following a PARARI verification link.';



CREATE OR REPLACE FUNCTION "public"."cancel_application_entry_atomic"("p_entry_id" "uuid", "p_expected_status" "text", "p_target_status" "text", "p_user_id" "uuid" DEFAULT NULL::"uuid", "p_cancellation_token" "text" DEFAULT NULL::"text") RETURNS "public"."application_entries"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_entry public.application_entries%rowtype;
  v_check_in_started_at timestamptz;
  v_now timestamptz := now();
begin
  if p_target_status not in ('withdrawn', 'cancelled') then
    raise exception 'application_cancellation_target_invalid'
      using errcode = '22023';
  end if;

  if (p_user_id is null) = (p_cancellation_token is null) then
    raise exception 'application_cancellation_identity_invalid'
      using errcode = '22023';
  end if;

  select e.*
  into v_entry
  from public.application_entries e
  where e.id = p_entry_id
    and e.status = p_expected_status
    and e.checked_in_at is null
    and e.cancelled_at is null
    and (
      (p_user_id is not null and e.user_id = p_user_id)
      or
      (p_cancellation_token is not null and e.cancellation_token = p_cancellation_token)
    )
  for update;

  if not found then
    return null;
  end if;

  if v_entry.calendar_occurrence_id is not null then
    select o.check_in_started_at
    into v_check_in_started_at
    from public.calendar_occurrences o
    where o.id = v_entry.calendar_occurrence_id
    for update;
  else
    select a.check_in_started_at
    into v_check_in_started_at
    from public.applications a
    where a.id = v_entry.application_id
    for update;
  end if;

  if v_check_in_started_at is not null then
    raise exception 'application_check_in_started'
      using errcode = 'P0001';
  end if;

  update public.application_entries e
  set
    status = p_target_status,
    cancelled_at = v_now,
    updated_at = v_now
  where e.id = v_entry.id
  returning e.* into v_entry;

  return v_entry;
end;
$$;


ALTER FUNCTION "public"."cancel_application_entry_atomic"("p_entry_id" "uuid", "p_expected_status" "text", "p_target_status" "text", "p_user_id" "uuid", "p_cancellation_token" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."capture_class_direct_completion"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if old.applicant_audience is null and new.applicant_audience is not null
    and new.source='public' and new.briefing='skip' and new.consent_at is not null then
    select coalesce(o.direct_completion,r.direct_completion) into new.direct_completion
      from public.school_recruitment r left join public.school_recruitment_offers o
        on o.id=new.recruitment_offer_id and o.school_id=r.school_id where r.school_id=new.school_id;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."capture_class_direct_completion"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."check_class_event_entry"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  event public.applications%rowtype;
  staff boolean;
begin
  select * into event from public.applications where id = new.application_id
    and class_event_school_id is not null for update;
  if not found then return new; end if;

  staff := current_user in ('service_role', 'postgres') and coalesce(new.application_snapshot -> 'class_event_staff' = 'true'::jsonb, false);
  if not exists (select 1 from public.class_schools where id = event.class_event_school_id and archived_at is null)
    or event.archived_at is not null or
    (not staff and (event.status <> 'open' or not (event.class_event ->> 'registration')::boolean
       or (event.class_event ->> 'deadline')::timestamptz <= now()
       or (event.class_event ->> 'audience' = 'members' and
           not public.class_event_member(event.class_event_school_id,event.class_event -> 'classIds',new.user_id)))) then
    raise exception 'class_event_registration_closed' using errcode = 'P0001';
  end if;

  if (event.definition ->> 'capacity')::int <= (
    select count(*) from public.application_entries
    where application_id = event.id and status in ('submitted','confirmed')
  ) then
    raise exception 'application_capacity_reached' using errcode = 'P0001';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."check_class_event_entry"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."choose_class_from_front"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  member public.school_enrollments%rowtype;
  lesson public.school_classes%rowtype;
  plan jsonb;
  seats integer;
  today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  -- Serialize with teacher edits and the existing booking and makeup procedures.
  perform 1 from public.class_schools where id=p_school and archived_at is null for no key update;
  if not found then raise no_data_found; end if;
  select * into strict member from public.school_enrollments
    where school_id=p_school and user_id=p_user and status='active' for update;
  select * into strict lesson from public.school_classes where school_id=p_school and id=p_class for update;
  if lesson.product_id is null then raise invalid_parameter_value; end if;
  if not exists(select 1 from public.class_business_fronts f where f.school_id=p_school and
    ((f.published->'entries') ? ('product:' || lesson.product_id::text) or
     (f.published->'entries') ? ('schedule:' || lesson.product_id::text))) then raise no_data_found; end if;
  plan := public.class_product_for_slot(p_school,p_class);
  if plan is null or plan->>'walkInFee' is not null then raise invalid_parameter_value; end if;
  seats := public.class_fixed_seat_count(p_school,p_class);

  if p_day is null then
    if p_cancel or plan->>'booking' not in ('fixed','multiple') then raise invalid_parameter_value; end if;
    if exists(select 1 from public.school_class_assignments a
      where a.enrollment_id=member.id and a.class_id=p_class
        and (a.self_selected or member.class_participation<>'flexible')) then return; end if;
    if exists(select 1 from public.school_class_assignments a join public.school_classes c on c.id=a.class_id
      where a.enrollment_id=member.id and c.product_id=lesson.product_id
        and (a.self_selected or member.class_participation<>'flexible')) then
      raise exception 'class slot already chosen' using errcode='P0004';
    end if;
    if seats >= (plan->>'capacity')::integer or exists (
      select 1 from public.school_class_visit_reservations r
      where r.class_id=p_class and r.visit_on>=today
        and ((r.visit_on+lesson.starts_at) at time zone 'Asia/Tokyo')>now()
      group by r.visit_on having count(*)+seats >= (plan->>'capacity')::integer
    ) then raise exception 'class full' using errcode='P0001'; end if;
    insert into public.school_class_assignments(school_id,enrollment_id,class_id,self_selected)
      values(p_school,member.id,p_class,true)
      on conflict(school_id,enrollment_id,class_id) do update set self_selected=true;
    return;
  end if;

  if ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')<=now() then raise invalid_parameter_value; end if;
  if p_cancel then
    if exists(select 1 from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class
      and visit_on=p_day and (makeup_id is not null or surcharge_paid_at is not null)) then raise invalid_parameter_value; end if;
    delete from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day;
    return;
  end if;
  if plan->>'booking'<>'flexible' or p_day>today+42 or
    not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day) then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day) then return; end if;
  if exists(select 1 from public.school_class_visit_reservations r join public.school_classes c on c.id=r.class_id
    where r.enrollment_id=member.id and r.visit_on between p_day-1 and p_day+1
      and (r.visit_on+c.starts_at)<(p_day+lesson.starts_at)+make_interval(mins=>lesson.duration_minutes)
      and (r.visit_on+c.starts_at)+make_interval(mins=>c.duration_minutes)>(p_day+lesson.starts_at)) then
    raise exception 'overlapping visit' using errcode='P0005';
  end if;
  if seats + (select count(*) from public.school_class_visit_reservations where class_id=p_class and visit_on=p_day) >= (plan->>'capacity')::integer
    or (select count(*) from public.school_class_visit_reservations r join public.school_classes c on c.id=r.class_id
        where r.enrollment_id=member.id and c.product_id=lesson.product_id and r.makeup_id is null
          and r.visit_on>=date_trunc('month',p_day::timestamp)::date
          and r.visit_on<(date_trunc('month',p_day::timestamp)+interval '1 month')::date) >= (plan->>'monthlyVisits')::integer
  then raise exception 'class full or monthly allowance exceeded' using errcode='P0001'; end if;
  insert into public.school_class_visit_reservations(school_id,enrollment_id,class_id,visit_on)
    values(p_school,member.id,p_class,p_day) on conflict do nothing;
end;
$$;


ALTER FUNCTION "public"."choose_class_from_front"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."choose_class_member_from_front"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  member public.school_enrollments%rowtype;
  lesson public.school_classes%rowtype;
  plan jsonb;
  seats integer;
  today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  if not public.class_member_access(p_actor,p_school,p_member) then raise no_data_found; end if;
  if p_day < (select min(c.starts_on) from public.school_admission_cases c where c.school_id=p_school and c.enrollment_id=p_member)
    then raise invalid_parameter_value; end if;
  -- Serialize with teacher edits and the existing booking and makeup procedures.
  perform 1 from public.class_schools where id=p_school and archived_at is null for no key update;
  if not found then raise no_data_found; end if;
  select * into strict member from public.school_enrollments
    where school_id=p_school and id=p_member and status='active' for update;
  select * into strict lesson from public.school_classes where school_id=p_school and id=p_class for update;
  if lesson.product_id is null then raise invalid_parameter_value; end if;
  if not exists(select 1 from public.class_business_fronts f where f.school_id=p_school and
    ((f.published->'entries') ? ('product:' || lesson.product_id::text) or
     (f.published->'entries') ? ('schedule:' || lesson.product_id::text))) then raise no_data_found; end if;
  plan := public.class_product_for_slot(p_school,p_class);
  if plan is null or plan->>'walkInFee' is not null then raise invalid_parameter_value; end if;
  seats := public.class_fixed_seat_count(p_school,p_class);

  if p_day is null then
    if p_cancel or plan->>'booking' not in ('fixed','multiple') then raise invalid_parameter_value; end if;
    if exists(select 1 from public.school_class_assignments a
      where a.enrollment_id=member.id and a.class_id=p_class
        and (a.self_selected or member.class_participation<>'flexible')) then return; end if;
    if exists(select 1 from public.school_class_assignments a join public.school_classes c on c.id=a.class_id
      where a.enrollment_id=member.id and c.product_id=lesson.product_id
        and (a.self_selected or member.class_participation<>'flexible')) then
      raise exception 'class slot already chosen' using errcode='P0004';
    end if;
    if seats >= (plan->>'capacity')::integer or exists (
      select 1 from public.school_class_visit_reservations r
      where r.class_id=p_class and r.visit_on>=today
        and ((r.visit_on+lesson.starts_at) at time zone 'Asia/Tokyo')>now()
      group by r.visit_on having count(*)+seats >= (plan->>'capacity')::integer
    ) then raise exception 'class full' using errcode='P0001'; end if;
    insert into public.school_class_assignments(school_id,enrollment_id,class_id,self_selected)
      values(p_school,member.id,p_class,true)
      on conflict(school_id,enrollment_id,class_id) do update set self_selected=true;
    return;
  end if;

  if ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')<=now() then raise invalid_parameter_value; end if;
  if p_cancel then
    if exists(select 1 from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class
      and visit_on=p_day and (makeup_id is not null or surcharge_paid_at is not null)) then raise invalid_parameter_value; end if;
    delete from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day;
    return;
  end if;
  seats := public.class_fixed_seat_count_on(p_school,p_class,p_day);
  if plan->>'booking'<>'flexible' or p_day>today+42 or
    not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day) then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day) then return; end if;
  if exists(select 1 from public.school_class_visit_reservations r join public.school_classes c on c.id=r.class_id
    where r.enrollment_id=member.id and r.visit_on between p_day-1 and p_day+1
      and (r.visit_on+c.starts_at)<(p_day+lesson.starts_at)+make_interval(mins=>lesson.duration_minutes)
      and (r.visit_on+c.starts_at)+make_interval(mins=>c.duration_minutes)>(p_day+lesson.starts_at)) then
    raise exception 'overlapping visit' using errcode='P0005';
  end if;
  if seats + (select count(*) from public.school_class_visit_reservations where class_id=p_class and visit_on=p_day) >= (plan->>'capacity')::integer
    or (select count(*) from public.school_class_visit_reservations r join public.school_classes c on c.id=r.class_id
        where r.enrollment_id=member.id and c.product_id=lesson.product_id and r.makeup_id is null
          and r.visit_on>=date_trunc('month',p_day::timestamp)::date
          and r.visit_on<(date_trunc('month',p_day::timestamp)+interval '1 month')::date) >= (plan->>'monthlyVisits')::integer
  then raise exception 'class full or monthly allowance exceeded' using errcode='P0001'; end if;
  insert into public.school_class_visit_reservations(school_id,enrollment_id,class_id,visit_on)
    values(p_school,member.id,p_class,p_day) on conflict do nothing;
end;
$$;


ALTER FUNCTION "public"."choose_class_member_from_front"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_a_guard_active_enrollment"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_owner uuid;
  v_monitor boolean;
  v_b boolean;
  v_count integer;
begin
  if new.status <> 'active' then return new; end if;
  select owner_user_id into v_owner from public.class_schools where id = new.school_id;
  if v_owner is null then raise exception 'Unknown CLASS business' using errcode = 'P0002'; end if;
  select coalesce(is_monitor,false) into v_monitor from public.profiles where user_id = v_owner;
  select exists (
    select 1 from public.class_feature_plans p
    where p.school_id = new.school_id and p.plan = 'b'
      and (p.active_until is null or p.active_until > now())
  ) into v_b;
  if coalesce(v_monitor,false) or v_b then return new; end if;
  perform 1 from public.class_schools where id = new.school_id for update;
  select count(*) into v_count from public.school_enrollments
    where school_id = new.school_id and status = 'active';
  if v_count > 10 then
    raise exception 'CLASS A supports ten active students' using errcode = 'P0011';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."class_a_guard_active_enrollment"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_a_guard_new_class"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare
  v_owner uuid;
  v_monitor boolean;
  v_blocks integer;
  v_count bigint;
begin
  select owner_user_id into v_owner from public.class_schools where id = new.school_id;
  if v_owner is null then raise exception 'Unknown CLASS business' using errcode = 'P0002'; end if;
  select coalesce(is_monitor,false) into v_monitor from public.profiles where user_id = v_owner;
  if coalesce(v_monitor,false) then return new; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_owner::text, 110719));
  select p.class_blocks into v_blocks from public.class_feature_plans p
  where p.school_id = new.school_id and p.plan = 'b'
    and (p.active_until is null or p.active_until > now());
  if v_blocks is not null then
    select count(*) into v_count from public.school_classes where school_id = new.school_id;
    if v_count > 5::bigint * v_blocks then
      raise exception 'CLASS B class allowance exceeded' using errcode = 'P0012';
    end if;
  else
    select count(*) into v_count from public.school_classes c
      join public.class_schools s on s.id = c.school_id where s.owner_user_id = v_owner;
    if v_count > 1 then
      raise exception 'CLASS A supports one class' using errcode = 'P0010';
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."class_a_guard_new_class"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_briefing_available"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer, "p_slot" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select public.class_slot_in_booking_window(p_school,p_start,p_duration,p_weeks)
    and not exists (
      select 1 from generate_series(-1,1) as offset_day(n)
      cross join lateral public.class_recurrences(p_school,(p_start at time zone 'Asia/Tokyo')::date+n) c
      where c.starts_at<p_start+make_interval(mins=>p_duration) and c.ends_at>p_start
    )
    and not exists (
      select 1 from public.school_recruitment_slots s
      where s.school_id=p_school and s.id<>p_slot
        and s.starts_at<p_start+make_interval(mins=>p_duration)
        and s.starts_at+make_interval(mins=>s.duration_minutes)>p_start
        and exists(select 1 from public.school_admission_cases c where c.intake_slot_id=s.id and c.decision<>'withdrawn')
    );
$$;


ALTER FUNCTION "public"."class_briefing_available"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer, "p_slot" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_event_member"("p_school" "uuid", "p_classes" "jsonb", "p_user" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select exists (
    select 1 from public.school_enrollments e
    where e.school_id = p_school and e.status = 'active'
    and public.class_member_access(p_user,p_school,e.id)
    and (p_classes = '[]'::jsonb or exists (
      select 1 from public.school_class_assignments a
      where a.school_id = p_school and a.enrollment_id = e.id and p_classes ? a.class_id::text
    ))
  );
$$;


ALTER FUNCTION "public"."class_event_member"("p_school" "uuid", "p_classes" "jsonb", "p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_fixed_seat_count"("p_school" "uuid", "p_class" "uuid") RETURNS integer
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select count(*)::integer from public.school_class_assignments a
    join public.school_enrollments e on e.id=a.enrollment_id
  where a.school_id=p_school and a.class_id=p_class and e.status='active'
    and (a.self_selected or e.class_participation<>'flexible');
$$;


ALTER FUNCTION "public"."class_fixed_seat_count"("p_school" "uuid", "p_class" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_fixed_seat_count_on"("p_school" "uuid", "p_class" "uuid", "p_day" "date") RETURNS integer
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select count(*)::integer from public.school_class_assignments a
    join public.school_enrollments e on e.id=a.enrollment_id
  where a.school_id=p_school and a.class_id=p_class and e.status='active'
    and (a.self_selected or e.class_participation<>'flexible')
    and not exists(select 1 from public.school_attendance t where t.school_id=p_school
      and t.class_id=p_class and t.enrollment_id=e.id and t.lesson_date=p_day and t.absence_reported);
$$;


ALTER FUNCTION "public"."class_fixed_seat_count_on"("p_school" "uuid", "p_class" "uuid", "p_day" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_member_access"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select exists(select 1 from public.school_enrollments e join public.class_schools s on s.id=e.school_id
    where e.id=p_member and e.school_id=p_school and e.status='active' and s.archived_at is null and
    (e.user_id=p_actor or exists(select 1 from public.school_admission_cases c where c.school_id=e.school_id
      and c.enrollment_id=e.id and c.applicant_user_id=p_actor and c.consent_at is not null)));
$$;


ALTER FUNCTION "public"."class_member_access"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_participant_members"("p_actor" "uuid", "p_school" "uuid") RETURNS "jsonb"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,
    'role',case when e.user_id=p_actor then 'learner' when exists(select 1 from public.school_admission_cases c
      where c.school_id=e.school_id and c.enrollment_id=e.id and c.applicant_user_id=p_actor
      and (c.applicant_audience='minor' or c.application_fields ? 'guardianEmail' or c.briefing_followup #>> '{design,audience}'='minor')) then 'guardian' else 'learner' end,
    'startsOn',(select min(c.starts_on) from public.school_admission_cases c where c.enrollment_id=e.id and c.school_id=e.school_id))
    order by e.name,e.id),'[]'::jsonb) from public.school_enrollments e
    where e.school_id=p_school and public.class_member_access(p_actor,p_school,e.id);
$$;


ALTER FUNCTION "public"."class_participant_members"("p_actor" "uuid", "p_school" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_product_for_slot"("p_school" "uuid", "p_class" "uuid") RETURNS "jsonb"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select case when c.product_id is not null then p.design || jsonb_build_object('classIds',(
    select jsonb_agg(other.id order by other.id) from public.school_classes other where other.product_id=c.product_id and other.school_id=p_school
  )) else legacy.design || jsonb_build_object('classIds',coalesce((
    select jsonb_agg(other.id order by other.id) from public.school_classes other where other.school_id=p_school
    and other.product_id is null and (legacy.design->'classIds') ? other.id::text
  ),'[]'::jsonb)) end
  from public.school_classes c
  left join public.school_class_products p on p.id=c.product_id and p.school_id=c.school_id
  left join public.school_class_product_designs legacy on legacy.school_id=c.school_id
  where c.id=p_class and c.school_id=p_school;
$$;


ALTER FUNCTION "public"."class_product_for_slot"("p_school" "uuid", "p_class" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_recruitment_calendar"("p_school" "uuid", "p_start" "date") RETURNS TABLE("starts_at" timestamp with time zone, "ends_at" timestamp with time zone, "label" "text", "kind" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  with bounds as (
    select p_start::timestamp at time zone 'Asia/Tokyo' as first_at,
      (p_start+7)::timestamp at time zone 'Asia/Tokyo' as last_at
  )
  select c.starts_at,c.ends_at,c.title,'class' from generate_series(-1,6) d(n)
    cross join lateral public.class_recurrences(p_school,p_start+d.n) c
    cross join bounds b where c.ends_at>b.first_at
  union all
  select s.starts_at,s.starts_at+make_interval(mins=>s.duration_minutes),'説明会・体験の予約','booked'
    from public.school_recruitment_slots s cross join bounds b
    where s.school_id=p_school and s.starts_at<b.last_at and s.starts_at+make_interval(mins=>s.duration_minutes)>b.first_at
      and exists(select 1 from public.school_admission_cases c where c.intake_slot_id=s.id and c.decision<>'withdrawn')
  union all
  select x.starts_at,x.ends_at,'予約不可','block' from public.school_recruitment_blocks x cross join bounds b
    where x.school_id=p_school and x.starts_at<b.last_at and x.ends_at>b.first_at;
$$;


ALTER FUNCTION "public"."class_recruitment_calendar"("p_school" "uuid", "p_start" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_recurrences"("p_school" "uuid", "p_day" "date") RETURNS TABLE("title" "text", "starts_at" timestamp with time zone, "ends_at" timestamp with time zone)
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select c.name, (p_day+c.starts_at) at time zone 'Asia/Tokyo',
    ((p_day+c.starts_at) at time zone 'Asia/Tokyo')+make_interval(mins=>c.duration_minutes)
  from public.school_classes c where c.school_id=p_school
    and public.school_class_runs_on(c.id,c.starts_on,c.cadence,p_day);
$$;


ALTER FUNCTION "public"."class_recurrences"("p_school" "uuid", "p_day" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_runs_on"("p_first" "date", "p_cadence" "text", "p_day" "date") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE
    SET "search_path" TO ''
    AS $$
  select p_day>=p_first and case when p_cadence='weekly' then (p_day-p_first)%7=0 else
    extract(day from p_day)=least(extract(day from p_first),extract(day from date_trunc('month',p_day::timestamp)+interval '1 month - 1 day')) end;
$$;


ALTER FUNCTION "public"."class_runs_on"("p_first" "date", "p_cadence" "text", "p_day" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_slot_in_booking_window"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer) RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select p_start > now()
    and (p_start at time zone 'Asia/Tokyo')::date <= (now() at time zone 'Asia/Tokyo')::date + p_weeks * 7
    and not exists (
      select 1 from public.school_recruitment_blocks b
      where b.school_id=p_school and b.starts_at < p_start + make_interval(mins => p_duration) and b.ends_at > p_start
    );
$$;


ALTER FUNCTION "public"."class_slot_in_booking_window"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."class_visit_surcharge"("p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_makeup" "uuid") RETURNS integer
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select greatest(0,coalesce(c.fee_override_yen,(plan.value->>'monthlyFee')::integer,0) -
    coalesce(e.contract_fee_yen,source.fee_override_yen,(plan.value->>'monthlyFee')::integer,0))
  from public.school_classes c
  join public.school_enrollments e on e.school_id=c.school_id and e.id=p_member
  left join public.school_class_makeups credit on credit.id=p_makeup and credit.enrollment_id=e.id and credit.school_id=c.school_id
  left join public.school_classes source on source.id=credit.source_class_id and source.school_id=c.school_id
  cross join lateral (select public.class_product_for_slot(p_school,p_class) as value) plan
  where c.school_id=p_school and c.id=p_class;
$$;


ALTER FUNCTION "public"."class_visit_surcharge"("p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_makeup" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."close_archived_class_events"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  update public.applications set status = 'closed'
  where class_event_school_id = new.id and status = 'open';
  return new;
end;
$$;


ALTER FUNCTION "public"."close_archived_class_events"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."complete_application_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") RETURNS TABLE("entry_id" "uuid", "entry_status" "text", "was_expired" boolean)
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_payment public.application_payments%rowtype;
  v_entry public.application_entries%rowtype;
  v_hold_expired boolean := false;
  v_refund_required boolean := false;
begin
  select *
  into v_payment
  from public.application_payments ap
  where ap.provider_order_id = p_order_id
  for update;

  if not found then
    raise exception 'application_payment_not_found'
      using errcode = 'P0002';
  end if;

  if v_payment.amount is distinct from p_amount
     or upper(v_payment.currency) is distinct from upper(p_currency) then
    raise exception 'application_payment_amount_mismatch'
      using errcode = '22023';
  end if;

  select *
  into v_entry
  from public.application_entries ae
  where ae.id = v_payment.entry_id
  for update;

  if not found then
    raise exception 'application_entry_not_found'
      using errcode = 'P0002';
  end if;

  v_hold_expired :=
    v_entry.status in ('submitted', 'confirmed')
    and v_entry.payment_status = 'unpaid'
    and v_entry.payment_hold_expires_at is not null
    and v_entry.payment_hold_expires_at <= now();

  v_refund_required :=
    v_entry.status not in ('submitted', 'confirmed')
    or v_hold_expired;

  update public.application_payments
  set
    provider_payment_id = p_payment_id,
    status = case
      when v_refund_required then 'refund_pending'
      else 'paid'
    end,
    completed_at = now(),
    updated_at = now()
  where id = v_payment.id;

  if not v_refund_required then
    update public.application_entries
    set
      payment_status = 'paid',
      payment_confirmed_at = now(),
      payment_hold_expires_at = null,
      status = case
        when qualification_status in ('not_required','approved')
          then 'confirmed'
        else status
      end,
      updated_at = now()
    where id = v_entry.id
    returning * into v_entry;
  elsif v_hold_expired then
    update public.application_entries
    set
      status = 'expired',
      expired_at = coalesce(expired_at, now()),
      updated_at = now()
    where id = v_entry.id
    returning * into v_entry;
  end if;

  return query
  select v_entry.id, v_entry.status, v_refund_required;
end;
$$;


ALTER FUNCTION "public"."complete_application_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."complete_commerce_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") RETURNS TABLE("purchase_id" "uuid", "product_id" "uuid", "work_id" "uuid", "buyer_user_id" "uuid")
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_purchase public.commerce_purchases%rowtype;
  v_product public.commerce_products%rowtype;
begin
  select *
  into v_purchase
  from public.commerce_purchases cp
  where cp.provider_order_id = p_order_id
  for update;

  if not found then
    raise exception 'commerce_purchase_not_found'
      using errcode = 'P0002';
  end if;

  if v_purchase.amount is distinct from p_amount
     or upper(v_purchase.currency) is distinct from upper(p_currency) then
    raise exception 'commerce_purchase_amount_mismatch'
      using errcode = '22023';
  end if;

  select *
  into v_product
  from public.commerce_products p
  where p.id = v_purchase.product_id;

  if not found then
    raise exception 'commerce_product_not_found'
      using errcode = 'P0002';
  end if;

  -- A delayed/repeated payment must not restore a refunded, expired or manually
  -- revoked entitlement. The initial paid transition and grant are atomic below.
  if v_purchase.status in ('paid','refunded') or v_purchase.refunded_amount >= v_purchase.amount then
    return query select v_purchase.id,v_product.id,v_product.work_id,v_purchase.buyer_user_id;
    return;
  end if;

  update public.commerce_purchases cp
  set
    provider_payment_id = p_payment_id,
    status = 'paid',
    completed_at = coalesce(cp.completed_at, now()),
    updated_at = now()
  where cp.id = v_purchase.id;

  if v_product.work_id is not null then
    insert into public.commerce_entitlements (
      user_id,
      product_id,
      work_id,
      source_purchase_id,
      status,
      starts_at,
      expires_at,
      remaining_uses,
      updated_at
    )
    values (
      v_purchase.buyer_user_id,
      v_product.id,
      v_product.work_id,
      v_purchase.id,
      'active',
      now(),
      null,
      null,
      now()
    )
    on conflict on constraint commerce_entitlements_user_id_product_id_key
    do update set
      work_id = excluded.work_id,
      source_purchase_id = excluded.source_purchase_id,
      status = 'active',
      starts_at = least(
        public.commerce_entitlements.starts_at,
        excluded.starts_at
      ),
      expires_at = null,
      remaining_uses = null,
      updated_at = now();
  end if;

  return query
  select
    v_purchase.id,
    v_product.id,
    v_product.work_id,
    v_purchase.buyer_user_id;
end;
$$;


ALTER FUNCTION "public"."complete_commerce_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."complete_direct_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid", "p_start" "date", "p_receipt" boolean, "p_auto" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  c public.school_admission_cases%rowtype;
  plan jsonb;
  seats integer;
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner and archived_at is null for update;
  if not found then raise no_data_found; end if;
  select * into strict c from public.school_admission_cases where id=p_case and school_id=p_school for update;
  if c.enrollment_id is not null then return; end if;
  if c.source <> 'public' or c.applicant_audience is null or c.test not in ('skip','graded')
    or not (
      (c.briefing = 'skip' and c.test='skip' and c.invite_token is null and c.briefing_followup is null
        and c.decision in ('pending','approved') and (not p_auto or c.direct_completion is not distinct from 'automatic'))
      or (not p_auto and c.briefing='done' and c.decision='approved' and coalesce(c.briefing_followup ? 'expiresAt',false)
        and c.consent_at is not null and c.applicant_user_id is not null)
    ) then raise invalid_parameter_value; end if;
  if p_start is null then raise invalid_parameter_value; end if;
  if c.requested_class_id is not null then
    plan := public.class_product_for_slot(p_school,c.requested_class_id);
    if plan->>'booking' in ('fixed','multiple') then
      seats := public.class_fixed_seat_count(p_school,c.requested_class_id);
      if seats >= (plan->>'capacity')::integer or exists (
        select 1 from public.school_class_visit_reservations r
        where r.class_id=c.requested_class_id and r.visit_on>=p_start
        group by r.visit_on having count(*)+seats >= (plan->>'capacity')::integer
      ) then raise exception 'class full' using errcode='P0001'; end if;
    end if;
  end if;
  update public.school_admission_cases set decision='approved',starts_on=p_start,
    received_at=case when p_receipt and not p_auto and c.payment='advance' then now() else received_at end
    where id=p_case;
  perform public.finish_class_admission(p_owner,p_school,p_case);
end;
$$;


ALTER FUNCTION "public"."complete_direct_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid", "p_start" "date", "p_receipt" boolean, "p_auto" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."confirm_class_registration"("p_token" "uuid", "p_user" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare c public.school_admission_cases%rowtype; child boolean; target_user uuid;
begin
  select * into strict c from public.school_admission_cases
    where registration_token=p_token or learner_token=p_token for update;
  child := c.learner_token=p_token;
  if c.decision in ('withdrawn','rejected') or not exists(select 1 from public.class_schools s
    where s.id=c.school_id and s.archived_at is null) then raise no_data_found; end if;
  if child then
    if c.applicant_audience is distinct from 'minor' or c.learner_email is null or lower(c.learner_email)=lower(c.applicant_email)
      or not public.verified_class_guardian(p_user,c.learner_email) or c.applicant_user_id=p_user
      or (c.learner_user_id is not null and c.learner_user_id<>p_user) then raise invalid_parameter_value; end if;
    update public.school_admission_cases set learner_user_id=p_user,revision=revision+case when learner_user_id is null then 1 else 0 end where id=c.id;
  else
    if not public.verified_class_guardian(p_user,c.applicant_email) or c.learner_user_id=p_user and c.applicant_audience='minor'
      or (c.applicant_user_id is not null and c.applicant_user_id<>p_user) then raise invalid_parameter_value; end if;
    update public.school_admission_cases set applicant_user_id=p_user,revision=revision+case when applicant_user_id is null then 1 else 0 end where id=c.id;
  end if;
  target_user := case when child then p_user when c.applicant_audience='adult' then p_user end;
  if target_user is not null and c.enrollment_id is not null then
    update public.school_enrollments set user_id=target_user where id=c.enrollment_id and school_id=c.school_id and user_id is null;
    if not found and not exists(select 1 from public.school_enrollments where id=c.enrollment_id and user_id=target_user) then raise invalid_parameter_value; end if;
  end if;
end;
$$;


ALTER FUNCTION "public"."confirm_class_registration"("p_token" "uuid", "p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."confirm_class_visit_surcharge"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  reservation public.school_class_visit_reservations%rowtype;
  paid timestamptz := now();
begin
  if not exists(select 1 from public.class_schools where id=p_school and owner_user_id=p_owner) then raise no_data_found; end if;
  select * into strict reservation from public.school_class_visit_reservations
    where school_id=p_school and enrollment_id=p_member and class_id=p_class and visit_on=p_day for update;
  if reservation.surcharge_yen<=0 then raise invalid_parameter_value; end if;
  if reservation.surcharge_paid_at is not null then return; end if;
  update public.school_class_visit_reservations set surcharge_paid_at=paid
    where enrollment_id=p_member and class_id=p_class and visit_on=p_day;
  insert into public.school_class_surcharge_receipts(school_id,enrollment_id,class_id,visit_on,amount_yen,paid_at)
    values(p_school,p_member,p_class,p_day,reservation.surcharge_yen,paid);
end;
$$;


ALTER FUNCTION "public"."confirm_class_visit_surcharge"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."connect_and_complete_class_registration"("p_token" "uuid", "p_user" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  c public.school_admission_cases%rowtype;
  owner_id uuid;
  first_day date;
  today date := (now() at time zone 'Asia/Tokyo')::date;
begin
  select * into strict c from public.school_admission_cases where registration_token=p_token or learner_token=p_token;
  select owner_user_id into strict owner_id from public.class_schools where id=c.school_id and archived_at is null for update;
  perform public.confirm_class_registration(p_token,p_user);
  select * into strict c from public.school_admission_cases where id=c.id;
  if c.registration_token<>p_token or c.enrollment_id is not null or c.direct_completion is distinct from 'automatic'
    or c.payment='advance' or c.requested_class_id is null or c.decision not in ('pending','approved') then return; end if;
  select today + d.offset_day into first_day
    from public.school_classes lesson cross join generate_series(0,366) as d(offset_day)
    where lesson.id=c.requested_class_id and lesson.school_id=c.school_id
      and public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,today+d.offset_day)
      and ((today+d.offset_day+lesson.starts_at) at time zone 'Asia/Tokyo')>now()
    order by d.offset_day limit 1;
  if first_day is null then return; end if;
  begin
    perform public.complete_direct_class_admission(owner_id,c.school_id,c.id,first_day,false,true);
  exception when invalid_parameter_value or unique_violation or no_data_found or sqlstate 'P0001' then
    -- Keep the verified application connected for staff to resolve schedule, terms or enrollment conflicts.
    return;
  end;
end;
$$;


ALTER FUNCTION "public"."connect_and_complete_class_registration"("p_token" "uuid", "p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_accept_company_consultant_invite"("p_token" "uuid") RETURNS TABLE("company_id" "uuid", "company_name" "text", "access_expires_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_uid uuid := auth.uid();
  v_invite public.cpp_company_consultant_invites%rowtype;
  v_existing_role text;
  v_access_expires_at timestamptz;
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;

  select * into v_invite
  from public.cpp_company_consultant_invites i
  where i.token = p_token
  for update;

  if not found then
    raise exception 'invite not found';
  end if;
  if v_invite.revoked_at is not null then
    raise exception 'invite revoked';
  end if;
  if v_invite.accepted_at is not null then
    raise exception 'invite already used';
  end if;
  if v_invite.expires_at <= now() then
    raise exception 'invite expired';
  end if;

  v_access_expires_at := now() + make_interval(days => v_invite.access_days);

  select m.role into v_existing_role
  from public.cpp_company_members m
  where m.company_id = v_invite.company_id
    and m.user_id = v_uid;

  if v_existing_role is null then
    insert into public.cpp_company_members(company_id, user_id, role, access_expires_at)
    values (v_invite.company_id, v_uid, 'consultant', v_access_expires_at);
  elsif v_existing_role = 'consultant' then
    update public.cpp_company_members
      set access_expires_at = v_access_expires_at
    where cpp_company_members.company_id = v_invite.company_id
      and user_id = v_uid;
  end if;

  update public.cpp_company_consultant_invites
    set accepted_by_user_id = v_uid,
        accepted_at = now()
  where id = v_invite.id;

  if coalesce(v_existing_role, 'consultant') = 'consultant' then
    insert into public.cpp_consultant_active_company(user_id, company_id, updated_at)
    values (v_uid, v_invite.company_id, now())
    on conflict (user_id) do update
      set company_id = excluded.company_id,
          updated_at = now();
  end if;

  return query
  select c.id, c.name, v_access_expires_at
  from public.cpp_companies c
  where c.id = v_invite.company_id;
end;
$$;


ALTER FUNCTION "public"."cpp_accept_company_consultant_invite"("p_token" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_add_mode_user"("p_username" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare target uuid;
begin
 perform cpp_private.require_admin_mode();
 select user_id into target from public.profiles where username=trim(p_username);
 if target is null then raise exception 'ユーザー名が見つかりません'; end if;
 insert into cpp_private.mode_users(user_id) values(target) on conflict(user_id) do nothing;
end $$;


ALTER FUNCTION "public"."cpp_add_mode_user"("p_username" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_admin_deferred_research_evidence"("p_search" "text" DEFAULT ''::"text", "p_limit" integer DEFAULT 50, "p_offset" integer DEFAULT 0) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare result jsonb;
begin
 perform cpp_private.require_admin_mode();
 if p_limit is null or p_limit<1 or p_limit>100 or p_offset is null or p_offset<0
 or length(coalesce(p_search,''))>200 then raise exception '一覧の取得条件が正しくありません。' using errcode='22023'; end if;
 with filtered as (
  select p.user_id,coalesce(nullif(btrim(p.public_name),''),nullif(btrim(a.display_name),''),nullif(a.username::text,''),'氏名未設定') as display_name,
   a.username::text as username,p.affiliation,p.visibility,p.created_at,p.research_evidence_updated_at
  from public.cpp_profiles p left join public.profiles a on a.user_id=p.user_id
  where p.research_evidence_deferred
   and (nullif(btrim(p_search),'') is null or strpos(lower(concat_ws(' ',p.public_name,a.display_name,a.username,p.affiliation)),lower(btrim(p_search)))>0)
 ), page as (
  select * from filtered order by created_at,user_id limit p_limit offset p_offset
 )
 select jsonb_build_object('total',(select count(*) from filtered),
  'members',coalesce((select jsonb_agg(to_jsonb(page) order by created_at,user_id) from page),'[]'::jsonb)) into result;
 return result;
end $$;


ALTER FUNCTION "public"."cpp_admin_deferred_research_evidence"("p_search" "text", "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_admin_list_matching_test_users"("p_query" "text" DEFAULT NULL::"text") RETURNS TABLE("user_id" "uuid", "email" "text", "display_name" "text", "username" "text", "avatar_url" "text", "membership_side" "text", "membership_status" "text", "is_test" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if not public.cpp_is_staff(auth.uid()) then
    raise exception 'CPP staff only' using errcode = '42501';
  end if;

  return query
  with cpp as (
    select m.id
    from public.memberships m
    where m.name = 'CPP' and m.membership_mode = 'matching'
    order by m.created_at desc
    limit 1
  )
  select
    u.id,
    u.email::text,
    coalesce(nullif(p.display_name, ''), nullif(p.username, ''), split_part(coalesce(u.email, ''), '@', 1), 'PARARI USER')::text,
    p.username::text,
    p.avatar_url::text,
    org.organization_key::text,
    mm.status::text,
    (ta.user_id is not null) as is_test
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  cross join cpp c
  left join public.membership_members mm on mm.membership_id = c.id and mm.user_id = u.id
  left join public.membership_organizations org on org.id = mm.organization_id
  left join public.cpp_matching_test_assignments ta on ta.user_id = u.id and ta.membership_id = c.id
  where
    nullif(trim(coalesce(p_query, '')), '') is null
    or coalesce(u.email, '') ilike '%' || trim(p_query) || '%'
    or coalesce(p.display_name, '') ilike '%' || trim(p_query) || '%'
    or coalesce(p.username, '') ilike '%' || trim(p_query) || '%'
  order by
    case when ta.user_id is not null then 0 else 1 end,
    lower(coalesce(nullif(p.display_name, ''), nullif(p.username, ''), u.email, u.id::text))
  limit 100;
end;
$$;


ALTER FUNCTION "public"."cpp_admin_list_matching_test_users"("p_query" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_admin_researchers"("p_search" "text" DEFAULT ''::"text", "p_limit" integer DEFAULT 50, "p_offset" integer DEFAULT 0) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare result jsonb;
begin
 perform cpp_private.require_admin_mode();
 if p_limit is null or p_limit<1 or p_limit>100 or p_offset is null or p_offset<0
 or length(coalesce(p_search,''))>200 then
  raise exception '一覧の取得条件が正しくありません。' using errcode='22023';
 end if;
 with filtered as (
  select p.*,a.username::text,
   coalesce(nullif(btrim(p.public_name),''),nullif(btrim(a.display_name),''),nullif(a.username::text,''),'氏名未設定') display_name
  from public.cpp_profiles p left join public.profiles a on a.user_id=p.user_id
  where nullif(btrim(p_search),'') is null
   or strpos(lower(concat_ws(' ',p.public_name,a.display_name,a.username,p.affiliation)),lower(btrim(p_search)))>0
 ), page as (
  select * from filtered order by created_at,user_id limit p_limit offset p_offset
 ), progress as (
  select p.user_id,p.display_name,p.username,p.affiliation,p.created_at,p.updated_at,p.visibility,
   cpp_private.researcher_missing_fields(p.user_id) missing_fields,
   case when exists(select 1 from public.cpp_alumni a where a.user_id=p.user_id)
     and not exists(select 1 from cpp_private.alumni_participation a where a.user_id=p.user_id and a.choice='researcher')
     and not exists(select 1 from cpp_private.mode_users u where u.user_id=p.user_id)
    then true else false end alumni_only,
   case when p.research_evidence_deferred then 'deferred'
    when nullif(btrim(p.research_evidence),'') is not null then 'provided' else 'missing' end research_evidence_status,
   nullif(btrim(p.photo_path),'') is not null has_photo,
   (select count(*) from public.cpp_profile_research_fields f where f.user_id=p.user_id) research_field_count,
   (select count(*) from public.cpp_profile_keywords k where k.user_id=p.user_id and nullif(btrim(k.keyword),'') is not null) keyword_count,
   (select count(*) from public.cpp_profile_history h where h.user_id=p.user_id
     and (h.event_date is not null or h.start_year is not null or nullif(btrim(concat_ws('',h.event_text,h.organization,h.title,h.notes)),'') is not null)) history_count,
   (select count(*) from public.cpp_research_summaries s where s.user_id=p.user_id) summary_count,
   (select count(*) from public.cpp_research_summaries s where s.user_id=p.user_id and s.is_in_progress) summary_in_progress_count,
   (select count(*) from public.cpp_publications b where b.user_id=p.user_id and nullif(btrim(b.title),'') is not null) publication_count,
   nullif(btrim(p.self_appeal),'') is not null has_self_appeal
  from page p
 )
 select jsonb_build_object('total',(select count(*) from filtered),
  'members',coalesce((select jsonb_agg(to_jsonb(progress) order by created_at,user_id) from progress),'[]'::jsonb)) into result;
 return result;
end $$;


ALTER FUNCTION "public"."cpp_admin_researchers"("p_search" "text", "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_admin_set_matching_test_membership"("p_target_user_id" "uuid", "p_side" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_membership_id uuid;
  v_own_org_id uuid;
  v_view_org_id uuid;
  v_existing_status text;
  v_existing_org_id uuid;
  v_has_test boolean;
  v_side text;
begin
  if not public.cpp_is_staff(auth.uid()) then
    raise exception 'CPP staff only' using errcode = '42501';
  end if;

  if not exists (select 1 from auth.users where id = p_target_user_id) then
    raise exception 'PARARI user not found';
  end if;

  select m.id into v_membership_id
  from public.memberships m
  where m.name = 'CPP' and m.membership_mode = 'matching'
  order by m.created_at desc
  limit 1;

  if v_membership_id is null then
    raise exception 'CPP matching membership not found';
  end if;

  select mm.status, mm.organization_id
    into v_existing_status, v_existing_org_id
  from public.membership_members mm
  where mm.membership_id = v_membership_id
    and mm.user_id = p_target_user_id;

  select exists(
    select 1 from public.cpp_matching_test_assignments ta
    where ta.membership_id = v_membership_id
      and ta.user_id = p_target_user_id
  ) into v_has_test;

  v_side := upper(trim(coalesce(p_side, '')));

  if v_side in ('', 'NONE', 'REMOVE') then
    if not v_has_test then
      raise exception 'This user does not have a test membership';
    end if;

    delete from public.membership_members
    where membership_id = v_membership_id
      and user_id = p_target_user_id;

    delete from public.cpp_matching_test_assignments
    where membership_id = v_membership_id
      and user_id = p_target_user_id;

    return;
  end if;

  if v_side not in ('CPP-R', 'CPP-C') then
    raise exception 'p_side must be CPP-R, CPP-C, or NONE';
  end if;

  if v_existing_status = 'active' and not v_has_test then
    raise exception 'This user already has a non-test CPP membership';
  end if;

  select o.id into v_own_org_id
  from public.membership_organizations o
  where o.membership_id = v_membership_id
    and o.organization_key = v_side
  limit 1;

  select o.id into v_view_org_id
  from public.membership_organizations o
  where o.membership_id = v_membership_id
    and o.organization_key = case when v_side = 'CPP-R' then 'CPP-C' else 'CPP-R' end
  limit 1;

  if v_own_org_id is null or v_view_org_id is null then
    raise exception 'CPP-R / CPP-C organizations are not configured';
  end if;

  insert into public.membership_members (
    membership_id,
    user_id,
    status,
    organization_id,
    view_organization_id,
    updated_at
  ) values (
    v_membership_id,
    p_target_user_id,
    'active',
    v_own_org_id,
    v_view_org_id,
    now()
  )
  on conflict (membership_id, user_id) do update
  set status = 'active',
      organization_id = excluded.organization_id,
      view_organization_id = excluded.view_organization_id,
      updated_at = now();

  insert into public.cpp_matching_test_assignments (
    user_id,
    membership_id,
    side,
    assigned_by,
    updated_at
  ) values (
    p_target_user_id,
    v_membership_id,
    v_side,
    auth.uid(),
    now()
  )
  on conflict (user_id) do update
  set membership_id = excluded.membership_id,
      side = excluded.side,
      assigned_by = excluded.assigned_by,
      updated_at = now();
end;
$$;


ALTER FUNCTION "public"."cpp_admin_set_matching_test_membership"("p_target_user_id" "uuid", "p_side" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_community_context"() RETURNS "jsonb"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select jsonb_build_object('user_id',auth.uid(),'is_alumni',private.is_cpp_alumni_member(auth.uid()),'is_admin',cpp_private.alumni_is_admin());
$$;


ALTER FUNCTION "public"."cpp_alumni_community_context"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_community_members"("p_user_id" "uuid" DEFAULT NULL::"uuid", "p_limit" integer DEFAULT 30, "p_offset" integer DEFAULT 0) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_members jsonb; v_total bigint;
begin
  if not cpp_private.alumni_can_read() then raise exception '同窓会への登録が必要です。' using errcode = '42501'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then raise exception 'Invalid pagination' using errcode = '22023'; end if;
  select count(*) into v_total from public.cpp_alumni a where (p_user_id is null or a.user_id = p_user_id) and not cpp_private.is_operator_account(a.user_id);
  select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc,m.user_id desc),'[]'::jsonb) into v_members from (
    select a.user_id,a.created_at,a.cpp_memory,
      coalesce(nullif(s.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'名前未設定') as display_name,
      s.photo_url,s.affiliation,s.role_title,s.topics,s.intro,
      coalesce((select jsonb_agg(jsonb_build_object('year',h.participation_year,'location',h.participation_location) order by h.sort_order,h.id)
        from public.cpp_alumni_participations h where h.user_id=a.user_id),
        case when a.participation_year is not null then jsonb_build_array(jsonb_build_object('year',a.participation_year,'location',a.participation_location)) else '[]'::jsonb end) as participations
    from public.cpp_alumni a left join public.parari_social_profiles s on s.user_id=a.user_id
    left join public.profiles p on p.user_id=a.user_id
    where (p_user_id is null or a.user_id=p_user_id) and not cpp_private.is_operator_account(a.user_id)
    order by a.created_at desc,a.user_id desc limit p_limit offset p_offset
  ) m;
  return jsonb_build_object('members',v_members,'total',v_total);
end $$;


ALTER FUNCTION "public"."cpp_alumni_community_members"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_delete_update"("p_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if not private.is_cpp_alumni_member(auth.uid()) then raise exception '同窓会への登録が必要です。' using errcode = '42501'; end if;
  delete from public.cpp_alumni_updates where id=p_id and user_id=auth.uid();
  if not found then raise exception '自分の投稿だけを削除できます。' using errcode = '42501'; end if;
end $$;


ALTER FUNCTION "public"."cpp_alumni_delete_update"("p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_feed"("p_user_id" "uuid" DEFAULT NULL::"uuid", "p_limit" integer DEFAULT 20, "p_offset" integer DEFAULT 0) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_posts jsonb; v_total bigint; v_admin boolean := cpp_private.alumni_is_admin();
begin
  if not cpp_private.alumni_can_read() then raise exception '同窓会への登録が必要です。' using errcode = '42501'; end if;
  if p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then raise exception 'Invalid pagination' using errcode = '22023'; end if;
  select count(*) into v_total from public.cpp_alumni_updates u
    where (p_user_id is null or u.user_id=p_user_id) and (u.hidden_at is null or v_admin);
  select coalesce(jsonb_agg(to_jsonb(x) order by x.created_at desc,x.id desc),'[]'::jsonb) into v_posts from (
    select u.id,u.user_id,u.body,u.work_url,u.created_at,u.updated_at,u.hidden_at,
      coalesce(nullif(s.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'名前未設定') as display_name,s.photo_url
    from public.cpp_alumni_updates u left join public.parari_social_profiles s on s.user_id=u.user_id
    left join public.profiles p on p.user_id=u.user_id
    where (p_user_id is null or u.user_id=p_user_id) and (u.hidden_at is null or v_admin)
    order by u.created_at desc,u.id desc limit p_limit offset p_offset
  ) x;
  return jsonb_build_object('posts',v_posts,'total',v_total);
end $$;


ALTER FUNCTION "public"."cpp_alumni_feed"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_message_activity"() RETURNS TABLE("messages_7d" bigint, "pairs_7d" bigint, "new_pairs_7d" bigint)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select
    (select count(*) from cpp_private.messages m where m.created_at >= now() - interval '7 days')::bigint,
    (select count(distinct m.thread_id) from cpp_private.messages m where m.created_at >= now() - interval '7 days')::bigint,
    (select count(*) from (
       select m.thread_id from cpp_private.messages m
       group by m.thread_id
       having min(m.created_at) >= now() - interval '7 days'
    ) v)::bigint
  where auth.uid() is not null
    and exists (
      select 1 from cpp_private.mode_users mu
      where mu.user_id=auth.uid() and mu.mode='admin'
    );
$$;


ALTER FUNCTION "public"."cpp_alumni_message_activity"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_moderate_update"("p_id" "uuid", "p_hidden" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  perform cpp_private.require_admin_mode();
  if p_hidden is null then raise exception 'Invalid visibility' using errcode='22023'; end if;
  update public.cpp_alumni_updates set hidden_at=case when p_hidden then clock_timestamp() end,
    hidden_by=case when p_hidden then auth.uid() end where id=p_id;
  if not found then raise exception '投稿が見つかりません。' using errcode='22023'; end if;
end $$;


ALTER FUNCTION "public"."cpp_alumni_moderate_update"("p_id" "uuid", "p_hidden" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_news"("p_manage" boolean DEFAULT false, "p_limit" integer DEFAULT 20, "p_offset" integer DEFAULT 0) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_items jsonb; v_total bigint;
begin
  if p_manage is true then perform cpp_private.require_admin_mode();
  elsif not cpp_private.alumni_can_read() then raise exception '同窓会への登録が必要です。' using errcode='42501'; end if;
  if p_manage is null or p_limit is null or p_limit < 1 or p_limit > 100 or p_offset is null or p_offset < 0 then raise exception 'Invalid pagination' using errcode='22023'; end if;
  select count(*) into v_total from public.cpp_alumni_announcements where p_manage or status='published';
  select coalesce(jsonb_agg(to_jsonb(x) order by x.is_important desc,x.published_at desc nulls last,x.created_at desc,x.id desc),'[]'::jsonb) into v_items from (
    select id,title,body,status,is_important,created_at,updated_at,published_at from public.cpp_alumni_announcements
    where p_manage or status='published'
    order by is_important desc,published_at desc nulls last,created_at desc,id desc limit p_limit offset p_offset
  ) x;
  return jsonb_build_object('items',v_items,'total',v_total);
end $$;


ALTER FUNCTION "public"."cpp_alumni_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_participation_status"() RETURNS TABLE("is_alumni" boolean, "choice" "text", "admitted" boolean, "is_operator" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 select exists(select 1 from public.cpp_alumni where user_id=auth.uid()),
 coalesce((select p.choice from cpp_private.alumni_participation p where p.user_id=auth.uid()),'alumni'),
 exists(select 1 from public.cpp_matching_context() c where c.organization_key='CPP-R'),
 exists(select 1 from cpp_private.mode_users where user_id=auth.uid())
 where auth.uid() is not null;
$$;


ALTER FUNCTION "public"."cpp_alumni_participation_status"() OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_alumni_participations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "participation_year" smallint NOT NULL,
    "participation_location" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_alumni_participations_location_check" CHECK ((("char_length"("btrim"("participation_location")) >= 1) AND ("char_length"("btrim"("participation_location")) <= 120))),
    CONSTRAINT "cpp_alumni_participations_sort_order_check" CHECK (("sort_order" >= 0)),
    CONSTRAINT "cpp_alumni_participations_year_check" CHECK ((("participation_year" >= 2005) AND ("participation_year" <= 2100)))
);


ALTER TABLE "public"."cpp_alumni_participations" OWNER TO "postgres";


COMMENT ON TABLE "public"."cpp_alumni_participations" IS 'All CPP participation years and locations for one alumni registration.';



CREATE OR REPLACE FUNCTION "public"."cpp_alumni_replace_participations"("p_participations" "jsonb") RETURNS SETOF "public"."cpp_alumni_participations"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_user_id uuid := (select auth.uid());
  v_item jsonb;
  v_year smallint;
  v_location text;
  v_sort_order integer := 0;
begin
  if v_user_id is null then
    raise exception 'Authentication required'
      using errcode = '42501';
  end if;

  if not exists (
    select 1
    from public.cpp_alumni
    where user_id = v_user_id
  ) then
    raise exception 'CPP alumni registration required'
      using errcode = '42501';
  end if;

  if p_participations is null
    or jsonb_typeof(p_participations) <> 'array'
    or jsonb_array_length(p_participations) < 1
    or jsonb_array_length(p_participations) > 50 then
    raise exception 'Participation history must contain 1 to 50 entries'
      using errcode = '22023';
  end if;

  delete from public.cpp_alumni_participations
  where user_id = v_user_id;

  for v_item in
    select value
    from jsonb_array_elements(p_participations)
  loop
    begin
      v_year := (v_item ->> 'participation_year')::smallint;
    exception
      when others then
        raise exception 'Invalid participation year'
          using errcode = '22023';
    end;

    v_location := btrim(coalesce(v_item ->> 'participation_location', ''));

    if v_year < 2005 or v_year > 2100 then
      raise exception 'Invalid participation year'
        using errcode = '22023';
    end if;

    if char_length(v_location) < 1 or char_length(v_location) > 120 then
      raise exception 'Invalid participation location'
        using errcode = '22023';
    end if;

    insert into public.cpp_alumni_participations (
      user_id,
      participation_year,
      participation_location,
      sort_order
    )
    values (
      v_user_id,
      v_year,
      v_location,
      v_sort_order
    );

    v_sort_order := v_sort_order + 1;
  end loop;

  return query
  select p.*
  from public.cpp_alumni_participations p
  where p.user_id = v_user_id
  order by p.sort_order, p.created_at;
end;
$$;


ALTER FUNCTION "public"."cpp_alumni_replace_participations"("p_participations" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_save_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean DEFAULT false, "p_id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_id uuid;
begin
  perform cpp_private.require_admin_mode();
  if p_title is null or char_length(btrim(p_title)) not between 1 and 120 or p_body is null or char_length(btrim(p_body)) not between 1 and 10000
    or p_status is null or p_status not in ('draft','published') or p_important is null then raise exception 'タイトル・本文・公開状態を確認してください。' using errcode='22023'; end if;
  if p_id is null then
    insert into public.cpp_alumni_announcements(title,body,status,is_important,created_by,published_at)
      values(btrim(p_title),btrim(p_body),p_status,p_important,auth.uid(),case when p_status='published' then clock_timestamp() end) returning id into v_id;
  else
    update public.cpp_alumni_announcements set title=btrim(p_title),body=btrim(p_body),status=p_status,is_important=p_important,
      updated_at=clock_timestamp(),published_at=case when p_status='published' then coalesce(published_at,clock_timestamp()) else published_at end
      where id=p_id returning id into v_id;
    if v_id is null then raise exception 'お知らせが見つかりません。' using errcode='22023'; end if;
  end if;
  return v_id;
end $$;


ALTER FUNCTION "public"."cpp_alumni_save_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_save_update"("p_body" "text", "p_work_url" "text" DEFAULT NULL::"text", "p_id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $_$
declare v_id uuid; v_body text := btrim(p_body); v_url text := nullif(btrim(p_work_url),'');
begin
  if not private.is_cpp_alumni_member(auth.uid()) then raise exception '同窓会への登録が必要です。' using errcode = '42501'; end if;
  if v_body is null or char_length(v_body) not between 1 and 200 then raise exception '近況は1〜200文字で入力してください。' using errcode = '22023'; end if;
  if v_url is not null and (char_length(v_url)>2048 or v_url !~ '^https://(www\.)?parari\.app/[^[:space:]\\]+$') then
    raise exception 'PARARIの作品URL（https://www.parari.app/…）を入力してください。' using errcode = '22023';
  end if;
  if p_id is null then
    insert into public.cpp_alumni_updates(user_id,body,work_url) values(auth.uid(),v_body,v_url) returning id into v_id;
  else
    update public.cpp_alumni_updates set body=v_body,work_url=v_url,updated_at=clock_timestamp()
      where id=p_id and user_id=auth.uid() returning id into v_id;
    if v_id is null then raise exception '自分の投稿だけを編集できます。' using errcode = '42501'; end if;
  end if;
  return v_id;
end $_$;


ALTER FUNCTION "public"."cpp_alumni_save_update"("p_body" "text", "p_work_url" "text", "p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_alumni_test_account"() RETURNS "uuid"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 perform cpp_private.require_admin_mode();
 return (select test_user_id from cpp_private.alumni_test_accounts where operator_user_id=auth.uid());
end $$;


ALTER FUNCTION "public"."cpp_alumni_test_account"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_begin_researcher_registration"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=auth.uid();
begin
 if me is null then raise exception 'ログインしてください。' using errcode='42501'; end if;
 if exists(select 1 from cpp_private.mode_users where user_id=me) then return; end if;
 if exists(select 1 from public.membership_members mm join public.memberships m on m.id=mm.membership_id join public.membership_organizations o on o.id=mm.organization_id where mm.user_id=me and m.name='CPP' and m.membership_mode='matching' and o.organization_key='CPP-C') then raise exception '企業会員の参加設定は個別にお問い合わせください。'; end if;
 if exists(select 1 from public.cpp_alumni where user_id=me) then perform public.cpp_set_alumni_participation('researcher');
 else perform cpp_private.sync_researcher_membership(me); end if;
end $$;


ALTER FUNCTION "public"."cpp_begin_researcher_registration"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_can_access_company"("p_company_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists (
    select 1
    from public.cpp_companies c
    where c.id = p_company_id
      and c.created_by_user_id = p_user_id
  )
  or exists (
    select 1
    from public.cpp_company_members m
    where m.company_id = p_company_id
      and m.user_id = p_user_id
      and (
        m.role <> 'consultant'
        or public.cpp_is_active_consultant_company(p_company_id, p_user_id)
      )
  );
$$;


ALTER FUNCTION "public"."cpp_can_access_company"("p_company_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_can_edit_company"("p_company_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists (
    select 1
    from public.cpp_companies c
    where c.id = p_company_id
      and c.created_by_user_id = p_user_id
  )
  or exists (
    select 1
    from public.cpp_company_members m
    where m.company_id = p_company_id
      and m.user_id = p_user_id
      and (
        m.role in ('owner', 'editor')
        or (
          m.role = 'consultant'
          and public.cpp_is_active_consultant_company(p_company_id, p_user_id)
        )
      )
  );
$$;


ALTER FUNCTION "public"."cpp_can_edit_company"("p_company_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_can_join_live_topic"("p_topic" "text", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select
    p_topic like 'cpp-live:%'
    and exists (
      select 1
      from public.membership_members mm
      join public.memberships m on m.id = mm.membership_id
      where mm.user_id = p_user_id
        and mm.status = 'active'
        and m.name = 'CPP'
        and m.membership_mode = 'matching'
        and mm.membership_id::text = substring(p_topic from 10)
    );
$$;


ALTER FUNCTION "public"."cpp_can_join_live_topic"("p_topic" "text", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_check_company_registration_code"("p_code" "text") RETURNS TABLE("is_valid" boolean, "company_name_hint" "text", "expires_at" timestamp with time zone)
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
  with normalized as (
    select upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g')) as value
  )
  select
    true,
    i.company_name_hint,
    i.expires_at
  from public.cpp_company_registration_invites i, normalized n
  where i.code_hash = encode(digest(n.value, 'sha256'), 'hex')
    and i.used_at is null
    and i.revoked_at is null
    and i.expires_at > now()
  limit 1;
$$;


ALTER FUNCTION "public"."cpp_check_company_registration_code"("p_code" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_compact_research_summary_slots"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
begin
  set constraints cpp_research_summaries_user_id_slot_key deferred;

  with ranked as (
    select id, row_number() over (order by slot, created_at, id)::smallint as new_slot
    from public.cpp_research_summaries
    where user_id = old.user_id
  )
  update public.cpp_research_summaries s
  set slot = ranked.new_slot,
      updated_at = now()
  from ranked
  where s.id = ranked.id
    and s.slot is distinct from ranked.new_slot;

  return old;
end;
$$;


ALTER FUNCTION "public"."cpp_compact_research_summary_slots"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_company_page_sections_set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


ALTER FUNCTION "public"."cpp_company_page_sections_set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_create_company_consultant_invite"("p_company_id" "uuid", "p_access_days" integer DEFAULT 14) RETURNS TABLE("token" "uuid", "expires_at" timestamp with time zone, "access_days" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_uid uuid := auth.uid();
  v_invite public.cpp_company_consultant_invites%rowtype;
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;
  if not public.cpp_is_company_owner(p_company_id, v_uid) then
    raise exception 'company owner access required';
  end if;
  if p_access_days < 1 or p_access_days > 90 then
    raise exception 'access_days must be between 1 and 90';
  end if;

  insert into public.cpp_company_consultant_invites(
    company_id, created_by_user_id, access_days
  ) values (
    p_company_id, v_uid, p_access_days
  )
  returning * into v_invite;

  return query select v_invite.token, v_invite.expires_at, v_invite.access_days;
end;
$$;


ALTER FUNCTION "public"."cpp_create_company_consultant_invite"("p_company_id" "uuid", "p_access_days" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_create_company_registration_code"("p_company_name_hint" "text" DEFAULT NULL::"text", "p_valid_days" integer DEFAULT 30, "p_note" "text" DEFAULT NULL::"text") RETURNS TABLE("invite_id" "uuid", "registration_code" "text", "expires_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
declare
  v_user_id uuid := auth.uid();
  v_random text;
  v_normalized text;
  v_display text;
  v_invite_id uuid;
  v_expires_at timestamptz;
begin
  if v_user_id is null or not public.cpp_is_staff(v_user_id) then
    raise exception 'CPP staff access required';
  end if;

  if p_valid_days is null or p_valid_days < 1 or p_valid_days > 365 then
    raise exception 'valid days must be between 1 and 365';
  end if;

  loop
    v_random := upper(substr(encode(gen_random_bytes(6), 'hex'), 1, 8));
    v_normalized := 'CPP' || v_random;
    v_display := 'CPP-' || substr(v_random, 1, 4) || '-' || substr(v_random, 5, 4);
    v_expires_at := now() + make_interval(days => p_valid_days);

    begin
      insert into public.cpp_company_registration_invites (
        code_hash,
        code_last4,
        company_name_hint,
        note,
        created_by_user_id,
        expires_at
      ) values (
        encode(digest(v_normalized, 'sha256'), 'hex'),
        right(v_random, 4),
        nullif(trim(p_company_name_hint), ''),
        nullif(trim(p_note), ''),
        v_user_id,
        v_expires_at
      )
      returning id into v_invite_id;
      exit;
    exception when unique_violation then
      null;
    end;
  end loop;

  return query select v_invite_id, v_display, v_expires_at;
end;
$$;


ALTER FUNCTION "public"."cpp_create_company_registration_code"("p_company_name_hint" "text", "p_valid_days" integer, "p_note" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_guard_company_consultant_update"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    return new;
  end if;

  if exists (
    select 1
    from public.cpp_company_members m
    where m.company_id = old.id
      and m.user_id = v_uid
      and m.role = 'consultant'
      and (m.access_expires_at is null or m.access_expires_at > now())
  ) then
    if new.visibility is distinct from old.visibility then
      raise exception 'consultants cannot change publication status';
    end if;
    if new.created_by_user_id is distinct from old.created_by_user_id then
      raise exception 'consultants cannot change company ownership';
    end if;
    if new.slug is distinct from old.slug then
      raise exception 'consultants cannot change company slug';
    end if;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."cpp_guard_company_consultant_update"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_is_active_consultant_company"("p_company_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists (
    select 1
    from public.cpp_company_members m
    join public.cpp_consultant_active_company a
      on a.user_id = m.user_id
     and a.company_id = m.company_id
    where m.company_id = p_company_id
      and m.user_id = p_user_id
      and m.role = 'consultant'
      and (m.access_expires_at is null or m.access_expires_at > now())
  );
$$;


ALTER FUNCTION "public"."cpp_is_active_consultant_company"("p_company_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_is_company_creator"("p_company_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists (
    select 1
    from public.cpp_companies c
    where c.id = p_company_id
      and c.created_by_user_id = p_user_id
  );
$$;


ALTER FUNCTION "public"."cpp_is_company_creator"("p_company_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_is_company_owner"("p_company_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists (
    select 1
    from public.cpp_companies c
    where c.id = p_company_id
      and c.created_by_user_id = p_user_id
  )
  or exists (
    select 1
    from public.cpp_company_members m
    where m.company_id = p_company_id
      and m.user_id = p_user_id
      and m.role = 'owner'
  );
$$;


ALTER FUNCTION "public"."cpp_is_company_owner"("p_company_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_is_staff"("p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists (
    select 1
    from public.parari_superusers su
    where su.user_id = p_user_id
      and su.is_active = true
  ) or exists (
    select 1
    from public.cpp_staff_users s
    where s.user_id = p_user_id
      and s.is_active = true
  );
$$;


ALTER FUNCTION "public"."cpp_is_staff"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_list_company_consultants"("p_company_id" "uuid") RETURNS TABLE("user_id" "uuid", "display_name" "text", "access_expires_at" timestamp with time zone, "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select
    m.user_id,
    coalesce(p.display_name, 'CPP COMPANY SUPPORTER') as display_name,
    m.access_expires_at,
    m.created_at
  from public.cpp_company_members m
  left join public.profiles p on p.user_id = m.user_id
  where m.company_id = p_company_id
    and m.role = 'consultant'
    and public.cpp_is_company_owner(p_company_id, auth.uid())
  order by m.created_at desc;
$$;


ALTER FUNCTION "public"."cpp_list_company_consultants"("p_company_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_list_company_registration_codes"() RETURNS TABLE("invite_id" "uuid", "code_last4" "text", "company_name_hint" "text", "note" "text", "created_at" timestamp with time zone, "expires_at" timestamp with time zone, "used_at" timestamp with time zone, "revoked_at" timestamp with time zone, "used_by_user_id" "uuid", "company_id" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if auth.uid() is null or not public.cpp_is_staff(auth.uid()) then
    raise exception 'CPP staff access required';
  end if;

  return query
  select
    i.id,
    i.code_last4,
    i.company_name_hint,
    i.note,
    i.created_at,
    i.expires_at,
    i.used_at,
    i.revoked_at,
    i.used_by_user_id,
    i.company_id
  from public.cpp_company_registration_invites i
  order by i.created_at desc;
end;
$$;


ALTER FUNCTION "public"."cpp_list_company_registration_codes"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_list_my_consultant_companies"() RETURNS TABLE("company_id" "uuid", "company_name" "text", "tagline" "text", "access_expires_at" timestamp with time zone, "is_active" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select
    c.id,
    c.name,
    c.tagline,
    m.access_expires_at,
    exists (
      select 1 from public.cpp_consultant_active_company a
      where a.user_id = auth.uid()
        and a.company_id = c.id
    ) as is_active
  from public.cpp_company_members m
  join public.cpp_companies c on c.id = m.company_id
  where m.user_id = auth.uid()
    and m.role = 'consultant'
    and (m.access_expires_at is null or m.access_expires_at > now())
  order by m.created_at desc;
$$;


ALTER FUNCTION "public"."cpp_list_my_consultant_companies"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_acknowledge_knock"("p_request_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;

  update public.matching_conversation_requests
  set status = 'cancelled', responded_at = now()
  where id = p_request_id
    and target_user_id = auth.uid()
    and status = 'pending'
    and request_kind = 'knock';

  if not found then raise exception 'Knock not found'; end if;
end;
$$;


ALTER FUNCTION "public"."cpp_live_acknowledge_knock"("p_request_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_active_threads"() RETURNS TABLE("thread_id" "uuid", "other_user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "organization_key" "text", "last_message_at" timestamp with time zone, "last_message_body" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (
    select mm.membership_id
    from public.membership_members mm
    join public.memberships m on m.id = mm.membership_id
    where mm.user_id = auth.uid()
      and mm.status = 'active'
      and m.name = 'CPP'
      and m.membership_mode = 'matching'
    order by mm.created_at desc
    limit 1
  ), threads as (
    select mt.*,
      case when mt.user_a_id = auth.uid() then mt.user_b_id else mt.user_a_id end as other_user_id
    from public.message_threads mt
    join public.message_thread_contexts c on c.thread_id = mt.id
    join mine m on m.membership_id = c.context_id
    where c.context_type = 'membership'
      and c.relationship_type = 'matching_live_direct'
      and c.status = 'active'
      and (mt.user_a_id = auth.uid() or mt.user_b_id = auth.uid())
  )
  select
    threads.id,
    threads.other_user_id,
    coalesce(nullif(sp.display_name,''), nullif(p.display_name,''), nullif(p.username,''), 'PARARI USER'),
    coalesce(sp.photo_url, p.avatar_url),
    sp.affiliation,
    sp.role_title,
    org.organization_key,
    threads.last_message_at,
    threads.last_message_body
  from threads
  join mine m on true
  join public.membership_members mm on mm.membership_id = m.membership_id and mm.user_id = threads.other_user_id and mm.status = 'active'
  left join public.membership_organizations org on org.id = mm.organization_id
  left join public.parari_social_profiles sp on sp.user_id = threads.other_user_id
  left join public.profiles p on p.user_id = threads.other_user_id
  order by coalesce(threads.last_message_at, threads.updated_at) desc;
$$;


ALTER FUNCTION "public"."cpp_live_active_threads"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_active_threads_timed"() RETURNS TABLE("thread_id" "uuid", "other_user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "organization_key" "text", "last_message_at" timestamp with time zone, "last_message_body" "text", "session_started_at" timestamp with time zone, "session_expires_at" timestamp with time zone, "extension_count" integer, "live_owner_user_id" "uuid", "live_mode" "text", "waiting_count" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (select public.cpp_live_my_membership_id() membership_id), threads as (
    select mt.*,c.session_started_at,c.session_expires_at,c.extension_count,c.live_owner_user_id,c.live_mode,case when mt.user_a_id=auth.uid() then mt.user_b_id else mt.user_a_id end other_user_id,c.context_id
    from public.message_threads mt join public.message_thread_contexts c on c.thread_id=mt.id join mine m on m.membership_id=c.context_id
    where c.context_type='membership' and c.relationship_type='matching_live_direct' and c.status='active' and (c.session_expires_at is null or c.session_expires_at>now()) and (mt.user_a_id=auth.uid() or mt.user_b_id=auth.uid())
  )
  select t.id,t.other_user_id,coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER'),coalesce(sp.photo_url,p.avatar_url),sp.affiliation,sp.role_title,org.organization_key,t.last_message_at,t.last_message_body,t.session_started_at,t.session_expires_at,t.extension_count,t.live_owner_user_id,t.live_mode,
    (select count(*)::int from public.live_open_talk_queue q where q.membership_id=t.context_id and q.host_user_id=auth.uid() and q.status='waiting')
  from threads t join public.membership_members mm on mm.membership_id=t.context_id and mm.user_id=t.other_user_id and mm.status='active'
  left join public.membership_organizations org on org.id=mm.organization_id left join public.parari_social_profiles sp on sp.user_id=t.other_user_id left join public.profiles p on p.user_id=t.other_user_id
  order by coalesce(t.last_message_at,t.updated_at) desc;
$$;


ALTER FUNCTION "public"."cpp_live_active_threads_timed"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_cancel_conversation_request"("p_request_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  update public.matching_conversation_requests
  set status = 'cancelled', responded_at = now()
  where id = p_request_id
    and requester_user_id = auth.uid()
    and status = 'pending';
end;
$$;


ALTER FUNCTION "public"."cpp_live_cancel_conversation_request"("p_request_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_cancel_open_talk"("p_queue_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  update public.live_open_talk_queue set status='cancelled',resolved_at=now()
  where id=p_queue_id and requester_user_id=auth.uid() and status='waiting';
end;
$$;


ALTER FUNCTION "public"."cpp_live_cancel_open_talk"("p_queue_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_cancel_person_queue"("p_queue_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_host uuid;
begin
  select host_user_id into v_host from public.live_open_talk_queue
  where id=p_queue_id and requester_user_id=auth.uid() and status in ('waiting','waitlist');
  update public.live_open_talk_queue set status='cancelled',resolved_at=now()
  where id=p_queue_id and requester_user_id=auth.uid() and status in ('waiting','waitlist');
  if v_host is not null then perform public.cpp_live_rebalance_person_queue(v_host); end if;
end;
$$;


ALTER FUNCTION "public"."cpp_live_cancel_person_queue"("p_queue_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_conversation_map"() RETURNS TABLE("conversation_id" "uuid", "conversation_kind" "text", "conversation_mode" "text", "owner_user_id" "uuid", "participant_ids" "uuid"[], "session_expires_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (select public.cpp_live_my_membership_id() membership_id), direct as (
    select mt.id,'direct'::text,'private'::text,c.live_owner_user_id,array[mt.user_a_id,mt.user_b_id]::uuid[],c.session_expires_at
    from public.message_thread_contexts c join public.message_threads mt on mt.id=c.thread_id join mine m on m.membership_id=c.context_id
    where c.context_type='membership' and c.relationship_type='matching_live_direct' and c.status='active' and (c.session_expires_at is null or c.session_expires_at>now())
  ), rooms as (
    select r.id,'room'::text,case when r.access_mode='open' then 'open' else 'private' end,r.created_by,array_agg(rm.user_id order by rm.invited_at,rm.user_id)::uuid[],null::timestamptz
    from public.live_rooms r join mine m on m.membership_id=r.membership_id join public.live_room_members rm on rm.room_id=r.id and rm.status='active'
    where r.status='active' group by r.id,r.access_mode,r.created_by having count(*)>=2
  ) select * from direct union all select * from rooms;
$$;


ALTER FUNCTION "public"."cpp_live_conversation_map"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_create_development_event"() RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE result uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (
   SELECT 1 FROM cpp_private.mode_users u
   WHERE u.user_id=auth.uid() AND u.mode='admin'
 ) THEN RAISE EXCEPTION '管理者モードが必要です' USING errcode='42501'; END IF;
 INSERT INTO public.cpp_live_events(
   title,starts_at,ends_at,source_timezone,audience,status,created_by,is_development
 ) VALUES (
   'CPP LIVE 開発用テスト',now()-interval '1 minute',now()+interval '60 minutes',
   'Asia/Tokyo',ARRAY['researcher','company','alumni']::text[],'scheduled',auth.uid(),true
 ) RETURNING id INTO result;
 RETURN result;
END;
$$;


ALTER FUNCTION "public"."cpp_live_create_development_event"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_create_event"("p_title" "text", "p_starts_at" timestamp with time zone, "p_ends_at" timestamp with time zone, "p_audience" "text"[], "p_timezone" "text" DEFAULT 'Asia/Tokyo'::"text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE v_id uuid;
BEGIN
 IF auth.uid() IS NULL OR NOT EXISTS (
   SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=auth.uid() AND u.mode='admin'
 ) THEN RAISE EXCEPTION '管理者モードが必要です' USING errcode='42501'; END IF;
 IF p_starts_at IS NULL OR p_ends_at IS NULL
   OR p_ends_at <= p_starts_at OR p_ends_at > p_starts_at + interval '12 hours'
   OR p_starts_at < now()-interval '1 minute' THEN
     RAISE EXCEPTION '開催日時が正しくありません';
 END IF;
 IF p_audience IS NULL OR cardinality(p_audience) NOT BETWEEN 1 AND 3
   OR NOT p_audience <@ ARRAY['alumni','researcher','company']::text[] THEN
     RAISE EXCEPTION '参加対象が正しくありません';
 END IF;
 IF p_timezone IS NULL OR NOT EXISTS (
   SELECT 1 FROM pg_catalog.pg_timezone_names WHERE name=p_timezone
 ) THEN RAISE EXCEPTION 'タイムゾーンが正しくありません'; END IF;
 INSERT INTO public.cpp_live_events(title,starts_at,ends_at,audience,source_timezone,created_by)
 VALUES (trim(p_title),p_starts_at,p_ends_at,p_audience,p_timezone,auth.uid())
 RETURNING id INTO v_id;
 RETURN v_id;
END $$;


ALTER FUNCTION "public"."cpp_live_create_event"("p_title" "text", "p_starts_at" timestamp with time zone, "p_ends_at" timestamp with time zone, "p_audience" "text"[], "p_timezone" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_create_group_room"("p_member_ids" "uuid"[]) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_room_id uuid; v_targets uuid[];
begin
  select mm.membership_id into v_membership_id
  from public.membership_members mm join public.memberships m on m.id=mm.membership_id
  where mm.user_id=auth.uid() and mm.status='active' and m.name='CPP' and m.membership_mode='matching'
  order by mm.created_at desc limit 1;
  if v_membership_id is null then raise exception 'CPP membership required'; end if;
  if public.cpp_live_is_user_busy(v_membership_id,auth.uid()) then raise exception 'Finish your current conversation first'; end if;
  select array_agg(distinct x) into v_targets from unnest(coalesce(p_member_ids,'{}'::uuid[])) x where x<>auth.uid();
  if coalesce(cardinality(v_targets),0)<2 then raise exception 'Choose at least two other members'; end if;
  if exists(select 1 from unnest(v_targets) x where not exists(select 1 from public.membership_members mm where mm.membership_id=v_membership_id and mm.user_id=x and mm.status='active')) then raise exception 'One or more users are not active CPP members'; end if;
  insert into public.live_rooms(membership_id,created_by,room_type,status) values(v_membership_id,auth.uid(),'group','active') returning id into v_room_id;
  insert into public.live_room_members(room_id,user_id,role,status,responded_at) values(v_room_id,auth.uid(),'host','active',now());
  insert into public.live_room_members(room_id,user_id,role,status)
  select v_room_id,x,'member','invited' from unnest(v_targets) x;
  return v_room_id;
end;
$$;


ALTER FUNCTION "public"."cpp_live_create_group_room"("p_member_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_end_conversation"("p_thread_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_me uuid := auth.uid();
  v_context_id uuid;
  v_status text;
begin
  if v_me is null then
    raise exception 'Authentication required';
  end if;

  select c.id, c.status into v_context_id, v_status
  from public.message_threads mt
  join public.message_thread_contexts c on c.thread_id = mt.id
  join public.memberships m on m.id = c.context_id
  join public.membership_members mm
    on mm.membership_id = m.id
   and mm.user_id = v_me
   and mm.status = 'active'
  where mt.id = p_thread_id
    and (mt.user_a_id = v_me or mt.user_b_id = v_me)
    and c.context_type = 'membership'
    and c.relationship_type = 'matching_live_direct'
    and m.name = 'CPP'
    and m.membership_mode = 'matching'
  limit 1;

  if v_context_id is null then
    raise exception 'CPP LIVE conversation not found';
  end if;

  if v_status = 'active' then
    update public.message_thread_contexts c
    set status = 'ended',
        ended_at = now()
    where c.id = v_context_id;
  end if;
end;
$$;


ALTER FUNCTION "public"."cpp_live_end_conversation"("p_thread_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_enter"("p_minutes" integer DEFAULT 60) RETURNS TABLE("live_until" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_minutes integer:=greatest(10,least(coalesce(p_minutes,60),240)); v_until timestamptz;
begin
 IF NOT cpp_private.cpp_live_gate_open(auth.uid()) THEN RAISE EXCEPTION 'LIVEは開催時間外です' USING errcode='42501'; END IF;
  v_membership_id:=public.cpp_live_my_membership_id(); if v_membership_id is null then raise exception 'CPP membership required'; end if;
  v_until:=now()+make_interval(mins=>v_minutes);
  insert into public.live_member_preferences(membership_id,user_id,availability,open_talk,live_entered_at,live_until,last_seen_at,is_live,updated_at)
  values(v_membership_id,auth.uid(),'available',false,now(),v_until,now(),true,now())
  on conflict(membership_id,user_id) do update set availability='available',live_entered_at=now(),live_until=v_until,last_seen_at=now(),is_live=true,open_talk=false,updated_at=now();
  return query select v_until;
end; $$;


ALTER FUNCTION "public"."cpp_live_enter"("p_minutes" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_enter_as"("p_minutes" integer DEFAULT 60, "p_availability" "text" DEFAULT 'available'::"text") RETURNS TABLE("live_until" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_membership_id uuid;
  v_minutes integer:=greatest(10,least(coalesce(p_minutes,60),240));
  v_until timestamptz;
begin
 IF NOT cpp_private.cpp_live_gate_open(auth.uid()) THEN RAISE EXCEPTION 'LIVEは開催時間外です' USING errcode='42501'; END IF;
  if coalesce(p_availability,'available') <> 'available' then
    raise exception 'LIVE entry starts as available';
  end if;

  v_membership_id:=public.cpp_live_my_membership_id();
  if v_membership_id is null then raise exception 'CPP membership required'; end if;

  v_until:=now()+make_interval(mins=>v_minutes);
  insert into public.live_member_preferences(
    membership_id,user_id,availability,open_talk,live_entered_at,live_until,last_seen_at,is_live,updated_at
  ) values(
    v_membership_id,auth.uid(),'available',false,now(),v_until,now(),true,now()
  )
  on conflict(membership_id,user_id)
  do update set availability='available',live_entered_at=now(),live_until=v_until,last_seen_at=now(),is_live=true,open_talk=false,updated_at=now();

  return query select v_until;
end;
$$;


ALTER FUNCTION "public"."cpp_live_enter_as"("p_minutes" integer, "p_availability" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_access"("p_event_id" "uuid") RETURNS TABLE("id" "uuid", "title" "text", "starts_at" timestamp with time zone, "ends_at" timestamp with time zone, "source_timezone" "text", "audience" "text"[], "can_enter" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 WITH user_role AS (
   SELECT
     EXISTS(SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=auth.uid() AND u.mode='admin') AS admin,
     EXISTS(SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=auth.uid()) AS alumni,
     EXISTS(SELECT 1 FROM public.cpp_matching_context() c WHERE c.organization_key='CPP-R') AS researcher,
     EXISTS(SELECT 1 FROM public.cpp_matching_context() c WHERE c.organization_key='CPP-C') AS company
 )
 SELECT e.id,e.title,e.starts_at,e.ends_at,e.source_timezone,e.audience,
        (now()>=e.starts_at AND now()<e.ends_at AND
          (r.admin OR
           (e.is_development AND (r.alumni OR r.researcher OR r.company)) OR
           (NOT e.is_development AND
             (('alumni'=ANY(e.audience) AND r.alumni)
              OR (NOT r.alumni AND
                 (('researcher'=ANY(e.audience) AND r.researcher)
                  OR ('company'=ANY(e.audience) AND r.company))))))
        ) AS can_enter
 FROM public.cpp_live_events e CROSS JOIN user_role r
 WHERE e.id=p_event_id AND e.status='scheduled' AND auth.uid() IS NOT NULL
   AND (NOT e.is_development OR r.admin OR r.alumni OR r.researcher OR r.company);
$$;


ALTER FUNCTION "public"."cpp_live_event_access"("p_event_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_chat"("p_call_id" "uuid") RETURNS TABLE("sender_id" "uuid", "body" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT m.sender_id,m.body,m.created_at FROM public.cpp_live_event_messages m
 JOIN public.cpp_live_event_calls c ON c.id=m.call_id
 WHERE m.call_id=p_call_id AND auth.uid() IN (c.requester_id,c.invited_id)
 AND cpp_private.live_event_can_enter(c.event_id,auth.uid())
 ORDER BY m.created_at,m.id LIMIT 200;
$$;


ALTER FUNCTION "public"."cpp_live_event_chat"("p_call_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_end_call"("p_call_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE c public.cpp_live_event_calls%rowtype;
BEGIN
 SELECT * INTO c FROM public.cpp_live_event_calls WHERE id=p_call_id FOR UPDATE;
 IF NOT FOUND OR auth.uid() IS NULL OR auth.uid() NOT IN (c.requester_id,c.invited_id)
 THEN RAISE EXCEPTION 'Not permitted' USING errcode='42501'; END IF;
 IF c.status='active' THEN
   UPDATE public.cpp_live_event_calls SET status='ended',ends_at=least(ends_at,now())
   WHERE id=p_call_id;
 END IF;
END $$;


ALTER FUNCTION "public"."cpp_live_event_end_call"("p_call_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_join"("p_event_id" "uuid", "p_active" boolean DEFAULT true) RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
 IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Login required' USING errcode='42501'; END IF;
 IF NOT p_active THEN
   DELETE FROM public.cpp_live_event_attendees WHERE event_id=p_event_id AND user_id=auth.uid();
   RETURN false;
 END IF;
 IF NOT cpp_private.live_event_can_enter(p_event_id,auth.uid()) THEN
   RAISE EXCEPTION 'LIVEに参加できません' USING errcode='42501';
 END IF;
 INSERT INTO public.cpp_live_event_attendees(event_id,user_id)
 VALUES(p_event_id,auth.uid())
 ON CONFLICT(event_id,user_id) DO UPDATE SET last_seen_at=now();
 RETURN true;
END $$;


ALTER FUNCTION "public"."cpp_live_event_join"("p_event_id" "uuid", "p_active" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_my_calls"("p_event_id" "uuid") RETURNS TABLE("id" "uuid", "requester_id" "uuid", "invited_id" "uuid", "status" "text", "created_at" timestamp with time zone, "ends_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT c.id,c.requester_id,c.invited_id,
 CASE WHEN c.status='active' AND c.ends_at<=now() THEN 'ended'
      WHEN c.status='pending' AND c.created_at<now()-interval '2 minutes' THEN 'ended'
      ELSE c.status END,c.created_at,c.ends_at
 FROM public.cpp_live_event_calls c WHERE c.event_id=p_event_id
 AND auth.uid() IN (c.requester_id,c.invited_id)
 AND cpp_private.live_event_can_enter(p_event_id,auth.uid())
 AND c.created_at>now()-interval '1 day'
 ORDER BY c.created_at DESC LIMIT 20;
$$;


ALTER FUNCTION "public"."cpp_live_event_my_calls"("p_event_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_namecard"("p_event_id" "uuid", "p_user_id" "uuid") RETURNS TABLE("display_name" "text", "photo_url" "text", "live_role" "text", "affiliation" "text", "role_title" "text", "topics" "text"[], "intro" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT coalesce(nullif(s.display_name,''),nullif(p.display_name,''),'CPP参加者')::text,
        coalesce(s.photo_url,p.avatar_url),
        CASE WHEN EXISTS(SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=p_user_id AND u.mode='admin') THEN 'admin'
             WHEN EXISTS(SELECT 1 FROM public.cpp_alumni al WHERE al.user_id=p_user_id) THEN 'alumni'
             WHEN EXISTS(SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=p_user_id AND u.mode='company') THEN 'company'
             ELSE 'researcher' END::text,
        s.affiliation,s.role_title,s.topics,s.intro
 FROM public.cpp_live_event_attendees target
 LEFT JOIN public.parari_social_profiles s ON s.user_id=target.user_id
 LEFT JOIN public.profiles p ON p.user_id=target.user_id
 WHERE target.event_id=p_event_id AND target.user_id=p_user_id
 AND cpp_private.live_event_can_enter(p_event_id,auth.uid())
 AND EXISTS (SELECT 1 FROM public.cpp_live_event_attendees me
   WHERE me.event_id=p_event_id AND me.user_id=auth.uid()
   AND me.last_seen_at>now()-interval '90 seconds')
 LIMIT 1;
$$;


ALTER FUNCTION "public"."cpp_live_event_namecard"("p_event_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_request"("p_event_id" "uuid", "p_target_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE v_id uuid;
BEGIN
 IF NOT cpp_private.live_event_can_enter(p_event_id,auth.uid()) OR auth.uid()=p_target_id OR p_target_id IS NULL
 THEN RAISE EXCEPTION 'Not permitted' USING errcode='42501'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.cpp_live_event_attendees a
   WHERE a.event_id=p_event_id AND a.user_id=auth.uid() AND a.last_seen_at>now()-interval '90 seconds')
 OR NOT EXISTS(SELECT 1 FROM public.cpp_live_event_attendees a
   WHERE a.event_id=p_event_id AND a.user_id=p_target_id AND a.last_seen_at>now()-interval '90 seconds')
 THEN RAISE EXCEPTION 'Both users must be present' USING errcode='42501'; END IF;
 IF EXISTS(SELECT 1 FROM public.cpp_live_event_calls c WHERE c.event_id=p_event_id
   AND c.status IN ('pending','active') AND (auth.uid() IN (c.requester_id,c.invited_id)
          OR p_target_id IN (c.requester_id,c.invited_id))
   AND (c.status='pending' AND c.created_at>now()-interval '2 minutes'
     OR c.status='active' AND c.ends_at>now()))
 THEN RAISE EXCEPTION 'There is already a pending/active conversation'; END IF;
 INSERT INTO public.cpp_live_event_calls(event_id,requester_id,invited_id)
 VALUES(p_event_id,auth.uid(),p_target_id) RETURNING id INTO v_id;
 RETURN v_id;
END $$;


ALTER FUNCTION "public"."cpp_live_event_request"("p_event_id" "uuid", "p_target_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_respond"("p_call_id" "uuid", "p_accept" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE c public.cpp_live_event_calls%rowtype; v_ends timestamptz;
BEGIN
 SELECT * INTO c FROM public.cpp_live_event_calls WHERE id=p_call_id FOR UPDATE;
 IF NOT FOUND OR c.invited_id<>auth.uid() OR c.status<>'pending'
    OR c.created_at<now()-interval '2 minutes'
    OR NOT cpp_private.live_event_can_enter(c.event_id,auth.uid())
 THEN RAISE EXCEPTION 'Request is no longer available' USING errcode='42501'; END IF;
 IF NOT p_accept THEN
   UPDATE public.cpp_live_event_calls SET status='declined' WHERE id=p_call_id;
   RETURN;
 END IF;
 IF NOT EXISTS(SELECT 1 FROM public.cpp_live_event_attendees a
   WHERE a.event_id=c.event_id AND a.user_id=c.requester_id AND a.last_seen_at>now()-interval '90 seconds')
 THEN RAISE EXCEPTION 'Requester left LIVE'; END IF;
 SELECT least(now()+interval '10 minutes',e.ends_at) INTO v_ends
 FROM public.cpp_live_events e WHERE e.id=c.event_id;
 UPDATE public.cpp_live_event_calls SET status='active',started_at=now(),ends_at=v_ends WHERE id=p_call_id;
END $$;


ALTER FUNCTION "public"."cpp_live_event_respond"("p_call_id" "uuid", "p_accept" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_roster"("p_event_id" "uuid") RETURNS TABLE("user_id" "uuid", "display_name" "text", "photo_url" "text", "live_role" "text", "is_me" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT a.user_id,
 coalesce(nullif(s.display_name,''),nullif(p.display_name,''),'CPP参加者')::text,
 coalesce(s.photo_url,p.avatar_url),
 CASE WHEN EXISTS(SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=a.user_id AND u.mode='admin') THEN 'admin'
      WHEN EXISTS(SELECT 1 FROM public.cpp_alumni al WHERE al.user_id=a.user_id) THEN 'alumni'
      WHEN EXISTS(SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=a.user_id AND u.mode='company') THEN 'company'
      WHEN EXISTS(
        SELECT 1 FROM public.membership_members mm
        JOIN public.membership_organizations org ON org.id=mm.organization_id
        WHERE mm.user_id=a.user_id AND mm.status='active' AND org.organization_key='CPP-C'
      ) THEN 'company'
      ELSE 'researcher' END::text,
 (a.user_id=auth.uid())
 FROM public.cpp_live_event_attendees a
 LEFT JOIN public.parari_social_profiles s ON s.user_id=a.user_id
 LEFT JOIN public.profiles p ON p.user_id=a.user_id
 WHERE a.event_id=p_event_id AND a.last_seen_at>now()-interval '90 seconds'
   AND cpp_private.live_event_can_enter(p_event_id,auth.uid())
 ORDER BY a.joined_at,a.user_id;
$$;


ALTER FUNCTION "public"."cpp_live_event_roster"("p_event_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_event_send"("p_call_id" "uuid", "p_body" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
DECLARE c public.cpp_live_event_calls%rowtype; v_id uuid;
BEGIN
 SELECT * INTO c FROM public.cpp_live_event_calls WHERE id=p_call_id;
 IF NOT FOUND OR auth.uid() NOT IN (c.requester_id,c.invited_id)
  OR c.status<>'active' OR c.ends_at<=now()
  OR NOT cpp_private.live_event_can_enter(c.event_id,auth.uid())
 THEN RAISE EXCEPTION 'Conversation ended or access denied' USING errcode='42501'; END IF;
 INSERT INTO public.cpp_live_event_messages(call_id,sender_id,body)
 VALUES(p_call_id,auth.uid(),trim(p_body)) RETURNING id INTO v_id;
 RETURN v_id;
END $$;


ALTER FUNCTION "public"."cpp_live_event_send"("p_call_id" "uuid", "p_body" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_extend_conversation"("p_thread_id" "uuid") RETURNS timestamp with time zone
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_me uuid:=auth.uid(); v_context_id uuid; v_context_membership uuid; v_a uuid; v_b uuid; v_new_expires timestamptz;
begin
  if v_me is null then raise exception 'Authentication required'; end if;
  select c.id,c.context_id,mt.user_a_id,mt.user_b_id into v_context_id,v_context_membership,v_a,v_b from public.message_threads mt join public.message_thread_contexts c on c.thread_id=mt.id join public.memberships m on m.id=c.context_id join public.membership_members mm on mm.membership_id=m.id and mm.user_id=v_me and mm.status='active'
  where mt.id=p_thread_id and (mt.user_a_id=v_me or mt.user_b_id=v_me) and c.context_type='membership' and c.relationship_type='matching_live_direct' and c.status='active' and c.session_expires_at>now() and c.extension_count<1 and m.name='CPP' and m.membership_mode='matching' limit 1 for update of c;
  if v_context_id is null then raise exception 'This conversation cannot be extended'; end if;
  if exists(select 1 from public.live_open_talk_queue q where q.membership_id=v_context_membership and q.host_user_id in (v_a,v_b) and q.status='waiting') then raise exception 'A confirmed waiting member exists, so this conversation cannot be extended'; end if;
  update public.message_thread_contexts c set session_expires_at=c.session_expires_at+interval '5 minutes',extension_count=c.extension_count+1 where c.id=v_context_id returning c.session_expires_at into v_new_expires;
  return v_new_expires;
end; $$;


ALTER FUNCTION "public"."cpp_live_extend_conversation"("p_thread_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_extend_stay"("p_minutes" integer DEFAULT 30) RETURNS timestamp with time zone
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_until timestamptz; v_capacity integer; v_waiting integer;
begin
  v_membership_id:=public.cpp_live_my_membership_id(); if v_membership_id is null then raise exception 'CPP membership required'; end if;
  update public.live_member_preferences set live_until=greatest(coalesce(live_until,now()),now())+make_interval(mins=>greatest(10,least(coalesce(p_minutes,30),120))),last_seen_at=now(),updated_at=now()
  where membership_id=v_membership_id and user_id=auth.uid() and is_live=true returning live_until into v_until;
  if v_until is null then raise exception 'Enter LIVE first'; end if;
  v_capacity:=greatest(0,floor(extract(epoch from (v_until-now()))/600)::int);
  select count(*)::int into v_waiting from public.live_open_talk_queue q where q.membership_id=v_membership_id and q.host_user_id=auth.uid() and q.status='waiting';
  with promote as (
    select q.id from public.live_open_talk_queue q where q.membership_id=v_membership_id and q.host_user_id=auth.uid() and q.status='waitlist'
    order by q.created_at,q.id limit greatest(0,v_capacity-v_waiting)
  ) update public.live_open_talk_queue q set status='waiting' from promote p where q.id=p.id;
  return v_until;
end; $$;


ALTER FUNCTION "public"."cpp_live_extend_stay"("p_minutes" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_group_messages"("p_room_id" "uuid") RETURNS TABLE("message_id" "uuid", "sender_user_id" "uuid", "sender_name" "text", "body" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select msg.id,msg.sender_user_id,
    coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER'),msg.body,msg.created_at
  from public.live_room_messages msg
  join public.live_rooms r on r.id=msg.room_id and r.status='active'
  join public.live_room_members me on me.room_id=r.id and me.user_id=auth.uid() and me.status='active'
  left join public.parari_social_profiles sp on sp.user_id=msg.sender_user_id
  left join public.profiles p on p.user_id=msg.sender_user_id
  where msg.room_id=p_room_id
  order by msg.created_at,msg.id limit 500;
$$;


ALTER FUNCTION "public"."cpp_live_group_messages"("p_room_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_group_rooms"() RETURNS TABLE("room_id" "uuid", "my_status" "text", "my_role" "text", "created_at" timestamp with time zone, "participants" "jsonb")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select r.id,me.status,me.role,r.created_at,
    (select jsonb_agg(jsonb_build_object('user_id',rm.user_id,'display_name',coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER'),'status',rm.status,'role',rm.role) order by rm.invited_at,rm.user_id)
     from public.live_room_members rm
     left join public.parari_social_profiles sp on sp.user_id=rm.user_id
     left join public.profiles p on p.user_id=rm.user_id
     where rm.room_id=r.id) as participants
  from public.live_rooms r
  join public.live_room_members me on me.room_id=r.id and me.user_id=auth.uid()
  where r.status='active' and me.status in ('invited','active')
  order by r.created_at desc;
$$;


ALTER FUNCTION "public"."cpp_live_group_rooms"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_heartbeat"() RETURNS timestamp with time zone
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_until timestamptz;
begin
  if not cpp_private.cpp_live_gate_open(auth.uid()) then
    update public.live_member_preferences SET is_live=false WHERE user_id=auth.uid();
    return null;
  end if;
  v_membership_id:=public.cpp_live_my_membership_id(); if v_membership_id is null then raise exception 'CPP membership required'; end if;
  update public.live_member_preferences set last_seen_at=now(),updated_at=now()
  where membership_id=v_membership_id and user_id=auth.uid() and is_live=true returning live_until into v_until;
  return v_until;
end; $$;


ALTER FUNCTION "public"."cpp_live_heartbeat"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_initialize_session_timing"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if new.relationship_type='matching_live_direct' and new.status='active' then
    if tg_op='INSERT'
       or old.status is distinct from 'active'
       or new.session_expires_at is null
       or new.session_expires_at <= now() then
      new.session_started_at:=now();
      new.session_expires_at:=now()+interval '10 minutes';
      new.extension_count:=0;
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."cpp_live_initialize_session_timing"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_is_user_busy"("p_membership_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists(
    select 1
    from public.message_threads mt
    join public.message_thread_contexts c on c.thread_id=mt.id
    where c.context_type='membership'
      and c.context_id=p_membership_id
      and c.relationship_type='matching_live_direct'
      and c.status='active'
      and (c.session_expires_at is null or c.session_expires_at > now())
      and (mt.user_a_id=p_user_id or mt.user_b_id=p_user_id)
  ) or exists(
    select 1
    from public.live_room_members rm
    join public.live_rooms r on r.id=rm.room_id
    where r.membership_id=p_membership_id
      and r.status='active'
      and rm.user_id=p_user_id
      and rm.status='active'
      and (select count(*) from public.live_room_members x where x.room_id=r.id and x.status='active') >= 2
  );
$$;


ALTER FUNCTION "public"."cpp_live_is_user_busy"("p_membership_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_join_open_room"("p_room_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid;
begin
  select r.membership_id into v_membership_id from public.live_rooms r where r.id=p_room_id and r.status='active' and r.access_mode='open'; if v_membership_id is null then raise exception 'OPEN conversation not found'; end if;
  if not exists(select 1 from public.membership_members mm where mm.membership_id=v_membership_id and mm.user_id=auth.uid() and mm.status='active') then raise exception 'CPP membership required'; end if;
  if not exists(select 1 from public.live_member_preferences p where p.membership_id=v_membership_id and p.user_id=auth.uid() and p.is_live=true and p.live_until>now() and p.last_seen_at>now()-interval '2 minutes' and coalesce(p.availability,'available')='available') then raise exception '離席中です。「話せます」に戻してからOPEN会話に参加してください。'; end if;
  if public.cpp_live_is_user_busy(v_membership_id,auth.uid()) then raise exception 'Finish your current conversation first'; end if;
  insert into public.live_room_members(room_id,user_id,role,status,responded_at) values(p_room_id,auth.uid(),'member','active',now()) on conflict(room_id,user_id) do update set status='active',responded_at=now();
end;
$$;


ALTER FUNCTION "public"."cpp_live_join_open_room"("p_room_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_join_open_talk"("p_host_user_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_id uuid;
begin
  if p_host_user_id=auth.uid() then raise exception 'Cannot queue for yourself'; end if;
  select mm.membership_id into v_membership_id
  from public.membership_members mm join public.memberships m on m.id=mm.membership_id
  where mm.user_id=auth.uid() and mm.status='active' and m.name='CPP' and m.membership_mode='matching'
  order by mm.created_at desc limit 1;
  if v_membership_id is null then raise exception 'CPP membership required'; end if;
  if not exists(select 1 from public.membership_members mm where mm.membership_id=v_membership_id and mm.user_id=p_host_user_id and mm.status='active') then raise exception 'Host is not in CPP'; end if;
  if not coalesce((select open_talk from public.live_member_preferences where membership_id=v_membership_id and user_id=p_host_user_id),false) then raise exception 'OPEN TALK is not available'; end if;
  select id into v_id from public.live_open_talk_queue where membership_id=v_membership_id and host_user_id=p_host_user_id and requester_user_id=auth.uid() and status='waiting' limit 1;
  if v_id is not null then return v_id; end if;
  insert into public.live_open_talk_queue(membership_id,host_user_id,requester_user_id)
  values(v_membership_id,p_host_user_id,auth.uid()) returning id into v_id;
  return v_id;
end;
$$;


ALTER FUNCTION "public"."cpp_live_join_open_talk"("p_host_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_join_person_queue"("p_target_user_id" "uuid") RETURNS TABLE("queue_id" "uuid", "queue_status" "text", "queue_position" integer)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_membership_id uuid;
  v_until timestamptz;
  v_capacity integer;
  v_confirmed integer;
  v_id uuid;
  v_status text;
  v_pos integer;
  v_existing public.live_open_talk_queue%rowtype;
begin
  if p_target_user_id is null or p_target_user_id=auth.uid() then
    raise exception 'Invalid target';
  end if;

  v_membership_id:=public.cpp_live_my_membership_id();
  if v_membership_id is null then raise exception 'CPP membership required'; end if;

  if not exists(
    select 1 from public.membership_members mm
    where mm.membership_id=v_membership_id
      and mm.user_id=p_target_user_id
      and mm.status='active'
  ) then
    raise exception 'Target is not in CPP';
  end if;

  select p.live_until into v_until
  from public.live_member_preferences p
  where p.membership_id=v_membership_id
    and p.user_id=p_target_user_id
    and p.is_live=true
    and p.last_seen_at>now()-interval '2 minutes'
    and p.live_until>now();

  if v_until is null then raise exception 'Target is not currently in LIVE'; end if;

  select q.* into v_existing
  from public.live_open_talk_queue q
  where q.membership_id=v_membership_id
    and q.requester_user_id=auth.uid()
    and q.status in ('waiting','waitlist')
  order by q.created_at,q.id
  limit 1
  for update;

  if v_existing.id is not null and v_existing.host_user_id=p_target_user_id then
    v_id:=v_existing.id;
    v_status:=v_existing.status;
  else
    if v_existing.id is not null then
      update public.live_open_talk_queue
      set status='cancelled', resolved_at=now()
      where id=v_existing.id;
      perform public.cpp_live_rebalance_person_queue(v_existing.host_user_id);
    end if;

    v_capacity:=greatest(0,floor(extract(epoch from (v_until-now()))/600)::int);
    select count(*)::int into v_confirmed
    from public.live_open_talk_queue q
    where q.membership_id=v_membership_id
      and q.host_user_id=p_target_user_id
      and q.status='waiting';

    v_status:=case when v_confirmed<v_capacity then 'waiting' else 'waitlist' end;

    insert into public.live_open_talk_queue(membership_id,host_user_id,requester_user_id,status)
    values(v_membership_id,p_target_user_id,auth.uid(),v_status)
    returning id into v_id;
  end if;

  select count(*)::int into v_pos
  from public.live_open_talk_queue q
  where q.membership_id=v_membership_id
    and q.host_user_id=p_target_user_id
    and q.status=v_status
    and (q.created_at,q.id) <= (select created_at,id from public.live_open_talk_queue where id=v_id);

  return query select v_id,v_status,v_pos;
end;
$$;


ALTER FUNCTION "public"."cpp_live_join_person_queue"("p_target_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_leave"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid;
begin
  v_membership_id:=public.cpp_live_my_membership_id(); if v_membership_id is null then return; end if;
  update public.live_member_preferences set is_live=false,last_seen_at=now(),updated_at=now() where membership_id=v_membership_id and user_id=auth.uid();
  update public.live_open_talk_queue set status='cancelled',resolved_at=now()
  where membership_id=v_membership_id and status in ('waiting','waitlist') and (host_user_id=auth.uid() or requester_user_id=auth.uid());
end; $$;


ALTER FUNCTION "public"."cpp_live_leave"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_leave_group_room"("p_room_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_active_count int;
begin
  update public.live_room_members set status='left',responded_at=now() where room_id=p_room_id and user_id=auth.uid() and status='active';
  select count(*) into v_active_count from public.live_room_members where room_id=p_room_id and status='active';
  if v_active_count<2 then update public.live_rooms set status='ended',ended_at=now() where id=p_room_id and status='active'; end if;
end;
$$;


ALTER FUNCTION "public"."cpp_live_leave_group_room"("p_room_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_lobby_count"() RETURNS integer
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (select public.cpp_live_my_membership_id() membership_id)
  select count(*)::int from public.live_member_preferences p,mine m
  where p.membership_id=m.membership_id and p.is_live=true and p.live_until>now() and p.last_seen_at>now()-interval '2 minutes';
$$;


ALTER FUNCTION "public"."cpp_live_lobby_count"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_messages"("p_thread_id" "uuid") RETURNS TABLE("message_id" "uuid", "sender_user_id" "uuid", "body" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with allowed as (
    select mt.id, c.session_started_at
    from public.message_threads mt
    join public.message_thread_contexts c on c.thread_id = mt.id
    join public.memberships m on m.id = c.context_id
    join public.membership_members mm on mm.membership_id = m.id and mm.user_id = auth.uid() and mm.status = 'active'
    where mt.id = p_thread_id
      and (mt.user_a_id = auth.uid() or mt.user_b_id = auth.uid())
      and c.context_type = 'membership'
      and c.relationship_type = 'matching_live_direct'
      and c.status = 'active'
      and m.name = 'CPP'
      and m.membership_mode = 'matching'
    limit 1
  )
  select msg.id, msg.sender_user_id, msg.body, msg.created_at
  from public.messages msg
  join allowed a on a.id = msg.thread_id
  where a.session_started_at is null
     or msg.created_at >= a.session_started_at
  order by msg.created_at asc, msg.id asc
  limit 500;
$$;


ALTER FUNCTION "public"."cpp_live_messages"("p_thread_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_my_membership_id"() RETURNS "uuid"
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$ select membership_id from public.cpp_matching_context() limit 1 $$;


ALTER FUNCTION "public"."cpp_live_my_membership_id"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_my_open_talk_entries"() RETURNS TABLE("queue_id" "uuid", "host_user_id" "uuid", "display_name" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (
    select mm.membership_id from public.membership_members mm join public.memberships m on m.id=mm.membership_id
    where mm.user_id=auth.uid() and mm.status='active' and m.name='CPP' and m.membership_mode='matching'
    order by mm.created_at desc limit 1
  )
  select q.id,q.host_user_id,
    coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER'),q.created_at
  from mine m join public.live_open_talk_queue q on q.membership_id=m.membership_id and q.requester_user_id=auth.uid() and q.status='waiting'
  left join public.parari_social_profiles sp on sp.user_id=q.host_user_id
  left join public.profiles p on p.user_id=q.host_user_id
  order by q.created_at,q.id;
$$;


ALTER FUNCTION "public"."cpp_live_my_open_talk_entries"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_my_talk_history"() RETURNS TABLE("call_id" "uuid", "event_id" "uuid", "event_title" "text", "started_at" timestamp with time zone, "ended_at" timestamp with time zone, "partner_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "topics" "text"[], "intro" "text", "starred" boolean, "memo" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT c.id,c.event_id,e.title::text,c.started_at,c.ends_at,
 CASE WHEN c.requester_id=auth.uid() THEN c.invited_id ELSE c.requester_id END,
 coalesce(nullif(s.display_name,''),nullif(p.display_name,''),'CPP参加者')::text,
 coalesce(s.photo_url,p.avatar_url),s.affiliation,s.role_title,s.topics,s.intro,
 coalesce(n.starred,false),coalesce(n.memo,'')
 FROM public.cpp_live_event_calls c
 JOIN public.cpp_live_events e ON e.id=c.event_id
 LEFT JOIN public.parari_social_profiles s ON s.user_id=
  CASE WHEN c.requester_id=auth.uid() THEN c.invited_id ELSE c.requester_id END
 LEFT JOIN public.profiles p ON p.user_id=
  CASE WHEN c.requester_id=auth.uid() THEN c.invited_id ELSE c.requester_id END
 LEFT JOIN public.cpp_live_call_notes n ON n.call_id=c.id AND n.user_id=auth.uid()
 WHERE auth.uid() IS NOT NULL
 AND auth.uid() IN(c.requester_id,c.invited_id)
 AND c.started_at IS NOT NULL
 ORDER BY c.started_at DESC,c.id DESC
 LIMIT 200;
$$;


ALTER FUNCTION "public"."cpp_live_my_talk_history"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_note_get"("p_call_id" "uuid") RETURNS TABLE("starred" boolean, "memo" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 SELECT n.starred,n.memo
 FROM public.cpp_live_call_notes n
 JOIN public.cpp_live_event_calls c ON c.id=n.call_id
 WHERE n.call_id=p_call_id AND n.user_id=auth.uid()
 AND auth.uid() IN(c.requester_id,c.invited_id)
 LIMIT 1;
$$;


ALTER FUNCTION "public"."cpp_live_note_get"("p_call_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_note_save"("p_call_id" "uuid", "p_starred" boolean, "p_memo" "text" DEFAULT ''::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
 IF auth.uid() IS NULL OR p_starred IS NULL OR p_memo IS NULL OR char_length(p_memo)>2000
 OR NOT EXISTS(
   SELECT 1 FROM public.cpp_live_event_calls c
   WHERE c.id=p_call_id
   AND c.started_at IS NOT NULL
   AND auth.uid() IN(c.requester_id,c.invited_id)
 ) THEN
   RAISE EXCEPTION 'Not permitted' USING errcode='42501';
 END IF;
 INSERT INTO public.cpp_live_call_notes(call_id,user_id,starred,memo)
 VALUES(p_call_id,auth.uid(),p_starred,p_memo)
 ON CONFLICT(call_id,user_id) DO UPDATE
 SET starred=excluded.starred,memo=excluded.memo,updated_at=now();
END $$;


ALTER FUNCTION "public"."cpp_live_note_save"("p_call_id" "uuid", "p_starred" boolean, "p_memo" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_open_direct_conversation"("p_thread_id" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_owner uuid; v_a uuid; v_b uuid; v_room uuid;
begin
  select c.context_id,c.live_owner_user_id,mt.user_a_id,mt.user_b_id into v_membership_id,v_owner,v_a,v_b
  from public.message_thread_contexts c join public.message_threads mt on mt.id=c.thread_id
  where c.thread_id=p_thread_id and c.context_type='membership' and c.relationship_type='matching_live_direct' and c.status='active' limit 1 for update of c;
  if v_membership_id is null then raise exception 'Conversation not found'; end if;
  if cpp_private.is_operator_account(v_a) or cpp_private.is_operator_account(v_b) then raise exception 'Operator is not a matching participant' using errcode='42501'; end if; if v_owner is distinct from auth.uid() then raise exception 'Only the person who was approached can open this conversation'; end if;
  insert into public.live_rooms(membership_id,created_by,room_type,status,access_mode,source_thread_id) values(v_membership_id,auth.uid(),'group','active','open',p_thread_id) returning id into v_room;
  insert into public.live_room_members(room_id,user_id,role,status,responded_at) values(v_room,v_owner,'host','active',now()),(v_room,case when v_a=v_owner then v_b else v_a end,'member','active',now());
  update public.message_thread_contexts set status='ended',ended_at=now(),live_mode='open' where thread_id=p_thread_id and context_type='membership' and context_id=v_membership_id;
  return v_room;
end; $$;


ALTER FUNCTION "public"."cpp_live_open_direct_conversation"("p_thread_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_open_talk_queue"() RETURNS TABLE("queue_id" "uuid", "requester_user_id" "uuid", "display_name" "text", "affiliation" "text", "role_title" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (
    select mm.membership_id from public.membership_members mm join public.memberships m on m.id=mm.membership_id
    where mm.user_id=auth.uid() and mm.status='active' and m.name='CPP' and m.membership_mode='matching'
    order by mm.created_at desc limit 1
  )
  select q.id,q.requester_user_id,
    coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER'),
    sp.affiliation,sp.role_title,q.created_at
  from mine m join public.live_open_talk_queue q on q.membership_id=m.membership_id and q.host_user_id=auth.uid() and q.status='waiting'
  left join public.parari_social_profiles sp on sp.user_id=q.requester_user_id
  left join public.profiles p on p.user_id=q.requester_user_id
  order by q.created_at,q.id;
$$;


ALTER FUNCTION "public"."cpp_live_open_talk_queue"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_operator_heartbeat"() RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 if auth.uid() is null or not exists (
  select 1 from cpp_private.mode_users u
  where u.user_id=auth.uid() and u.mode='admin'
 ) then raise exception '管理者モードが必要です' using errcode='42501'; end if;
 if not cpp_private.cpp_live_gate_open(auth.uid()) then
  delete from cpp_private.live_operator_presence where user_id=auth.uid();
  return;
 end if;
 update cpp_private.live_operator_presence
 set last_seen_at=now()
 where user_id=auth.uid() and expires_at>now();
end $$;


ALTER FUNCTION "public"."cpp_live_operator_heartbeat"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_operator_presence"("p_active" boolean DEFAULT true) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if auth.uid() is null or not exists (
    select 1 from cpp_private.mode_users u
    where u.user_id=auth.uid() and u.mode='admin'
  ) then
    raise exception '管理者モードが必要です' using errcode='42501';
  end if;
  if p_active AND NOT cpp_private.cpp_live_gate_open(auth.uid()) THEN RAISE EXCEPTION 'LIVEは開催時間外です' USING errcode='42501'; END IF;
  if p_active then
    insert into cpp_private.live_operator_presence(user_id,expires_at,last_seen_at)
    values(auth.uid(),now()+interval '60 minutes',now())
    on conflict(user_id) do update
      set expires_at=now()+interval '60 minutes',last_seen_at=now();
  else
    delete from cpp_private.live_operator_presence where user_id=auth.uid();
  end if;
end $$;


ALTER FUNCTION "public"."cpp_live_operator_presence"("p_active" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_operator_roster"() RETURNS TABLE("user_id" "uuid", "display_name" "text", "photo_url" "text", "is_me" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
select pr.user_id,
  coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),'CPP運営'),
  coalesce(sp.photo_url,p.avatar_url),
  pr.user_id=auth.uid()
from cpp_private.live_operator_presence pr
join cpp_private.mode_users u on u.user_id=pr.user_id and u.mode='admin'
left join public.parari_social_profiles sp on sp.user_id=pr.user_id
left join public.profiles p on p.user_id=pr.user_id
where auth.uid() is not null
 and (exists(select 1 from public.cpp_alumni a where a.user_id=auth.uid())
  or exists(select 1 from public.cpp_matching_context())
  or exists(select 1 from cpp_private.mode_users x where x.user_id=auth.uid()))
 and pr.expires_at>now() and pr.last_seen_at>now()-interval '2 minutes';
$$;


ALTER FUNCTION "public"."cpp_live_operator_roster"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_pending_knocks"() RETURNS TABLE("request_id" "uuid", "direction" "text", "other_user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "organization_key" "text", "created_at" timestamp with time zone, "my_availability" "text", "my_is_live" boolean, "other_availability" "text", "other_is_live" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (
    select mm.membership_id
    from public.membership_members mm
    join public.memberships m on m.id = mm.membership_id
    where mm.user_id = auth.uid()
      and mm.status = 'active'
      and m.name = 'CPP'
      and m.membership_mode = 'matching'
    order by mm.created_at desc
    limit 1
  ), rows as (
    select r.*,
      case when r.target_user_id = auth.uid() then 'incoming' else 'outgoing' end as direction,
      case when r.target_user_id = auth.uid() then r.requester_user_id else r.target_user_id end as other_user_id
    from public.matching_conversation_requests r
    join mine m on m.membership_id = r.membership_id
    where r.status = 'pending'
      and r.request_kind = 'knock'
      and (r.requester_user_id = auth.uid() or r.target_user_id = auth.uid())
  )
  select
    rows.id,
    rows.direction,
    rows.other_user_id,
    coalesce(nullif(sp.display_name,''), nullif(p.display_name,''), nullif(p.username,''), 'PARARI USER'),
    coalesce(sp.photo_url, p.avatar_url),
    sp.affiliation,
    sp.role_title,
    org.organization_key,
    rows.created_at,
    coalesce(my_lp.availability, 'available'),
    coalesce(my_lp.is_live, false)
      and my_lp.live_until > now()
      and my_lp.last_seen_at > now() - interval '2 minutes',
    coalesce(other_lp.availability, 'available'),
    coalesce(other_lp.is_live, false)
      and other_lp.live_until > now()
      and other_lp.last_seen_at > now() - interval '2 minutes'
  from rows
  join public.membership_members mm on mm.membership_id = rows.membership_id and mm.user_id = rows.other_user_id
  left join public.membership_organizations org on org.id = mm.organization_id
  left join public.parari_social_profiles sp on sp.user_id = rows.other_user_id
  left join public.profiles p on p.user_id = rows.other_user_id
  left join public.live_member_preferences my_lp
    on my_lp.membership_id = rows.membership_id and my_lp.user_id = auth.uid()
  left join public.live_member_preferences other_lp
    on other_lp.membership_id = rows.membership_id and other_lp.user_id = rows.other_user_id
  order by rows.created_at desc;
$$;


ALTER FUNCTION "public"."cpp_live_pending_knocks"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_pending_requests"() RETURNS TABLE("request_id" "uuid", "direction" "text", "request_kind" "text", "other_user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "organization_key" "text", "created_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (
    select mm.membership_id
    from public.membership_members mm
    join public.memberships m on m.id = mm.membership_id
    where mm.user_id = auth.uid()
      and mm.status = 'active'
      and m.name = 'CPP'
      and m.membership_mode = 'matching'
    order by mm.created_at desc
    limit 1
  ), rows as (
    select r.*,
      case when r.target_user_id = auth.uid() then 'incoming' else 'outgoing' end as direction,
      case when r.target_user_id = auth.uid() then r.requester_user_id else r.target_user_id end as other_user_id
    from public.matching_conversation_requests r
    join mine m on m.membership_id = r.membership_id
    where r.status = 'pending'
      and r.request_kind = 'live'
      and (r.requester_user_id = auth.uid() or r.target_user_id = auth.uid())
  )
  select
    rows.id,
    rows.direction,
    rows.request_kind,
    rows.other_user_id,
    coalesce(nullif(sp.display_name,''), nullif(p.display_name,''), nullif(p.username,''), 'PARARI USER'),
    coalesce(sp.photo_url, p.avatar_url),
    sp.affiliation,
    sp.role_title,
    org.organization_key,
    rows.created_at
  from rows
  join public.membership_members mm on mm.membership_id = rows.membership_id and mm.user_id = rows.other_user_id
  left join public.membership_organizations org on org.id = mm.organization_id
  left join public.parari_social_profiles sp on sp.user_id = rows.other_user_id
  left join public.profiles p on p.user_id = rows.other_user_id
  order by rows.created_at desc;
$$;


ALTER FUNCTION "public"."cpp_live_pending_requests"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_queue_snapshot"() RETURNS TABLE("queue_id" "uuid", "host_user_id" "uuid", "requester_user_id" "uuid", "queue_status" "text", "queue_position" integer, "display_name" "text", "host_display_name" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (
    select public.cpp_live_my_membership_id() membership_id
  ), q as (
    select
      x.*,
      row_number() over(partition by x.host_user_id,x.status order by x.created_at,x.id)::int pos
    from public.live_open_talk_queue x,mine m
    where x.membership_id=m.membership_id
      and x.status in ('waiting','waitlist')
      and not cpp_private.is_operator_account(x.host_user_id)
      and not cpp_private.is_operator_account(x.requester_user_id)
  )
  select
    q.id,
    q.host_user_id,
    q.requester_user_id,
    q.status,
    q.pos,
    coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER'),
    coalesce(nullif(hsp.display_name,''),nullif(hp.display_name,''),nullif(hp.username,''),'PARARI USER')
  from q
  left join public.parari_social_profiles sp on sp.user_id=q.requester_user_id
  left join public.profiles p on p.user_id=q.requester_user_id
  left join public.parari_social_profiles hsp on hsp.user_id=q.host_user_id
  left join public.profiles hp on hp.user_id=q.host_user_id
  order by q.host_user_id,q.status,q.pos;
$$;


ALTER FUNCTION "public"."cpp_live_queue_snapshot"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_rebalance_person_queue"("p_host_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_membership_id uuid;
  v_until timestamptz;
  v_capacity integer;
  v_waiting integer;
begin
  v_membership_id:=public.cpp_live_my_membership_id();
  if v_membership_id is null then return; end if;
  select p.live_until into v_until
  from public.live_member_preferences p
  where p.membership_id=v_membership_id and p.user_id=p_host_user_id and p.is_live=true and p.live_until>now();
  if v_until is null then return; end if;
  v_capacity:=greatest(0,floor(extract(epoch from (v_until-now()))/600)::int);
  select count(*)::int into v_waiting from public.live_open_talk_queue q
  where q.membership_id=v_membership_id and q.host_user_id=p_host_user_id and q.status='waiting';
  with promote as (
    select q.id from public.live_open_talk_queue q
    where q.membership_id=v_membership_id and q.host_user_id=p_host_user_id and q.status='waitlist'
    order by q.created_at,q.id
    limit greatest(0,v_capacity-v_waiting)
  )
  update public.live_open_talk_queue q set status='waiting'
  from promote p where q.id=p.id;
end;
$$;


ALTER FUNCTION "public"."cpp_live_rebalance_person_queue"("p_host_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_request_conversation"("p_target_user_id" "uuid") RETURNS TABLE("request_id" "uuid", "request_status" "text", "thread_id" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_me uuid := auth.uid();
  v_membership_id uuid;
  v_existing_request public.matching_conversation_requests%rowtype;
  v_thread_id uuid;
  v_request_id uuid;
  v_request_status text;
  v_target_availability text;
begin
 IF NOT cpp_private.cpp_live_gate_open(auth.uid()) THEN RAISE EXCEPTION 'LIVEは開催時間外です' USING errcode='42501'; END IF;
  if v_me is null then raise exception 'Authentication required'; end if;
  if p_target_user_id is null or p_target_user_id = v_me then raise exception 'Invalid target'; end if;
  if cpp_private.is_operator_account(v_me) or cpp_private.is_operator_account(p_target_user_id) then raise exception '運営者は通常のマッチング対象ではありません' using errcode='42501'; end if;

  select mm.membership_id into v_membership_id
  from public.membership_members mm
  join public.memberships m on m.id = mm.membership_id
  where mm.user_id = v_me
    and mm.status = 'active'
    and m.name = 'CPP'
    and m.membership_mode = 'matching'
  order by mm.created_at desc
  limit 1;

  if v_membership_id is null then raise exception 'CPP membership required'; end if;

  if not exists (
    select 1
    from public.live_member_preferences lp
    where lp.membership_id = v_membership_id
      and lp.user_id = v_me
      and lp.is_live = true
      and lp.live_until > now()
      and lp.last_seen_at > now() - interval '2 minutes'
      and coalesce(lp.availability, 'available') = 'available'
  ) then
    raise exception '離席中です。「話せます」に戻してから話しかけてください。';
  end if;

  if public.cpp_live_is_user_busy(v_membership_id, v_me) then
    raise exception 'Finish your current conversation first';
  end if;

  select coalesce(lp.availability, 'available') into v_target_availability
  from public.membership_members mm
  join public.live_member_preferences lp
    on lp.membership_id = mm.membership_id and lp.user_id = mm.user_id
  where mm.membership_id = v_membership_id
    and mm.user_id = p_target_user_id
    and mm.status = 'active'
    and lp.is_live = true
    and lp.live_until > now()
    and lp.last_seen_at > now() - interval '2 minutes'
  limit 1;

  if v_target_availability is null then
    raise exception 'Target is not currently in CPP LIVE';
  end if;

  select mt.id into v_thread_id
  from public.message_threads mt
  join public.message_thread_contexts c
    on c.thread_id = mt.id
   and c.context_type = 'membership'
   and c.context_id = v_membership_id
   and c.relationship_type = 'matching_live_direct'
   and c.status = 'active'
  where (mt.user_a_id = v_me and mt.user_b_id = p_target_user_id)
     or (mt.user_a_id = p_target_user_id and mt.user_b_id = v_me)
  limit 1;

  if v_thread_id is not null then
    return query select null::uuid, 'accepted'::text, v_thread_id;
    return;
  end if;

  select r.* into v_existing_request
  from public.matching_conversation_requests r
  where r.membership_id = v_membership_id
    and r.requester_user_id = v_me
    and r.target_user_id = p_target_user_id
    and r.status = 'pending'
    and r.request_kind = 'live'
  order by r.created_at desc
  limit 1;

  if v_existing_request.id is not null then
    return query select v_existing_request.id, v_existing_request.status, v_existing_request.thread_id;
    return;
  end if;

  insert into public.matching_conversation_requests as r
    (membership_id, requester_user_id, target_user_id, request_kind)
  values
    (v_membership_id, v_me, p_target_user_id, 'live')
  returning r.id, r.status, r.thread_id
    into v_request_id, v_request_status, v_thread_id;

  return query select v_request_id, v_request_status, v_thread_id;
end;
$$;


ALTER FUNCTION "public"."cpp_live_request_conversation"("p_target_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_respond_conversation"("p_request_id" "uuid", "p_accept" boolean) RETURNS TABLE("request_id" "uuid", "request_status" "text", "thread_id" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_me uuid:=auth.uid();
  v_req public.matching_conversation_requests%rowtype;
  v_thread_id uuid;
  v_request_id uuid;
  v_request_status text;
begin
  if v_me is null then raise exception 'Authentication required'; end if;

  select r.* into v_req
  from public.matching_conversation_requests r
  where r.id=p_request_id
  for update;

  if v_req.id is null then raise exception 'Request not found'; end if;
  if v_req.target_user_id<>v_me then raise exception 'Not allowed'; end if;

  if v_req.status<>'pending' then
    return query select v_req.id,v_req.status,v_req.thread_id;
    return;
  end if;

  if not exists(
    select 1
    from public.membership_members mm
    where mm.membership_id=v_req.membership_id
      and mm.user_id=v_me
      and mm.status='active'
  ) then
    raise exception 'CPP membership required';
  end if;

  if not p_accept then
    update public.matching_conversation_requests r
    set status='declined', responded_at=now()
    where r.id=v_req.id
    returning r.id,r.status,r.thread_id
      into v_request_id,v_request_status,v_thread_id;

    return query select v_request_id,v_request_status,v_thread_id;
    return;
  end if;

  if not exists (
    select 1
    from public.live_member_preferences lp
    where lp.membership_id = v_req.membership_id
      and lp.user_id = v_me
      and lp.is_live = true
      and lp.live_until > now()
      and lp.last_seen_at > now() - interval '2 minutes'
      and coalesce(lp.availability, 'available') = 'available'
  ) then
    raise exception '離席中です。「話せます」に戻してから返事をしてください。';
  end if;

  if not exists (
    select 1
    from public.live_member_preferences lp
    where lp.membership_id = v_req.membership_id
      and lp.user_id = v_req.requester_user_id
      and lp.is_live = true
      and lp.live_until > now()
      and lp.last_seen_at > now() - interval '2 minutes'
      and coalesce(lp.availability, 'available') = 'available'
  ) then
    raise exception '相手は現在離席中です。戻るまでリクエストを保留します。';
  end if;

  if public.cpp_live_is_user_busy(v_req.membership_id,v_me) then
    raise exception 'Finish your current conversation first';
  end if;

  if public.cpp_live_is_user_busy(v_req.membership_id,v_req.requester_user_id) then
    raise exception 'The other person is currently in another conversation';
  end if;

  v_thread_id:=public.cpp_live_start_direct_internal(
    v_req.membership_id,
    v_req.requester_user_id,
    v_req.target_user_id
  );

  update public.message_thread_contexts c
  set live_owner_user_id=v_req.target_user_id,
      live_mode='private'
  where c.thread_id=v_thread_id
    and c.context_type='membership'
    and c.context_id=v_req.membership_id;

  update public.matching_conversation_requests r
  set status='accepted', responded_at=now(), thread_id=v_thread_id
  where r.id=v_req.id
  returning r.id,r.status into v_request_id,v_request_status;

  update public.matching_conversation_requests r
  set status='cancelled', responded_at=now()
  where r.membership_id=v_req.membership_id
    and r.status='pending'
    and r.id<>v_req.id
    and (
      (r.requester_user_id=v_req.requester_user_id and r.target_user_id=v_req.target_user_id)
      or
      (r.requester_user_id=v_req.target_user_id and r.target_user_id=v_req.requester_user_id)
    );

  return query select v_request_id,v_request_status,v_thread_id;
end;
$$;


ALTER FUNCTION "public"."cpp_live_respond_conversation"("p_request_id" "uuid", "p_accept" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_respond_group_invite"("p_room_id" "uuid", "p_accept" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid;
begin
  select r.membership_id into v_membership_id from public.live_rooms r join public.live_room_members rm on rm.room_id=r.id where r.id=p_room_id and r.status='active' and rm.user_id=auth.uid() and rm.status='invited' limit 1;
  if v_membership_id is null then raise exception 'Invitation not found'; end if;
  if p_accept and public.cpp_live_is_user_busy(v_membership_id,auth.uid()) then raise exception 'Finish your current conversation first'; end if;
  update public.live_room_members set status=case when p_accept then 'active' else 'declined' end,responded_at=now() where room_id=p_room_id and user_id=auth.uid() and status='invited';
end;
$$;


ALTER FUNCTION "public"."cpp_live_respond_group_invite"("p_room_id" "uuid", "p_accept" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_room_for_user"("p_user_id" "uuid") RETURNS TABLE("room_id" "uuid", "access_mode" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (select public.cpp_live_my_membership_id() membership_id)
  select r.id,r.access_mode from public.live_rooms r join mine m on m.membership_id=r.membership_id join public.live_room_members rm on rm.room_id=r.id and rm.user_id=p_user_id and rm.status='active'
  where r.status='active' order by r.created_at desc limit 1;
$$;


ALTER FUNCTION "public"."cpp_live_room_for_user"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_roster"("p_target_user_ids" "uuid"[]) RETURNS TABLE("user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "organization_key" "text", "live_status" "text", "open_talk" boolean, "waiting_count" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with viewer as (
    select mm.membership_id,mm.organization_id,mm.view_organization_id
    from public.membership_members mm
    join public.memberships m on m.id=mm.membership_id
    where mm.user_id=auth.uid()
      and mm.status='active'
      and m.name='CPP'
      and m.membership_mode='matching'
    order by mm.created_at desc
    limit 1
  )
  select t.user_id,
    coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER'),
    coalesce(sp.photo_url,p.avatar_url),
    sp.affiliation,
    sp.role_title,
    org.organization_key,
    case
      when public.cpp_live_is_user_busy(v.membership_id,t.user_id) then 'chatting'
      when coalesce(pref.availability,'available')='away' then 'away'
      else 'available'
    end,
    coalesce(pref.open_talk,false),
    (
      select count(*)::int
      from public.live_open_talk_queue q
      where q.membership_id=v.membership_id
        and q.host_user_id=t.user_id
        and q.status='waiting'
    )
  from viewer v
  join public.membership_members t
    on t.membership_id=v.membership_id
   and t.status='active'
   and (t.user_id=auth.uid() or not cpp_private.is_operator_account(t.user_id))
   and (t.user_id=auth.uid() or t.user_id=any(coalesce(p_target_user_ids,'{}'::uuid[])))
  join public.membership_organizations org on org.id=t.organization_id
  left join public.live_member_preferences pref on pref.membership_id=v.membership_id and pref.user_id=t.user_id
  left join public.parari_social_profiles sp on sp.user_id=t.user_id
  left join public.profiles p on p.user_id=t.user_id;
$$;


ALTER FUNCTION "public"."cpp_live_roster"("p_target_user_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_send_group_message"("p_room_id" "uuid", "p_body" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_body text:=btrim(coalesce(p_body,'')); v_id uuid;
begin
  if char_length(v_body)<1 or char_length(v_body)>2000 then raise exception 'Message must be 1-2000 characters'; end if;
  if not exists(select 1 from public.live_rooms r join public.live_room_members rm on rm.room_id=r.id where r.id=p_room_id and r.status='active' and rm.user_id=auth.uid() and rm.status='active') then raise exception 'Not allowed'; end if;
  insert into public.live_room_messages(room_id,sender_user_id,body) values(p_room_id,auth.uid(),v_body) returning id into v_id;
  return v_id;
end;
$$;


ALTER FUNCTION "public"."cpp_live_send_group_message"("p_room_id" "uuid", "p_body" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_send_message"("p_thread_id" "uuid", "p_body" "text") RETURNS TABLE("message_id" "uuid", "created_at" timestamp with time zone)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_me uuid:=auth.uid(); v_body text:=btrim(coalesce(p_body,'')); v_message_id uuid; v_created_at timestamptz;
begin
  if v_me is null then raise exception 'Authentication required'; end if; if char_length(v_body)<1 or char_length(v_body)>2000 then raise exception 'Message must be 1-2000 characters'; end if;
  if not exists(select 1 from public.message_threads mt join public.message_thread_contexts c on c.thread_id=mt.id join public.memberships m on m.id=c.context_id join public.membership_members mm on mm.membership_id=m.id and mm.user_id=v_me and mm.status='active'
    where mt.id=p_thread_id and (mt.user_a_id=v_me or mt.user_b_id=v_me) and c.context_type='membership' and c.relationship_type='matching_live_direct' and c.status='active' and (c.session_expires_at is null or c.session_expires_at>now()) and m.name='CPP' and m.membership_mode='matching') then raise exception 'This LIVE conversation is no longer active'; end if;
  insert into public.messages as msg(thread_id,sender_user_id,body) values(p_thread_id,v_me,v_body) returning msg.id,msg.created_at into v_message_id,v_created_at;
  update public.message_threads as mt set updated_at=now(),last_message_at=v_created_at,last_message_body=v_body,last_sender_user_id=v_me where mt.id=p_thread_id;
  return query select v_message_id,v_created_at;
end; $$;


ALTER FUNCTION "public"."cpp_live_send_message"("p_thread_id" "uuid", "p_body" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_session_state"() RETURNS TABLE("is_live" boolean, "availability" "text", "live_entered_at" timestamp with time zone, "live_until" timestamp with time zone, "remaining_seconds" integer)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with mine as (select public.cpp_live_my_membership_id() membership_id)
  select coalesce(p.is_live,false),coalesce(p.availability,'available'),p.live_entered_at,p.live_until,greatest(0,coalesce(floor(extract(epoch from (p.live_until-now())))::int,0))
  from mine m left join public.live_member_preferences p on p.membership_id=m.membership_id and p.user_id=auth.uid();
$$;


ALTER FUNCTION "public"."cpp_live_session_state"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_set_availability"("p_availability" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid;
begin
  if p_availability not in ('available','away') then
    raise exception 'Invalid availability';
  end if;

  select mm.membership_id into v_membership_id
  from public.membership_members mm
  join public.memberships m on m.id=mm.membership_id
  where mm.user_id=auth.uid()
    and mm.status='active'
    and m.name='CPP'
    and m.membership_mode='matching'
  order by mm.created_at desc
  limit 1;

  if v_membership_id is null then raise exception 'CPP membership required'; end if;

  insert into public.live_member_preferences(membership_id,user_id,availability,updated_at)
  values(v_membership_id,auth.uid(),p_availability,now())
  on conflict(membership_id,user_id)
  do update set availability=excluded.availability,updated_at=now();
end;
$$;


ALTER FUNCTION "public"."cpp_live_set_availability"("p_availability" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_set_open_talk"("p_enabled" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid;
begin
  select mm.membership_id into v_membership_id
  from public.membership_members mm join public.memberships m on m.id=mm.membership_id
  where mm.user_id=auth.uid() and mm.status='active' and m.name='CPP' and m.membership_mode='matching'
  order by mm.created_at desc limit 1;
  if v_membership_id is null then raise exception 'CPP membership required'; end if;
  insert into public.live_member_preferences(membership_id,user_id,open_talk,updated_at)
  values(v_membership_id,auth.uid(),p_enabled,now())
  on conflict(membership_id,user_id) do update set open_talk=excluded.open_talk,updated_at=now();
  if not p_enabled then
    update public.live_open_talk_queue set status='cancelled',resolved_at=now()
    where membership_id=v_membership_id and host_user_id=auth.uid() and status='waiting';
  end if;
end;
$$;


ALTER FUNCTION "public"."cpp_live_set_open_talk"("p_enabled" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_start_direct_internal"("p_membership_id" "uuid", "p_user_1" "uuid", "p_user_2" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_a uuid;
  v_b uuid;
  v_thread_id uuid;
begin
 IF NOT cpp_private.cpp_live_gate_open(auth.uid()) THEN RAISE EXCEPTION 'LIVEは開催時間外です' USING errcode='42501'; END IF;
  if cpp_private.is_operator_account(p_user_1) or cpp_private.is_operator_account(p_user_2) then raise exception 'Operator is not a matching participant' using errcode='42501'; end if;
  if p_user_1::text < p_user_2::text then v_a:=p_user_1; v_b:=p_user_2; else v_a:=p_user_2; v_b:=p_user_1; end if;
  insert into public.message_threads as mt(user_a_id,user_b_id)
  values(v_a,v_b)
  on conflict(user_a_id,user_b_id) do update set updated_at=now()
  returning mt.id into v_thread_id;

  insert into public.message_thread_contexts(thread_id,context_type,context_id,relationship_type,status,user_a_role,user_b_role)
  values(v_thread_id,'membership',p_membership_id,'matching_live_direct','active','member','member')
  on conflict on constraint message_thread_contexts_unique_source do update
    set relationship_type='matching_live_direct', status='active', ended_at=null;
  return v_thread_id;
end;
$$;


ALTER FUNCTION "public"."cpp_live_start_direct_internal"("p_membership_id" "uuid", "p_user_1" "uuid", "p_user_2" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_start_next_open_talk"() RETURNS TABLE("thread_id" "uuid", "requester_user_id" "uuid", "display_name" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_q public.live_open_talk_queue%rowtype; v_thread uuid; v_name text;
begin
  select mm.membership_id into v_membership_id
  from public.membership_members mm join public.memberships m on m.id=mm.membership_id
  where mm.user_id=auth.uid() and mm.status='active' and m.name='CPP' and m.membership_mode='matching'
  order by mm.created_at desc limit 1;
  if v_membership_id is null then raise exception 'CPP membership required'; end if;
  if not coalesce((select open_talk from public.live_member_preferences where membership_id=v_membership_id and user_id=auth.uid()),false) then raise exception 'OPEN TALK is off'; end if;
  if public.cpp_live_is_user_busy(v_membership_id,auth.uid()) then raise exception 'Finish your current conversation first'; end if;
  select * into v_q from public.live_open_talk_queue q where q.membership_id=v_membership_id and q.host_user_id=auth.uid() and q.status='waiting' order by q.created_at,q.id limit 1 for update;
  if v_q.id is null then raise exception 'No one is waiting'; end if;
  if public.cpp_live_is_user_busy(v_membership_id,v_q.requester_user_id) then raise exception 'The next person is currently in another conversation'; end if;
  v_thread:=public.cpp_live_start_direct_internal(v_membership_id,auth.uid(),v_q.requester_user_id);
  update public.live_open_talk_queue set status='served',resolved_at=now() where id=v_q.id;
  select coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER') into v_name
  from auth.users u left join public.parari_social_profiles sp on sp.user_id=u.id left join public.profiles p on p.user_id=u.id where u.id=v_q.requester_user_id;
  return query select v_thread,v_q.requester_user_id,v_name;
end;
$$;


ALTER FUNCTION "public"."cpp_live_start_next_open_talk"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_start_next_waiting"() RETURNS TABLE("thread_id" "uuid", "requester_user_id" "uuid", "display_name" "text")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare v_membership_id uuid; v_q public.live_open_talk_queue%rowtype; v_thread uuid; v_name text;
begin
  v_membership_id:=public.cpp_live_my_membership_id();
  if v_membership_id is null then raise exception 'CPP membership required'; end if;

  if not exists (
    select 1 from public.live_member_preferences p
    where p.membership_id=v_membership_id
      and p.user_id=auth.uid()
      and p.is_live=true
      and p.live_until>now()
      and p.last_seen_at>now()-interval '2 minutes'
      and coalesce(p.availability,'available')='available'
  ) then
    raise exception '離席中です。「話せます」に戻してから次の人と話してください。';
  end if;

  if public.cpp_live_is_user_busy(v_membership_id,auth.uid()) then raise exception 'Finish your current conversation first'; end if;
  select q.* into v_q from public.live_open_talk_queue q
  where q.membership_id=v_membership_id and q.host_user_id=auth.uid() and q.status='waiting'
  order by q.created_at,q.id limit 1 for update;
  if v_q.id is null then raise exception 'No confirmed waiting member'; end if;
  if public.cpp_live_is_user_busy(v_membership_id,v_q.requester_user_id) then raise exception 'The next person is currently in another conversation'; end if;
  if not exists(select 1 from public.live_member_preferences p where p.membership_id=v_membership_id and p.user_id=v_q.requester_user_id and p.is_live=true and p.live_until>now() and p.last_seen_at>now()-interval '2 minutes') then
    update public.live_open_talk_queue q set status='skipped',resolved_at=now() where q.id=v_q.id;
    perform public.cpp_live_rebalance_person_queue(auth.uid());
    raise exception 'The next person is no longer available in LIVE';
  end if;
  if not exists(select 1 from public.live_member_preferences p where p.membership_id=v_membership_id and p.user_id=v_q.requester_user_id and p.is_live=true and p.live_until>now() and p.last_seen_at>now()-interval '2 minutes' and coalesce(p.availability,'available')='available') then
    raise exception '次の人は現在離席中です。戻るまで順番を保留します。';
  end if;
  v_thread:=public.cpp_live_start_direct_internal(v_membership_id,auth.uid(),v_q.requester_user_id);
  update public.message_thread_contexts c
  set live_owner_user_id=auth.uid(),live_mode='private'
  where c.thread_id=v_thread and c.context_type='membership' and c.context_id=v_membership_id;
  update public.live_open_talk_queue q set status='served',resolved_at=now() where q.id=v_q.id;
  perform public.cpp_live_rebalance_person_queue(auth.uid());
  select coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),nullif(p.username,''),'PARARI USER') into v_name
  from auth.users u left join public.parari_social_profiles sp on sp.user_id=u.id left join public.profiles p on p.user_id=u.id
  where u.id=v_q.requester_user_id;
  return query select v_thread,v_q.requester_user_id,v_name;
end;
$$;


ALTER FUNCTION "public"."cpp_live_start_next_waiting"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_live_upcoming_events"() RETURNS TABLE("id" "uuid", "title" "text", "starts_at" timestamp with time zone, "ends_at" timestamp with time zone, "source_timezone" "text", "audience" "text"[], "can_enter" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 WITH identity AS (
   SELECT CASE
     WHEN EXISTS (SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=auth.uid() AND u.mode='admin') THEN 'admin'
     WHEN EXISTS (SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=auth.uid()) THEN 'alumni'
     WHEN EXISTS (SELECT 1 FROM cpp_private.mode_users u WHERE u.user_id=auth.uid()) THEN
       (SELECT u.mode FROM cpp_private.mode_users u WHERE u.user_id=auth.uid())
     WHEN EXISTS (SELECT 1 FROM public.cpp_matching_context() c WHERE c.organization_key='CPP-R') THEN 'researcher'
     WHEN EXISTS (SELECT 1 FROM public.cpp_matching_context() c WHERE c.organization_key='CPP-C') THEN 'company'
     ELSE 'none'
   END AS live_role
 )
 SELECT e.id,e.title,e.starts_at,e.ends_at,e.source_timezone,e.audience,
   (now()>=e.starts_at AND now()<e.ends_at AND (
    identity.live_role='admin' OR
    (NOT e.is_development AND identity.live_role=ANY(e.audience))
   )) can_enter
 FROM public.cpp_live_events e CROSS JOIN identity
 WHERE e.status='scheduled'
   AND (NOT e.is_development OR identity.live_role='admin')
   AND e.ends_at>=now() AND e.starts_at<now()+interval '90 days'
 ORDER BY e.starts_at ASC LIMIT 30;
$$;


ALTER FUNCTION "public"."cpp_live_upcoming_events"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_matching_context"() RETURNS TABLE("membership_id" "uuid", "organization_id" "uuid", "organization_key" "text", "view_organization_id" "uuid", "view_organization_key" "text", "joined_at" timestamp with time zone)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
WITH special AS (
 SELECT m.id membership_id, own_org.id organization_id, own_org.organization_key,
        other_org.id view_organization_id, other_org.organization_key view_organization_key,
        now() joined_at
 FROM cpp_private.mode_users u
 CROSS JOIN LATERAL (
   SELECT id FROM public.memberships WHERE name='CPP' AND membership_mode='matching'
   ORDER BY created_at DESC LIMIT 1
 ) m
 JOIN public.membership_organizations own_org
   ON own_org.membership_id=m.id
  AND own_org.organization_key=CASE u.mode WHEN 'researcher' THEN 'CPP-R' ELSE 'CPP-C' END
 JOIN public.membership_organizations other_org
   ON other_org.membership_id=m.id
  AND other_org.organization_key=CASE u.mode WHEN 'researcher' THEN 'CPP-C' ELSE 'CPP-R' END
 WHERE u.user_id=auth.uid() AND u.mode IN ('researcher','company')
), normal AS (
 SELECT mm.membership_id, mm.organization_id, own_org.organization_key,
        mm.view_organization_id, view_org.organization_key, mm.created_at
 FROM public.membership_members mm
 JOIN public.memberships m ON m.id=mm.membership_id AND m.name='CPP' AND m.membership_mode='matching'
 LEFT JOIN public.membership_organizations own_org ON own_org.id=mm.organization_id
 LEFT JOIN public.membership_organizations view_org ON view_org.id=mm.view_organization_id
 WHERE mm.user_id=auth.uid()
   AND mm.status='active'
   AND (own_org.organization_key<>'CPP-R' OR cardinality(cpp_private.researcher_missing_fields(auth.uid()))=0)
   AND (own_org.organization_key<>'CPP-R'
        OR NOT EXISTS (SELECT 1 FROM public.cpp_alumni a WHERE a.user_id=auth.uid())
        OR EXISTS (SELECT 1 FROM cpp_private.alumni_participation p
                   WHERE p.user_id=auth.uid() AND p.choice='researcher'))
 ORDER BY mm.created_at DESC LIMIT 1
)
SELECT * FROM special
UNION ALL
SELECT * FROM normal
WHERE NOT EXISTS (
 SELECT 1 FROM cpp_private.mode_users WHERE user_id=auth.uid()
);
$$;


ALTER FUNCTION "public"."cpp_matching_context"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_matching_live_profiles"("p_target_user_ids" "uuid"[]) RETURNS TABLE("user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "topics" "text"[], "intro" "text", "organization_key" "text", "joined_at" timestamp with time zone, "can_view_deep" boolean, "deep_kind" "text", "deep_target_id" "uuid")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with viewer as (
 select membership_id,organization_id,view_organization_id from public.cpp_matching_context()
  )
  select
    target.user_id,
    coalesce(nullif(sp.display_name, ''), nullif(p.display_name, ''), nullif(p.username, ''), 'PARARI USER') as display_name,
    coalesce(sp.photo_url, p.avatar_url) as photo_url,
    sp.affiliation,
    sp.role_title,
    coalesce(sp.topics, '{}'::text[]) as topics,
    sp.intro,
    org.organization_key,
    target.created_at as joined_at,
    (org.id = v.view_organization_id) as can_view_deep,
    case
      when org.id <> v.view_organization_id then null
      when org.organization_key = 'CPP-R' then 'researcher'
      when org.organization_key = 'CPP-C' then 'company'
      else null
    end as deep_kind,
    case
      when org.id <> v.view_organization_id then null
      when org.organization_key = 'CPP-R' then target.user_id
      when org.organization_key = 'CPP-C' then tc.company_id
      else null
    end as deep_target_id
  from viewer v
  join public.membership_members target
    on target.membership_id = v.membership_id
   and target.status = 'active'
   and target.organization_id is not null
   and target.user_id = any(coalesce(p_target_user_ids, '{}'::uuid[]))
   and (target.user_id = auth.uid() or not cpp_private.is_operator_account(target.user_id))
   and target.organization_id in (v.organization_id, v.view_organization_id)
  left join cpp_private.mode_users mode_user on mode_user.user_id=target.user_id
  join public.membership_organizations org on org.membership_id=target.membership_id and org.organization_key=case mode_user.mode when 'researcher' then 'CPP-R' when 'company' then 'CPP-C' else (select organization_key from public.membership_organizations where id=target.organization_id) end
  left join public.parari_social_profiles sp on sp.user_id = target.user_id
  left join public.profiles p on p.user_id = target.user_id
  left join lateral (
    select cm.company_id
    from public.cpp_company_members cm
    where cm.user_id = target.user_id
      and cm.role in ('owner','editor')
    order by cm.created_at
    limit 1
  ) tc on true;
$$;


ALTER FUNCTION "public"."cpp_matching_live_profiles"("p_target_user_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_matching_member_social_profile"("p_target_user_id" "uuid") RETURNS TABLE("user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "topics" "text"[], "intro" "text", "organization_key" "text", "joined_at" timestamp with time zone, "can_view_deep" boolean, "deep_kind" "text", "deep_target_id" "uuid")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with viewer as (
    select membership_id,organization_id,view_organization_id from public.cpp_matching_context()
  ), target as (
    select mm.*
    from viewer v
    join public.membership_members mm on mm.membership_id = v.membership_id
    where mm.user_id = p_target_user_id
      and mm.status = 'active'
      and mm.organization_id is not null
      and (mm.organization_id = v.organization_id or mm.organization_id = v.view_organization_id)
    limit 1
  ), target_company as (
    select cm.company_id
    from public.cpp_company_members cm
    where cm.user_id = p_target_user_id
      and cm.role in ('owner','editor')
    order by cm.created_at
    limit 1
  )
  select
    t.user_id,
    coalesce(nullif(sp.display_name, ''), nullif(p.display_name, ''), nullif(p.username, ''), 'PARARI USER') as display_name,
    coalesce(sp.photo_url, p.avatar_url) as photo_url,
    sp.affiliation,
    sp.role_title,
    coalesce(sp.topics, '{}'::text[]) as topics,
    sp.intro,
    org.organization_key,
    t.created_at,
    (t.organization_id = v.view_organization_id) as can_view_deep,
    case
      when t.organization_id <> v.view_organization_id then null
      when org.organization_key = 'CPP-R' then 'researcher'
      when org.organization_key = 'CPP-C' then 'company'
      else null
    end as deep_kind,
    case
      when t.organization_id <> v.view_organization_id then null
      when org.organization_key = 'CPP-R' then t.user_id
      when org.organization_key = 'CPP-C' then tc.company_id
      else null
    end as deep_target_id
  from target t
  join viewer v on true
  join public.membership_organizations org on org.id = t.organization_id
  left join public.parari_social_profiles sp on sp.user_id = t.user_id
  left join public.profiles p on p.user_id = t.user_id
  left join target_company tc on true
  where auth.uid() is not null and not cpp_private.is_operator_account(t.user_id) and (org.organization_key <> 'CPP-R' or (
    exists (select 1 from public.cpp_profiles rp
            where rp.user_id=t.user_id and rp.visibility='published')
    and cpp_security.can_read_researcher(t.user_id)
  ));
$$;


ALTER FUNCTION "public"."cpp_matching_member_social_profile"("p_target_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_matching_visible_members"() RETURNS TABLE("user_id" "uuid", "display_name" "text", "photo_url" "text", "affiliation" "text", "role_title" "text", "topics" "text"[], "intro" "text", "joined_at" timestamp with time zone, "organization_key" "text", "social_profile_complete" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  with viewer as (
    select membership_id,view_organization_id from public.cpp_matching_context()
  )
  select
    target.user_id,
    coalesce(nullif(sp.display_name, ''), nullif(p.display_name, ''), nullif(p.username, ''), 'PARARI USER') as display_name,
    coalesce(sp.photo_url, p.avatar_url) as photo_url,
    sp.affiliation,
    sp.role_title,
    coalesce(sp.topics, '{}'::text[]) as topics,
    sp.intro,
    target.created_at as joined_at,
    org.organization_key,
    (sp.user_id is not null and nullif(sp.display_name, '') is not null) as social_profile_complete
  from viewer v
  join public.membership_members target
    on target.membership_id = v.membership_id
   and target.organization_id = v.view_organization_id
   and target.status = 'active'
  join public.membership_organizations org on org.id = target.organization_id
  left join public.parari_social_profiles sp on sp.user_id = target.user_id
  left join public.profiles p on p.user_id = target.user_id
  where auth.uid() is not null and target.user_id <> auth.uid() and not cpp_private.is_operator_account(target.user_id)
    and (org.organization_key <> 'CPP-R' or (
      exists (select 1 from public.cpp_profiles rp
              where rp.user_id=target.user_id and rp.visibility='published')
      and cpp_security.can_read_researcher(target.user_id)
    ));
$$;


ALTER FUNCTION "public"."cpp_matching_visible_members"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_block"("p_user" "uuid", "p_block" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 if p_user is null or p_user=me or p_block is null then raise exception 'Invalid block'; end if;
 perform cpp_private.message_pair_lock(p_user);
 if p_block then insert into cpp_private.message_blocks(owner_id,blocked_id) values(me,p_user) on conflict do nothing;
 else delete from cpp_private.message_blocks where owner_id=me and blocked_id=p_user; end if;
end $$;


ALTER FUNCTION "public"."cpp_message_block"("p_user" "uuid", "p_block" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_blocks"() RETURNS TABLE("user_id" "uuid", "display_name" "text")
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 return query select b.blocked_id,coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),p.username,'CPP参加者')::text from cpp_private.message_blocks b left join public.profiles p on p.user_id=b.blocked_id left join public.parari_social_profiles sp on sp.user_id=b.blocked_id where b.owner_id=me;
end $$;


ALTER FUNCTION "public"."cpp_message_blocks"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_history"("p_thread" "uuid", "p_before" bigint DEFAULT NULL::bigint) RETURNS TABLE("id" bigint, "sender_id" "uuid", "body" "text", "exception_delivery" boolean, "created_at" timestamp with time zone)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 if not exists(select 1 from cpp_private.message_threads t where t.id=p_thread and me in(t.user_a,t.user_b)) then raise exception 'この会話は閲覧できません' using errcode='42501'; end if;
 return query select m.id,m.sender_id,m.body,m.exception_delivery,m.created_at from cpp_private.messages m where m.thread_id=p_thread and (p_before is null or m.id<p_before) order by m.id desc limit 100;
end $$;


ALTER FUNCTION "public"."cpp_message_history"("p_thread" "uuid", "p_before" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_inbox"() RETURNS TABLE("thread_id" "uuid", "other_id" "uuid", "display_name" "text", "last_body" "text", "updated_at" timestamp with time zone, "unread" bigint, "pending_exception" boolean, "waiting_for_reply" boolean, "blocked_by_me" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 return query select t.id,o.user_id,coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),p.username,'CPP参加者')::text,
 (select m.body from cpp_private.messages m where m.thread_id=t.id order by m.id desc limit 1),t.updated_at,
 (select count(*) from cpp_private.messages m where m.thread_id=t.id and m.sender_id<>me and m.id>case when t.user_a=me then t.read_a else t.read_b end),
 t.pending_exception,t.pending_exception and t.started_by=me,
 exists(select 1 from cpp_private.message_blocks b where b.owner_id=me and b.blocked_id=o.user_id)
 from cpp_private.message_threads t cross join lateral(select case when t.user_a=me then t.user_b else t.user_a end user_id) o
 left join public.profiles p on p.user_id=o.user_id left join public.parari_social_profiles sp on sp.user_id=o.user_id
 where me in(t.user_a,t.user_b) order by t.updated_at desc;
end $$;


ALTER FUNCTION "public"."cpp_message_inbox"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_mark_read"("p_thread" "uuid", "p_last_id" bigint) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 if not exists(select 1 from cpp_private.messages where thread_id=p_thread and id=p_last_id) then return; end if;
 update cpp_private.message_threads set read_a=case when user_a=me then greatest(read_a,p_last_id) else read_a end,read_b=case when user_b=me then greatest(read_b,p_last_id) else read_b end where id=p_thread and me in(user_a,user_b);
 if not found then raise exception 'この会話は閲覧できません' using errcode='42501'; end if;
end $$;


ALTER FUNCTION "public"."cpp_message_mark_read"("p_thread" "uuid", "p_last_id" bigint) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_send"("p_recipient" "uuid", "p_body" "text", "p_override" boolean DEFAULT false) RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user(); t cpp_private.message_threads%rowtype; accepts boolean; warned boolean:=false;
begin
 if p_recipient is null or p_recipient=me then raise exception '相手を選択してください'; end if;
 if length(trim(coalesce(p_body,''))) not between 1 and 4000 then raise exception '本文は1〜4000文字で入力してください'; end if;
 perform cpp_private.message_pair_lock(p_recipient);
 if not cpp_private.message_eligible(me) or not cpp_private.message_eligible(p_recipient) then raise exception '現在は同窓会登録者同士で利用できます' using errcode='42501'; end if;
 if exists(select 1 from cpp_private.message_blocks b where (b.owner_id=me and b.blocked_id=p_recipient) or (b.owner_id=p_recipient and b.blocked_id=me)) then raise exception 'この相手には送信できません' using errcode='42501'; end if;
 select * into t from cpp_private.message_threads where user_a=least(me,p_recipient) and user_b=greatest(me,p_recipient) for update;
 if t.id is null then
  select coalesce((select accepting from cpp_private.message_preferences where user_id=p_recipient),true) into accepts;
  if not accepts and not coalesce(p_override,false) then raise exception '受付停止中です。最初の1通を送るには確認してください' using errcode='P0002'; end if;
  warned:=not accepts;
  insert into cpp_private.message_threads(user_a,user_b,started_by,pending_exception) values(least(me,p_recipient),greatest(me,p_recipient),me,warned) returning * into t;
 elsif t.pending_exception then
  if t.started_by=me then raise exception '返信があるまで追加送信できません'; end if;
  update cpp_private.message_threads set pending_exception=false where id=t.id;
 end if;
 insert into cpp_private.messages(thread_id,sender_id,body,exception_delivery) values(t.id,me,trim(p_body),warned);
 update cpp_private.message_threads set updated_at=clock_timestamp() where id=t.id;
 return t.id;
end $$;


ALTER FUNCTION "public"."cpp_message_send"("p_recipient" "uuid", "p_body" "text", "p_override" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_set_accepting"("p_accepting" boolean) RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 if p_accepting is null then raise exception 'Invalid setting'; end if;
 insert into cpp_private.message_preferences(user_id,accepting) values(me,p_accepting) on conflict(user_id) do update set accepting=excluded.accepting;
end $$;


ALTER FUNCTION "public"."cpp_message_set_accepting"("p_accepting" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_settings"() RETURNS TABLE("accepting" boolean, "eligible" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 return query select coalesce((select p.accepting from cpp_private.message_preferences p where p.user_id=me),true),cpp_private.message_eligible(me);
end $$;


ALTER FUNCTION "public"."cpp_message_settings"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_targets"("p_user_ids" "uuid"[]) RETURNS TABLE("user_id" "uuid", "display_name" "text", "accepting" boolean, "blocked_by_me" boolean, "existing" boolean)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user();
begin
 if not cpp_private.message_eligible(me) then return; end if;
 return query select a.user_id,coalesce(nullif(sp.display_name,''),nullif(p.display_name,''),p.username,'CPP参加者')::text,
 coalesce(pref.accepting,true),exists(select 1 from cpp_private.message_blocks b where b.owner_id=me and b.blocked_id=a.user_id),
 exists(select 1 from cpp_private.message_threads t where t.user_a=least(me,a.user_id) and t.user_b=greatest(me,a.user_id))
 from public.cpp_alumni a left join public.profiles p on p.user_id=a.user_id
 left join public.parari_social_profiles sp on sp.user_id=a.user_id
 left join cpp_private.message_preferences pref on pref.user_id=a.user_id
 where a.user_id=any(p_user_ids) and cardinality(p_user_ids)<=200 and not cpp_private.is_operator_account(a.user_id);
end $$;


ALTER FUNCTION "public"."cpp_message_targets"("p_user_ids" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_message_unread"() RETURNS bigint
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=cpp_private.require_message_user(); result bigint;
begin
 select count(*) into result from cpp_private.messages m join cpp_private.message_threads t on t.id=m.thread_id
 where me in(t.user_a,t.user_b) and m.sender_id<>me and m.id>case when t.user_a=me then t.read_a else t.read_b end;
 return result;
end $$;


ALTER FUNCTION "public"."cpp_message_unread"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_mode_status"() RETURNS TABLE("mode" "text", "can_switch" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 select u.mode,true from cpp_private.mode_users u where u.user_id=auth.uid();
$$;


ALTER FUNCTION "public"."cpp_mode_status"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_mode_users"() RETURNS TABLE("user_id" "uuid", "username" "text", "protected" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 perform cpp_private.require_admin_mode();
 return query select u.user_id,p.username::text,u.protected from cpp_private.mode_users u join public.profiles p on p.user_id=u.user_id order by u.protected desc,p.username;
end $$;


ALTER FUNCTION "public"."cpp_mode_users"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_move_research_summary"("p_summary_id" "uuid", "p_direction" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public'
    AS $$
declare
  v_user_id uuid := auth.uid();
  v_current_slot smallint;
  v_target_id uuid;
  v_target_slot smallint;
begin
  if v_user_id is null then
    raise exception 'Authentication required';
  end if;

  if p_direction not in ('up', 'down') then
    raise exception 'Invalid direction';
  end if;

  select slot
    into v_current_slot
  from public.cpp_research_summaries
  where id = p_summary_id
    and user_id = v_user_id;

  if v_current_slot is null then
    return;
  end if;

  if p_direction = 'up' then
    select id, slot
      into v_target_id, v_target_slot
    from public.cpp_research_summaries
    where user_id = v_user_id
      and slot < v_current_slot
    order by slot desc
    limit 1;
  else
    select id, slot
      into v_target_id, v_target_slot
    from public.cpp_research_summaries
    where user_id = v_user_id
      and slot > v_current_slot
    order by slot asc
    limit 1;
  end if;

  if v_target_id is null then
    return;
  end if;

  set constraints cpp_research_summaries_user_id_slot_key deferred;

  update public.cpp_research_summaries
  set slot = case
    when id = p_summary_id then v_target_slot
    when id = v_target_id then v_current_slot
    else slot
  end,
  updated_at = now()
  where user_id = v_user_id
    and id in (p_summary_id, v_target_id);
end;
$$;


ALTER FUNCTION "public"."cpp_move_research_summary"("p_summary_id" "uuid", "p_direction" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_prepare_alumni_test"("p_test_user" "uuid", "p_scenario" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=auth.uid(); registered uuid; mid uuid; own_org uuid; other_org uuid; label text;
begin
 perform cpp_private.require_admin_mode();
 if p_scenario is null or p_scenario not in ('alumni','researcher_pending','researcher_approved') then raise exception 'テストする立場が正しくありません。'; end if;
 if p_test_user is null or p_test_user=me or exists(select 1 from cpp_private.mode_users where user_id=p_test_user) or public.cpp_is_staff(p_test_user) then raise exception '専用テストアカウントのみ利用できます。' using errcode='42501'; end if;
 -- Server-managed app metadata cannot be set by a general member.
 if not exists(select 1 from auth.users where id=p_test_user and raw_app_meta_data->>'cpp_test_owner'=me::text) then raise exception '他の利用者のアカウントは使えません。' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,1));
 select test_user_id into registered from cpp_private.alumni_test_accounts where operator_user_id=me;
 if registered is not null and registered<>p_test_user then raise exception '別のテスト開始処理が完了しました。もう一度お試しください。'; end if;
 if exists(select 1 from public.live_member_preferences where user_id in (me,p_test_user) and is_live and live_until>now()) then raise exception 'LIVEから退出してからテストを開始してください。'; end if;
 insert into cpp_private.alumni_test_accounts(operator_user_id,test_user_id) values(me,p_test_user) on conflict(operator_user_id) do nothing;
 label:='CPP テスト会員 '||left(me::text,8);
 insert into public.profiles(user_id,username,display_name) values(p_test_user,'cpp-test-'||left(replace(p_test_user::text,'-',''),20),label)
 on conflict(user_id) do update set display_name=excluded.display_name;
 insert into public.parari_social_profiles(user_id,display_name,affiliation,role_title,intro)
 values(p_test_user,label,'動作確認用','テスト会員','CPPの操作確認用アカウントです。')
 on conflict(user_id) do nothing;
 insert into public.cpp_alumni(user_id,participation_year,participation_location,cpp_memory)
 values(p_test_user,2015,'テスト用','CPPの操作確認用アカウントです。') on conflict(user_id) do nothing;
 insert into cpp_private.alumni_participation(user_id,choice)
 values(p_test_user,case when p_scenario='alumni' then 'alumni' else 'researcher' end)
 on conflict(user_id) do update set choice=excluded.choice,paused_membership_id=null,updated_at=now();
 update public.cpp_profiles set visibility='draft',updated_at=now() where user_id=p_test_user;
 update public.membership_members mm set status='pending',updated_at=now()
 from public.memberships m,public.membership_organizations o
 where mm.user_id=p_test_user and m.id=mm.membership_id and m.name='CPP' and m.membership_mode='matching'
 and o.id=mm.organization_id and o.organization_key='CPP-R';
 -- Reset only this dedicated fixture's entry fields; never grant membership directly.
 if p_scenario<>'alumni' then
  insert into public.cpp_profiles(user_id,public_name,degree_status,degree_level,degree_institution,degree_date)
  values(p_test_user,label,'obtained','doctorate','テスト用大学','2015-03-31')
  on conflict(user_id) do update set public_name=excluded.public_name,degree_status=excluded.degree_status,
    degree_level=excluded.degree_level,degree_institution=excluded.degree_institution,degree_date=excluded.degree_date;
  insert into public.cpp_private_contacts(user_id,email,phone,address)
  values(p_test_user,'cpp-test@example.invalid',case when p_scenario='researcher_approved' then '000-0000-0000' else null end,'テスト用住所')
  on conflict(user_id) do update set email=excluded.email,phone=excluded.phone,address=excluded.address;
 end if;
 perform cpp_private.sync_researcher_membership(p_test_user);
end $$;


ALTER FUNCTION "public"."cpp_prepare_alumni_test"("p_test_user" "uuid", "p_scenario" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_register_company_with_code"("p_code" "text", "p_company_name" "text") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'extensions', 'pg_temp'
    AS $$
declare
  v_user_id uuid := auth.uid();
  v_normalized text;
  v_invite_id uuid;
  v_company_id uuid;
  v_company_name text := nullif(trim(p_company_name), '');
begin
  if v_user_id is null then
    raise exception 'Login required';
  end if;

  if v_company_name is null then
    raise exception 'Company name is required';
  end if;

  if exists (
    select 1
    from public.cpp_company_members m
    where m.user_id = v_user_id
      and m.role in ('owner', 'editor')
  ) then
    raise exception 'You already manage a CPP company';
  end if;

  v_normalized := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));

  select i.id
    into v_invite_id
  from public.cpp_company_registration_invites i
  where i.code_hash = encode(digest(v_normalized, 'sha256'), 'hex')
    and i.used_at is null
    and i.revoked_at is null
    and i.expires_at > now()
  for update;

  if v_invite_id is null then
    raise exception 'Invalid, expired, or already used invitation code';
  end if;

  insert into public.cpp_companies (
    created_by_user_id,
    name,
    visibility
  ) values (
    v_user_id,
    v_company_name,
    'draft'
  )
  returning id into v_company_id;

  insert into public.cpp_company_members (
    company_id,
    user_id,
    role
  ) values (
    v_company_id,
    v_user_id,
    'owner'
  );

  update public.cpp_company_registration_invites
  set used_at = now(),
      used_by_user_id = v_user_id,
      company_id = v_company_id
  where id = v_invite_id;

  return v_company_id;
end;
$$;


ALTER FUNCTION "public"."cpp_register_company_with_code"("p_code" "text", "p_company_name" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_remove_mode_user"("p_user_id" "uuid") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
 perform cpp_private.require_admin_mode();
 if p_user_id=auth.uid() then raise exception '自分自身は削除できません'; end if;
 delete from cpp_private.mode_users where user_id=p_user_id;
end $$;


ALTER FUNCTION "public"."cpp_remove_mode_user"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_researcher_news"("p_manage" boolean DEFAULT false, "p_limit" integer DEFAULT 20, "p_offset" integer DEFAULT 0) RETURNS "jsonb"
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_items jsonb; v_total bigint; v_admin boolean := cpp_private.alumni_is_admin();
begin
  if not cpp_private.researcher_news_can_read() or (p_manage is true and not v_admin) then
    raise exception '研究者向けのお知らせを閲覧する権限がありません。' using errcode='42501';
  end if;
  if p_manage is null or p_limit is null or p_limit not between 1 and 100 or p_offset is null or p_offset < 0 then
    raise exception 'Invalid pagination' using errcode='22023';
  end if;
  select count(*) into v_total from public.cpp_researcher_announcements where p_manage or status='published';
  select coalesce(jsonb_agg(to_jsonb(x) order by x.is_important desc,x.published_at desc nulls last,x.created_at desc,x.id desc),'[]'::jsonb)
    into v_items from (
      select id,title,body,status,is_important,created_at,updated_at,published_at
      from public.cpp_researcher_announcements where p_manage or status='published'
      order by is_important desc,published_at desc nulls last,created_at desc,id desc limit p_limit offset p_offset
    ) x;
  return jsonb_build_object('items',v_items,'total',v_total,'can_manage',v_admin);
end $$;


ALTER FUNCTION "public"."cpp_researcher_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_researcher_registration_status"() RETURNS TABLE("profile_exists" boolean, "required_complete" boolean, "missing_fields" "text"[], "participating" boolean, "admitted" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 select exists(select 1 from public.cpp_profiles where user_id=auth.uid()),
 cardinality(cpp_private.researcher_missing_fields(auth.uid()))=0,
 cpp_private.researcher_missing_fields(auth.uid()),
 not exists(select 1 from public.cpp_alumni where user_id=auth.uid()) or exists(select 1 from cpp_private.alumni_participation where user_id=auth.uid() and choice='researcher'),
 exists(select 1 from public.cpp_matching_context() where organization_key='CPP-R')
 where auth.uid() is not null;
$$;


ALTER FUNCTION "public"."cpp_researcher_registration_status"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_revoke_company_consultant"("p_company_id" "uuid", "p_user_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if auth.uid() is null or not public.cpp_is_company_owner(p_company_id, auth.uid()) then
    raise exception 'company owner access required';
  end if;

  delete from public.cpp_company_members
  where company_id = p_company_id
    and user_id = p_user_id
    and role = 'consultant';

  delete from public.cpp_consultant_active_company
  where user_id = p_user_id
    and company_id = p_company_id;

  return true;
end;
$$;


ALTER FUNCTION "public"."cpp_revoke_company_consultant"("p_company_id" "uuid", "p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_revoke_company_registration_code"("p_invite_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if auth.uid() is null or not public.cpp_is_staff(auth.uid()) then
    raise exception 'CPP staff access required';
  end if;

  update public.cpp_company_registration_invites
  set revoked_at = now()
  where id = p_invite_id
    and used_at is null
    and revoked_at is null;

  return found;
end;
$$;


ALTER FUNCTION "public"."cpp_revoke_company_registration_code"("p_invite_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_save_profile_and_badge"("p_profile" "jsonb", "p_badge" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_user uuid := auth.uid();
begin
  if v_user is null then raise exception 'Login required'; end if;
  if nullif(btrim(p_profile->>'public_name'), '') is null then raise exception '氏名を入力してください'; end if;
  update public.cpp_profiles set
    public_name = p_profile->>'public_name', photo_path = p_profile->>'photo_path',
    degree_level = p_profile->>'degree_level', degree_status = p_profile->>'degree_status',
    degree_text = p_profile->>'degree_text', degree_institution = p_profile->>'degree_institution',
    degree_date = nullif(p_profile->>'degree_date', '')::date,
    affiliation = p_profile->>'affiliation', position_title = p_profile->>'position_title', updated_at = now()
  where user_id = v_user;
  if not found then raise exception 'Researcher registration required'; end if;
  insert into public.parari_social_profiles(user_id, display_name, photo_url, affiliation, role_title, topics, intro)
  values(v_user, p_profile->>'public_name', p_badge->>'photo_url', p_profile->>'affiliation', p_profile->>'position_title',
    array(select jsonb_array_elements_text(coalesce(p_badge->'topics', '[]'::jsonb))), p_badge->>'intro')
  on conflict(user_id) do update set display_name = excluded.display_name, photo_url = excluded.photo_url,
    affiliation = excluded.affiliation, role_title = excluded.role_title, topics = excluded.topics, intro = excluded.intro;
end;
$$;


ALTER FUNCTION "public"."cpp_save_profile_and_badge"("p_profile" "jsonb", "p_badge" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_save_researcher_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean DEFAULT false, "p_id" "uuid" DEFAULT NULL::"uuid") RETURNS "uuid"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare v_id uuid;
begin
  perform cpp_private.require_admin_mode();
  if p_title is null or char_length(btrim(p_title)) not between 1 and 120
    or p_body is null or char_length(btrim(p_body)) not between 1 and 10000
    or p_status is null or p_status not in ('draft','published') or p_important is null then
    raise exception 'タイトル・本文・公開状態を確認してください。' using errcode='22023';
  end if;
  if p_id is null then
    insert into public.cpp_researcher_announcements(title,body,status,is_important,created_by,published_at)
      values(btrim(p_title),btrim(p_body),p_status,p_important,auth.uid(),case when p_status='published' then clock_timestamp() end)
      returning id into v_id;
  else
    update public.cpp_researcher_announcements set title=btrim(p_title),body=btrim(p_body),status=p_status,is_important=p_important,
      updated_at=clock_timestamp(),published_at=case when p_status='published' then coalesce(published_at,clock_timestamp()) else published_at end
      where id=p_id returning id into v_id;
    if v_id is null then raise exception 'お知らせが見つかりません。' using errcode='22023'; end if;
  end if;
  return v_id;
end $$;


ALTER FUNCTION "public"."cpp_save_researcher_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_set_active_consultant_company"("p_company_id" "uuid") RETURNS boolean
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  v_uid uuid := auth.uid();
begin
  if v_uid is null then
    raise exception 'authentication required';
  end if;

  if not exists (
    select 1 from public.cpp_company_members m
    where m.company_id = p_company_id
      and m.user_id = v_uid
      and m.role = 'consultant'
      and (m.access_expires_at is null or m.access_expires_at > now())
  ) then
    raise exception 'active consultant access not found';
  end if;

  insert into public.cpp_consultant_active_company(user_id, company_id, updated_at)
  values (v_uid, p_company_id, now())
  on conflict (user_id) do update
    set company_id = excluded.company_id,
        updated_at = now();

  return true;
end;
$$;


ALTER FUNCTION "public"."cpp_set_active_consultant_company"("p_company_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_set_alumni_participation"("p_choice" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
declare me uuid:=auth.uid(); prior_choice text;
begin
 if me is null or not exists(select 1 from public.cpp_alumni where user_id=me) then raise exception '同窓会への登録が必要です。'; end if;
 if p_choice is null or p_choice not in ('alumni','researcher') then raise exception '参加設定が正しくありません。'; end if;
 if exists(select 1 from cpp_private.mode_users where user_id=me) then raise exception '運営用アカウントは表示モードを利用してください。'; end if;
 perform pg_advisory_xact_lock(hashtextextended(me::text,0));
 select choice into prior_choice from cpp_private.alumni_participation where user_id=me;
 if prior_choice is distinct from p_choice and exists(select 1 from public.live_member_preferences where user_id=me and is_live and live_until>now()) then raise exception 'LIVEから退出してから参加設定を変更してください。'; end if;
 if exists(select 1 from public.membership_members mm join public.memberships m on m.id=mm.membership_id join public.membership_organizations o on o.id=mm.organization_id where mm.user_id=me and m.name='CPP' and m.membership_mode='matching' and o.organization_key='CPP-C') then raise exception '企業会員の参加設定は個別にお問い合わせください。'; end if;
 insert into cpp_private.alumni_participation(user_id,choice) values(me,p_choice)
 on conflict(user_id) do update set choice=excluded.choice,updated_at=now();
 update cpp_private.alumni_participation set paused_membership_id=null where user_id=me;
 if p_choice='alumni' then
  update public.cpp_profiles set visibility='draft',published_at=null where user_id=me and visibility<>'draft';
 end if;
end $$;


ALTER FUNCTION "public"."cpp_set_alumni_participation"("p_choice" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_set_history_sort_order"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if new.event_date is not null then
    new.sort_order := to_char(new.event_date, 'YYYYMMDD')::integer;
  elsif new.start_year is not null then
    new.sort_order := (new.start_year::integer * 10000) + (coalesce(new.start_month, 1)::integer * 100) + 1;
  else
    new.sort_order := 99991231;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."cpp_set_history_sort_order"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."cpp_set_mode"("p_mode" "text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT EXISTS (
    SELECT 1 FROM cpp_private.mode_users WHERE user_id = auth.uid()
  ) THEN
    RAISE EXCEPTION 'モード切替権限がありません' USING errcode='42501';
  END IF;
  IF p_mode IS NULL OR p_mode NOT IN ('researcher','company','admin','alumni') THEN
    RAISE EXCEPTION 'Invalid mode';
  END IF;
  IF EXISTS (
    SELECT 1 FROM public.live_member_preferences
    WHERE user_id=auth.uid() AND is_live AND live_until>now()
  ) THEN
    RAISE EXCEPTION 'LIVEから退出してからモードを切り替えてください';
  END IF;
  UPDATE cpp_private.mode_users SET mode=p_mode WHERE user_id=auth.uid();
END $$;


ALTER FUNCTION "public"."cpp_set_mode"("p_mode" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_application_entry_atomic"("p_application_id" "uuid", "p_application_version" integer, "p_application_snapshot" "jsonb", "p_answers" "jsonb", "p_capacity_limit" integer, "p_user_id" "uuid", "p_applicant_name" "text", "p_applicant_email" "text", "p_calendar_occurrence_id" "uuid", "p_form_submission_id" "uuid") RETURNS "public"."application_entries"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_entry public.application_entries%rowtype;
  v_count integer := 0;
  v_application_check_in_started_at timestamptz;
  v_occurrence_check_in_started_at timestamptz;
begin
  if p_capacity_limit is not null and p_capacity_limit < 0 then
    raise exception 'application_capacity_limit_invalid'
      using errcode = '22023';
  end if;

  select a.check_in_started_at
  into v_application_check_in_started_at
  from public.applications a
  where a.id = p_application_id
  for update;

  if not found then
    raise exception 'application_not_found'
      using errcode = 'P0002';
  end if;

  if p_calendar_occurrence_id is null
     and v_application_check_in_started_at is not null then
    raise exception 'application_check_in_started'
      using errcode = 'P0001';
  end if;

  if p_calendar_occurrence_id is not null then
    select o.check_in_started_at
    into v_occurrence_check_in_started_at
    from public.calendar_occurrences o
    where o.id = p_calendar_occurrence_id
    for update;

    if not found then
      raise exception 'calendar_occurrence_not_found'
        using errcode = 'P0002';
    end if;

    if v_occurrence_check_in_started_at is not null then
      raise exception 'application_check_in_started'
        using errcode = 'P0001';
    end if;
  end if;

  perform public.expire_application_payment_holds(
    p_application_id,
    p_calendar_occurrence_id
  );

  if p_calendar_occurrence_id is not null then
    select count(*)::integer
    into v_count
    from public.application_entries e
    where e.calendar_occurrence_id = p_calendar_occurrence_id
      and e.status in ('submitted', 'confirmed');
  else
    select count(*)::integer
    into v_count
    from public.application_entries e
    where e.application_id = p_application_id
      and e.calendar_occurrence_id is null
      and e.status in ('submitted', 'confirmed');
  end if;

  if p_capacity_limit is not null and v_count >= p_capacity_limit then
    raise exception 'application_capacity_reached'
      using errcode = 'P0001';
  end if;

  insert into public.application_entries (
    application_id,
    application_version,
    user_id,
    applicant_name,
    applicant_email,
    calendar_occurrence_id,
    form_submission_id,
    answers,
    application_snapshot
  )
  values (
    p_application_id,
    p_application_version,
    p_user_id,
    p_applicant_name,
    p_applicant_email,
    p_calendar_occurrence_id,
    p_form_submission_id,
    coalesce(p_answers, '{}'::jsonb),
    p_application_snapshot
  )
  returning * into v_entry;

  return v_entry;
end;
$$;


ALTER FUNCTION "public"."create_application_entry_atomic"("p_application_id" "uuid", "p_application_version" integer, "p_application_snapshot" "jsonb", "p_answers" "jsonb", "p_capacity_limit" integer, "p_user_id" "uuid", "p_applicant_name" "text", "p_applicant_email" "text", "p_calendar_occurrence_id" "uuid", "p_form_submission_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."create_class_a"("p_owner" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_school uuid;
begin
  insert into public.class_schools (owner_user_id, name) values (p_owner, p_school_name) returning id into v_school;
  insert into public.school_classes (school_id, name, starts_on, starts_at, cadence, location)
  values (v_school, p_class_name, p_starts_on, p_starts_at, p_cadence, p_location);
  return v_school;
end;
$$;


ALTER FUNCTION "public"."create_class_a"("p_owner" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."expire_application_payment_holds"("p_application_id" "uuid", "p_calendar_occurrence_id" "uuid") RETURNS integer
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_expired_count integer := 0;
begin
  if p_calendar_occurrence_id is not null then
    update public.application_entries e
    set
      status = 'expired',
      expired_at = coalesce(e.expired_at, now()),
      updated_at = now()
    where e.calendar_occurrence_id = p_calendar_occurrence_id
      and e.status = 'submitted'
      and e.payment_status = 'unpaid'
      and e.payment_hold_expires_at is not null
      and e.payment_hold_expires_at <= now();
  else
    update public.application_entries e
    set
      status = 'expired',
      expired_at = coalesce(e.expired_at, now()),
      updated_at = now()
    where e.application_id = p_application_id
      and e.calendar_occurrence_id is null
      and e.status = 'submitted'
      and e.payment_status = 'unpaid'
      and e.payment_hold_expires_at is not null
      and e.payment_hold_expires_at <= now();
  end if;

  get diagnostics v_expired_count = row_count;
  return v_expired_count;
end;
$$;


ALTER FUNCTION "public"."expire_application_payment_holds"("p_application_id" "uuid", "p_calendar_occurrence_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."finish_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  candidate public.school_admission_cases%rowtype;
  current_terms text;
  member_user uuid;
  member_id uuid;
  existed boolean;
  product jsonb;
  eligible uuid[];
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner for update;
  if not found then raise no_data_found; end if;
  select c.* into strict candidate from public.school_admission_cases c
  join public.class_schools s on s.id = c.school_id
  where c.id = p_case and c.school_id = p_school and s.owner_user_id = p_owner for update of c;
  if candidate.enrollment_id is not null then return; end if;
  if candidate.applicant_audience in ('adult','minor') and (candidate.applicant_user_id is null or
    not public.verified_class_guardian(candidate.applicant_user_id,candidate.applicant_email)) then
    raise exception 'verified applicant account required' using errcode='P0006';
  end if;
  select terms into current_terms from public.school_admission_settings where school_id = p_school;
  if candidate.decision <> 'approved' or candidate.briefing not in ('skip', 'done') or candidate.test not in ('skip', 'graded')
     or candidate.starts_on is null or candidate.consent_at is null or candidate.agreed_terms is distinct from coalesce(current_terms, '')
     or (candidate.deadline is not null and candidate.deadline < (now() at time zone 'Asia/Tokyo')::date)
     or (candidate.payment = 'advance' and candidate.received_at is null)
     or (candidate.briefing_followup is not null and
       (candidate.applicant_user_id is null or candidate.application_fields is null)) then
    raise exception 'admission requirements incomplete' using errcode = '22023';
  end if;
  if candidate.applicant_audience='adult' or candidate.briefing_followup #>> '{design,audience}'='adult' then
    member_user := candidate.applicant_user_id;
  elsif candidate.applicant_audience='minor' then
    member_user := candidate.learner_user_id;
  end if;
  select exists(select 1 from public.school_enrollments where school_id=p_school and
    (id=candidate.id or (member_user is not null and user_id=member_user))) into existed;
  perform public.add_class_a_member(p_owner, p_school, candidate.id, candidate.name, member_user);
  if member_user is null then
    member_id := candidate.id;
  else
    select id into strict member_id from public.school_enrollments where school_id = p_school and user_id = member_user;
  end if;
  if candidate.requested_class_id is not null then
    if not existed then
      product := public.class_product_for_slot(p_school,candidate.requested_class_id);
      if product->>'booking'='flexible' and (product->'classIds') ? candidate.requested_class_id::text then
        select array_agg(c.id order by c.id) into eligible from public.school_classes c
          where c.school_id=p_school and (product->'classIds') ? c.id::text;
        perform public.set_school_member_classes(p_owner,p_school,member_id,eligible,'flexible');
      else
        perform public.set_school_member_classes(p_owner,p_school,member_id,array[candidate.requested_class_id],'fixed');
      end if;
    else
      if exists(select 1 from public.school_class_assignments a join public.school_classes old on old.id=a.class_id
        join public.school_classes target on target.id=candidate.requested_class_id
        where a.school_id=p_school and a.enrollment_id=member_id and old.product_id is distinct from target.product_id)
      then raise invalid_parameter_value; end if;
      insert into public.school_class_assignments(school_id,enrollment_id,class_id)
        values(p_school,member_id,candidate.requested_class_id) on conflict do nothing;
      update public.school_enrollments set class_participation='multiple'
        where id=member_id and class_participation='fixed'
        and (select count(*) from public.school_class_assignments where school_id=p_school and enrollment_id=member_id)>1;
    end if;
  end if;
  if not existed and candidate.requested_class_id is not null then
    update public.school_enrollments e set contract_fee_yen=coalesce(c.fee_override_yen,
      (public.class_product_for_slot(p_school,c.id)->>'monthlyFee')::integer,0)
      from public.school_classes c where e.id=member_id and c.id=candidate.requested_class_id;
  end if;
  update public.school_admission_cases set enrollment_id = member_id, revision = revision + 1
  where id = candidate.id;
end;
$$;


ALTER FUNCTION "public"."finish_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."generated_class_briefings"("p_school" "uuid") RETURNS TABLE("id" "uuid", "starts_at" timestamp with time zone, "channel" "text")
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select distinct md5(p_school::text||':'||extract(epoch from t.start_at)::bigint::text||':'||h.channel)::uuid, t.start_at, h.channel
  from public.school_recruitment r
  cross join lateral jsonb_to_recordset(r.office_hours) h(weekday integer, starts time, ends time, channel text)
  cross join lateral generate_series(0,7*r.booking_weeks) d(n)
  cross join lateral (select (now() at time zone 'Asia/Tokyo')::date+d.n as day) j
  cross join lateral generate_series(
    (j.day::timestamp + make_interval(mins => 30 * ceil(extract(epoch from h.starts) / 1800)::integer)) at time zone 'Asia/Tokyo',
    ((j.day+h.ends) at time zone 'Asia/Tokyo')-make_interval(mins=>r.office_duration),
    interval '30 minutes'
  ) t(start_at)
  where r.school_id=p_school and extract(dow from j.day)=h.weekday;
$$;


ALTER FUNCTION "public"."generated_class_briefings"("p_school" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_cpp_operations_summary"() RETURNS TABLE("researchers_total" integer, "researchers_public" integer, "researchers_new_7d" integer, "companies_total" integer, "companies_public" integer, "companies_new_7d" integer, "recruitments_total" integer, "recruitments_published" integer, "active_company_codes" integer)
    LANGUAGE "plpgsql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if not public.parari_is_staff(auth.uid()) then
    raise exception 'not authorized';
  end if;

  return query
  select
    (select count(*)::int from public.cpp_profiles),
    (select count(*)::int from public.cpp_profiles where visibility = 'public'),
    (select count(*)::int from public.cpp_profiles where created_at >= now() - interval '7 days'),
    (select count(*)::int from public.cpp_companies),
    (select count(*)::int from public.cpp_companies where visibility = 'public'),
    (select count(*)::int from public.cpp_companies where created_at >= now() - interval '7 days'),
    (select count(*)::int from public.cpp_company_recruitments),
    (select count(*)::int from public.cpp_company_recruitments where status = 'published'),
    (select count(*)::int from public.cpp_company_registration_invites where used_at is null and revoked_at is null and expires_at > now());
end;
$$;


ALTER FUNCTION "public"."get_cpp_operations_summary"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_operations_access"() RETURNS TABLE("is_superuser" boolean, "parari_role" "text", "cpp_role" "text")
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  with me as (
    select auth.uid() as uid
  ), access as (
    select
      exists(
        select 1
        from public.parari_superusers s, me
        where s.user_id = me.uid and s.is_active = true
      ) as is_superuser,
      (
        select p.role
        from public.parari_staff_users p, me
        where p.user_id = me.uid and p.is_active = true
        limit 1
      ) as parari_role,
      (
        select c.role
        from public.cpp_staff_users c, me
        where c.user_id = me.uid and c.is_active = true
        limit 1
      ) as cpp_role
  )
  select
    is_superuser,
    case when is_superuser then coalesce(parari_role, 'superuser') else parari_role end,
    case when is_superuser then coalesce(cpp_role, 'superuser') else cpp_role end
  from access;
$$;


ALTER FUNCTION "public"."get_my_operations_access"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."get_my_parari_experience"() RETURNS TABLE("studio_enabled" boolean, "has_applications" boolean, "has_calendar" boolean, "has_messages" boolean)
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
  with me as (
    select auth.uid() as user_id
  )
  select
    (
      not coalesce((
        select uwp.studio_paused
        from public.user_workspace_preferences uwp, me
        where uwp.user_id = me.user_id
      ), false)
      and (
        coalesce((
          select uwp.studio_enabled
          from public.user_workspace_preferences uwp, me
          where uwp.user_id = me.user_id
        ), false)
        or exists (
          select 1 from public.parari_books b, me
          where b.owner = me.user_id
            and coalesce(b.is_deleted, false) = false
        )
        or exists (
          select 1 from public.forms f, me
          where f.owner_user_id = me.user_id
        )
        or exists (
          select 1 from public.applications a, me
          where a.owner_user_id = me.user_id
        )
        or exists (
          select 1 from public.memberships m, me
          where m.owner_user_id = me.user_id
        )
        or exists (
          select 1 from public.calendar_items ci, me
          where ci.owner_user_id = me.user_id
            and coalesce(ci.kind, 'managed') <> 'personal'
        )
      )
    ) as studio_enabled,

    exists (
      select 1 from public.application_entries ae, me
      where ae.user_id = me.user_id
    ) as has_applications,

    (
      exists (
        select 1 from public.calendar_recurring_bookings crb, me
        where crb.user_id = me.user_id
      )
      or exists (
        select 1 from public.application_entries ae, me
        where ae.user_id = me.user_id
          and (ae.calendar_occurrence_id is not null
               or ae.calendar_recurring_booking_id is not null)
      )
      or exists (
        select 1 from public.calendar_items ci, me
        where ci.owner_user_id = me.user_id
          and ci.kind = 'personal'
      )
    ) as has_calendar,

    exists (
      select 1 from public.message_threads mt, me
      where mt.user_a_id = me.user_id
         or mt.user_b_id = me.user_id
    ) as has_messages
  from me;
$$;


ALTER FUNCTION "public"."get_my_parari_experience"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."grant_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text", "p_until" timestamp with time zone) RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 update public.commerce_subscriptions set access_until=p_until,access_invoice_id=p_invoice_id
 where id=p_subscription_id and not(p_invoice_id=any(revoked_invoice_ids))
 and (access_until is null or access_until<=p_until);
$$;


ALTER FUNCTION "public"."grant_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text", "p_until" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."grant_school_class_makeup"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  lesson public.school_classes%rowtype;
  plan jsonb;
  expires date;
begin
  perform 1 from public.school_enrollments e join public.class_schools s on s.id=e.school_id
    where e.id=p_member and e.school_id=p_school and e.status='active' and s.owner_user_id=p_owner and (e.class_participation<>'flexible' or exists(
      select 1 from public.school_class_assignments a where a.enrollment_id=e.id and a.class_id=p_class and a.self_selected))
    for update of e;
  if not found then raise no_data_found; end if;
  select c.* into strict lesson from public.school_classes c join public.school_class_assignments a on a.class_id=c.id
    where c.id=p_class and c.school_id=p_school and a.enrollment_id=p_member for update of c;
  plan := public.class_product_for_slot(p_school,p_class);
  if lesson.product_id is null or plan is null or (plan->>'makeup') not in ('approval','notice') or
    not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day) or
    ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')>now() then raise invalid_parameter_value; end if;
  expires := (date_trunc('month',p_day::timestamp) +
    case when plan->>'makeupExpiry'='same_month' then interval '1 month' else interval '2 months' end - interval '1 day')::date;
  if expires < (now() at time zone 'Asia/Tokyo')::date then raise invalid_parameter_value; end if;
  insert into public.school_class_makeups(school_id,enrollment_id,source_class_id,missed_on,expires_on)
    values(p_school,p_member,p_class,p_day,expires) on conflict(enrollment_id,source_class_id,missed_on) do nothing;
end;
$$;


ALTER FUNCTION "public"."grant_school_class_makeup"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."keep_class_product_audience"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if new.design ? 'audience' and coalesce(new.design->>'audience','') not in ('adult','minor') then raise invalid_parameter_value; end if;
  if tg_op='UPDATE' and not (new.design ? 'audience') and old.design ? 'audience' then
    new.design := jsonb_set(new.design,'{audience}',old.design->'audience');
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."keep_class_product_audience"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."lock_class_recruitment_block"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if tg_op = 'DELETE' then
    perform 1 from public.school_recruitment where school_id=old.school_id for no key update;
    return old;
  end if;
  perform 1 from public.school_recruitment where school_id=new.school_id for no key update;
  return new;
end;
$$;


ALTER FUNCTION "public"."lock_class_recruitment_block"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."log_calendar_occurrence_change"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_event_type text;
begin

  /*
   * updated_atだけが変化した場合などは記録しない。
   */
  if
    old.starts_at is not distinct from new.starts_at
    and old.ends_at is not distinct from new.ends_at
    and old.title is not distinct from new.title
    and old.location is not distinct from new.location
    and old.capacity is not distinct from new.capacity
    and old.minimum_capacity is not distinct from new.minimum_capacity
    and old.fee_amount is not distinct from new.fee_amount
    and old.fee_currency is not distinct from new.fee_currency
    and old.status is not distinct from new.status
  then
    return new;
  end if;


  /*
   * 状態変更を優先して分類する。
   */
  if
    old.status is distinct from new.status
    and new.status = 'cancelled'
  then
    v_event_type := 'cancelled';

  elsif
    old.status = 'cancelled'
    and new.status = 'scheduled'
  then
    v_event_type := 'resumed';

  else
    v_event_type := 'updated';
  end if;


  insert into public.calendar_occurrence_events (
    calendar_occurrence_id,
    event_type,
    before_data,
    after_data
  )
  values (
    new.id,

    v_event_type,

    jsonb_build_object(
      'starts_at', old.starts_at,
      'ends_at', old.ends_at,
      'timezone', old.timezone,
      'title', old.title,
      'location', old.location,
      'capacity', old.capacity,
      'minimum_capacity', old.minimum_capacity,
      'fee_amount', old.fee_amount,
      'fee_currency', old.fee_currency,
      'status', old.status
    ),

    jsonb_build_object(
      'starts_at', new.starts_at,
      'ends_at', new.ends_at,
      'timezone', new.timezone,
      'title', new.title,
      'location', new.location,
      'capacity', new.capacity,
      'minimum_capacity', new.minimum_capacity,
      'fee_amount', new.fee_amount,
      'fee_currency', new.fee_currency,
      'status', new.status
    )
  );

  return new;
end;
$$;


ALTER FUNCTION "public"."log_calendar_occurrence_change"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."manage_class_member_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  member public.school_enrollments%rowtype;
  lesson public.school_classes%rowtype;
  plan jsonb;
  used integer;
  reserved integer;
begin
  if not public.class_member_access(p_actor,p_school,p_member) then raise no_data_found; end if;
  if p_day < (select min(c.starts_on) from public.school_admission_cases c where c.school_id=p_school and c.enrollment_id=p_member)
    then raise invalid_parameter_value; end if;
  perform 1 from public.class_schools where id=p_school and archived_at is null for no key update;
  if not found then raise no_data_found; end if;
  -- Serialize changes to a member's monthly allowance and to the class's capacity.
  select * into strict member from public.school_enrollments where school_id=p_school and id=p_member and status='active' for update;
  select * into strict lesson from public.school_classes where school_id=p_school and id=p_class for update;
  if ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')<=now() then raise invalid_parameter_value; end if;
  if p_cancel then
    if exists(select 1 from public.school_class_visit_reservations where enrollment_id=p_member and class_id=p_class and visit_on=p_day and surcharge_paid_at is not null) then raise invalid_parameter_value; end if;
    delete from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day;
    return;
  end if;
  if member.class_participation<>'flexible' or exists(select 1 from public.school_class_assignments a
    where a.enrollment_id=member.id and a.class_id=p_class and a.self_selected)
    or not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day) or
    p_day>(now() at time zone 'Asia/Tokyo')::date+42 or not exists(select 1 from public.school_class_assignments
      where school_id=p_school and class_id=p_class and enrollment_id=member.id) then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day) then return; end if;
  if exists(select 1 from public.school_class_visit_reservations r join public.school_classes c on c.id=r.class_id
    where r.enrollment_id=member.id and r.visit_on between p_day-1 and p_day+1
      and (r.visit_on+c.starts_at)<(p_day+lesson.starts_at)+make_interval(mins=>lesson.duration_minutes)
      and (r.visit_on+c.starts_at)+make_interval(mins=>c.duration_minutes)>(p_day+lesson.starts_at))
  then raise invalid_parameter_value; end if;
  plan := public.class_product_for_slot(p_school,p_class);
  if plan is null or not ((plan->'classIds') ? p_class::text) then raise invalid_parameter_value; end if;
  select count(*) into used from public.school_class_visit_reservations where enrollment_id=member.id
    and makeup_id is null
    and visit_on>=date_trunc('month',p_day::timestamp)::date and visit_on<(date_trunc('month',p_day::timestamp)+interval '1 month')::date;
  reserved := public.class_fixed_seat_count_on(p_school,p_class,p_day);
  reserved := reserved + (select count(*) from public.school_class_visit_reservations where class_id=p_class and visit_on=p_day);
  if used >= (plan->>'monthlyVisits')::integer or reserved >= (plan->>'capacity')::integer then
    raise exception 'class visit capacity exceeded' using errcode='P0001';
  end if;
  insert into public.school_class_visit_reservations(school_id,enrollment_id,class_id,visit_on)
    values(p_school,member.id,p_class,p_day) on conflict do nothing;
end;
$$;


ALTER FUNCTION "public"."manage_class_member_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."manage_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  member public.school_enrollments%rowtype;
  lesson public.school_classes%rowtype;
  plan jsonb;
  used integer;
  reserved integer;
begin
  perform 1 from public.class_schools where id=p_school and archived_at is null for share;
  if not found then raise no_data_found; end if;
  -- Serialize changes to a member's monthly allowance and to the class's capacity.
  select * into strict member from public.school_enrollments where school_id=p_school and user_id=p_user and status='active' for update;
  select * into strict lesson from public.school_classes where school_id=p_school and id=p_class for update;
  if ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')<=now() then raise invalid_parameter_value; end if;
  if p_cancel then
    delete from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day;
    return;
  end if;
  if member.class_participation<>'flexible' or exists(select 1 from public.school_class_assignments a
    where a.enrollment_id=member.id and a.class_id=p_class and a.self_selected)
    or not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day) or
    p_day>(now() at time zone 'Asia/Tokyo')::date+42 or not exists(select 1 from public.school_class_assignments
      where school_id=p_school and class_id=p_class and enrollment_id=member.id) then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_visit_reservations where enrollment_id=member.id and class_id=p_class and visit_on=p_day) then return; end if;
  if exists(select 1 from public.school_class_visit_reservations r join public.school_classes c on c.id=r.class_id
    where r.enrollment_id=member.id and r.visit_on between p_day-1 and p_day+1
      and (r.visit_on+c.starts_at)<(p_day+lesson.starts_at)+make_interval(mins=>lesson.duration_minutes)
      and (r.visit_on+c.starts_at)+make_interval(mins=>c.duration_minutes)>(p_day+lesson.starts_at))
  then raise invalid_parameter_value; end if;
  plan := public.class_product_for_slot(p_school,p_class);
  if plan is null or not ((plan->'classIds') ? p_class::text) then raise invalid_parameter_value; end if;
  select count(*) into used from public.school_class_visit_reservations where enrollment_id=member.id
    and makeup_id is null
    and visit_on>=date_trunc('month',p_day::timestamp)::date and visit_on<(date_trunc('month',p_day::timestamp)+interval '1 month')::date;
  reserved := public.class_fixed_seat_count(p_school,p_class);
  reserved := reserved + (select count(*) from public.school_class_visit_reservations where class_id=p_class and visit_on=p_day);
  if used >= (plan->>'monthlyVisits')::integer or reserved >= (plan->>'capacity')::integer then
    raise exception 'class visit capacity exceeded' using errcode='P0001';
  end if;
  insert into public.school_class_visit_reservations(school_id,enrollment_id,class_id,visit_on)
    values(p_school,member.id,p_class,p_day) on conflict do nothing;
end;
$$;


ALTER FUNCTION "public"."manage_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."move_unassigned_school_slot"("p_owner" "uuid", "p_source" "uuid", "p_destination" "uuid", "p_class" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  slot public.school_classes%rowtype;
begin
  if p_source=p_destination then raise invalid_parameter_value; end if;
  perform 1 from public.class_schools where owner_user_id=p_owner and id in (p_source,p_destination) order by id for update;
  if (select count(*) from public.class_schools where owner_user_id=p_owner and id in (p_source,p_destination))<>2 then raise no_data_found; end if;
  perform 1 from public.school_recruitment where school_id in (p_source,p_destination) order by school_id for update;
  select * into strict slot from public.school_classes where id=p_class and school_id=p_source for update;
  if slot.product_id is not null or exists(select 1 from public.school_class_assignments where class_id=p_class)
    or exists(select 1 from public.school_class_visit_reservations where class_id=p_class)
    or exists(select 1 from public.school_admission_cases where requested_class_id=p_class)
    or exists(select 1 from public.school_recruitment_offers where school_id=p_source and p_class=any(class_ids))
    or exists(select 1 from public.school_admission_applications where class_id=p_class)
    or exists(select 1 from public.school_class_product_designs where school_id=p_source and (design->'classIds') ? p_class::text)
  then raise invalid_parameter_value; end if;
  update public.school_classes set school_id=p_destination where id=p_class;
end;
$$;


ALTER FUNCTION "public"."move_unassigned_school_slot"("p_owner" "uuid", "p_source" "uuid", "p_destination" "uuid", "p_class" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."normalize_application_calendar_payment_amount"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if jsonb_typeof(new.definition) = 'object'
     and jsonb_typeof(new.definition->'blocks') = 'array'
     and exists (
       select 1
       from jsonb_array_elements(new.definition->'blocks') as block
       where block->>'type' = 'calendar'
     )
  then
    new.payment_amount := null;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."normalize_application_calendar_payment_amount"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."parari_count_page_panels"("p_content" "text") RETURNS integer
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$ select case when refs > 0 then refs else greatest(1, pages) end
from (select (select count(*)::int from public.parari_page_ref_ids(p_content)) refs,
(select count(*)::int from regexp_matches(coalesce(p_content,''),'^\s*\[(PAGE|PAGEINFO)(:[^]]+)?\](\s|$)','gim')) pages) counts; $_$;


ALTER FUNCTION "public"."parari_count_page_panels"("p_content" "text") OWNER TO "postgres";


COMMENT ON FUNCTION "public"."parari_count_page_panels"("p_content" "text") IS 'Counts PAGE and PAGEINFO panel headers in PARARI SSOT.';



CREATE OR REPLACE FUNCTION "public"."parari_enforce_plan_limits"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
declare
  plan_name text := 'free'; status_name text;
  book_cap int := 3; page_cap int := 20; work_cap int := 10; public_cap int := 3;
  char_cap int := 20000;
  count_books int; count_works int; count_public int; count_pages int;
  is_service boolean := coalesce(nullif(current_setting('request.jwt.claims', true),''),'{}')::jsonb->>'role' = 'service_role';
  old_active boolean := false; old_public boolean := false; old_book boolean := false;
  new_public boolean; new_book boolean;
begin
  if current_user in ('postgres','supabase_admin') then return new; end if;
  if exists(select 1 from public.profiles where user_id=new.owner and is_monitor=true) then return new; end if;
  perform pg_advisory_xact_lock(hashtextextended(new.owner::text,0));
  select plan,billing_status into plan_name,status_name from public.user_billing where user_id=new.owner;
  if plan_name in ('plus','organizer','host') and status_name in ('active','trialing') then
    book_cap:=100; page_cap:=100; work_cap:=100; public_cap:=100; char_cap:=50000;
  elsif plan_name='pro' and status_name in ('active','trialing') then return new;
  end if;
  if tg_op='UPDATE' then
    old_active := not coalesce(old.is_deleted,false);
    old_public := old_active and (old.visibility='public' or coalesce(old.is_public,false));
    old_book := public.parari_is_book(old.content);
  end if;
  if coalesce(new.is_deleted,false) then return new; end if;
  new_book := public.parari_is_book(new.content);
  new_public := new.visibility='public' or coalesce(new.is_public,false);
  if public.parari_count_page_panels(new.content)>page_cap and
     (tg_op='INSERT' or public.parari_count_page_panels(new.content)>public.parari_count_page_panels(old.content)) then
    raise exception using message='PARARI_PAGE_LIMIT_REACHED', hint=format('1 BOOKは%s PAGEまでです。元の作品は保持されています。',page_cap);
  end if;
  if not coalesce(is_service,false) and public.parari_max_page_text_chars(new.content)>char_cap and
     (tg_op='INSERT' or public.parari_max_page_text_chars(new.content)>public.parari_max_page_text_chars(old.content)) then
    raise exception using message='PARARI_PAGE_CHARACTER_LIMIT_REACHED',hint=format('1 PAGEは%s字までです。分割してください。',char_cap);
  end if;
  if new_book and (not old_book or not old_active or (tg_op='UPDATE' and new.owner is distinct from old.owner)) then
    select count(*) into count_books from public.parari_books w
    where w.owner=new.owner and not coalesce(w.is_deleted,false) and w.id<>new.id and public.parari_is_book(w.content);
    if count_books>=book_cap then raise exception using message='PARARI_BOOK_LIMIT_REACHED',hint=format('BOOKは%s冊までです。',book_cap); end if;
  end if;
  if not new_book and new.content !~* '^\s*\[(WEB|WEBINFO)\M' and
     (not old_active or (tg_op='UPDATE' and new.owner is distinct from old.owner)) then
    select count(*) into count_pages from public.parari_books w where w.owner=new.owner and w.id<>new.id and not coalesce(w.is_deleted,false)
      and not public.parari_is_book(w.content) and coalesce(w.content,'') !~* '^\s*\[(WEB|WEBINFO)\M';
    if count_pages>=book_cap*page_cap+work_cap then raise exception using message='PARARI_PAGE_POOL_LIMIT_REACHED',hint='保存できるPAGE総数に達しました。不要な単独PAGEを整理してください。'; end if;
  end if;
  -- The authenticated API checks standalone creation context. Keep direct-client checks too.
  if not coalesce(is_service,false) and not new_book and not old_active then
    select count(*) into count_works from public.parari_books w where w.owner=new.owner and w.id<>new.id and not coalesce(w.is_deleted,false) and not public.parari_is_book(w.content)
      and not exists(select 1 from public.parari_books b cross join lateral public.parari_page_ref_ids(b.content) ref(id)
        where b.owner=new.owner and not coalesce(b.is_deleted,false) and public.parari_is_book(b.content) and ref.id=w.id::text);
    if count_works>=work_cap then raise exception using message='PARARI_WORK_LIMIT_REACHED',hint='単独PAGE・WEBの作成上限に達しました。'; end if;
  end if;
  if new_public and not old_public and (new_book or not exists(select 1 from public.parari_books b cross join lateral public.parari_page_ref_ids(b.content) ref(id)
    where b.owner=new.owner and not coalesce(b.is_deleted,false) and public.parari_is_book(b.content) and ref.id=new.id::text)) then
    select count(*) into count_public from public.parari_books w where w.owner=new.owner and w.id<>new.id and not coalesce(w.is_deleted,false)
      and (w.visibility='public' or coalesce(w.is_public,false))
      and (public.parari_is_book(w.content) or not exists(select 1 from public.parari_books b cross join lateral public.parari_page_ref_ids(b.content) ref(id)
        where b.owner=new.owner and not coalesce(b.is_deleted,false) and public.parari_is_book(b.content) and ref.id=w.id::text));
    if count_public>=public_cap then raise exception using message='PARARI_PUBLISHED_WORK_LIMIT_REACHED',hint='公開作品数の上限に達しました。'; end if;
  end if;
  return new;
end; $$;


ALTER FUNCTION "public"."parari_enforce_plan_limits"() OWNER TO "postgres";


COMMENT ON FUNCTION "public"."parari_enforce_plan_limits"() IS 'Final database guard for PARARI work, published-work and page limits.';



CREATE OR REPLACE FUNCTION "public"."parari_is_book"("source" "text") RETURNS boolean
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'pg_temp'
    AS $$ select coalesce(source,'') ~* '^\s*\[(BOOK|BOOKINFO)\M'; $$;


ALTER FUNCTION "public"."parari_is_book"("source" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."parari_is_staff"("p_user_id" "uuid" DEFAULT "auth"."uid"()) RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
  select exists (
    select 1
    from public.parari_superusers su
    where su.user_id = p_user_id
      and su.is_active = true
  ) or exists (
    select 1
    from public.parari_staff_users s
    where s.user_id = p_user_id
      and s.is_active = true
  );
$$;


ALTER FUNCTION "public"."parari_is_staff"("p_user_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."parari_max_page_text_chars"("source" "text") RETURNS integer
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$
select coalesce(max(char_length(regexp_replace(
 regexp_replace(regexp_replace(part, '^\s*\[[A-Z_]+[^\]\n]*\][^\n]*$', '', 'gm'),
 '^\s*(title|subtitle|url|src|href|id|mainImage|coverImage|authoringSet|visibility|workType|originPageId|originBookId|width|height|align):[^\n]*$', '', 'gim'),
 '[[:space:]]', '', 'g'))),0)::int
from regexp_split_to_table(coalesce(source,''), E'\\n(?=\\s*\\[(PAGE|PAGEINFO)(:|\\]))') part;
$_$;


ALTER FUNCTION "public"."parari_max_page_text_chars"("source" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."parari_page_ref_ids"("source" "text") RETURNS SETOF "text"
    LANGUAGE "sql" IMMUTABLE PARALLEL SAFE
    SET "search_path" TO 'public', 'pg_temp'
    AS $_$ select m[1] from regexp_matches(coalesce(source,''), '^\s*\[PAGE_REF\s+id=([^\]\s]+)\]\s*$', 'gim') m; $_$;


ALTER FUNCTION "public"."parari_page_ref_ids"("source" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prepare_application_update"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.version := old.version;

  if
    new.application_type
      is distinct from old.application_type
    or new.title
      is distinct from old.title
    or new.description
      is distinct from old.description
    or new.definition
      is distinct from old.definition
    or new.form_id
      is distinct from old.form_id
    or new.acceptance_mode
      is distinct from old.acceptance_mode
  then
    new.version :=
      old.version + 1;
  end if;

  new.updated_at := now();

  return new;
end;
$$;


ALTER FUNCTION "public"."prepare_application_update"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prepare_form_update"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  -- versionはクライアントから直接変更させない
  new.version := old.version;

  if
    new.name is distinct from old.name
    or new.description is distinct from old.description
    or new.definition is distinct from old.definition
  then
    new.version := old.version + 1;
  end if;

  new.updated_at := now();

  return new;
end;
$$;


ALTER FUNCTION "public"."prepare_form_update"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prevent_application_entry_confirmation_after_check_in_start"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_origin text;
  v_check_in_started_at timestamptz;
begin
  if old.status is distinct from 'confirmed'
     and new.status = 'confirmed' then
    select a.origin, a.check_in_started_at
    into v_origin, v_check_in_started_at
    from public.applications a
    where a.id = new.application_id
    for update;

    if not found then
      raise exception 'application_not_found'
        using errcode = 'P0002';
    end if;

    if v_origin = 'calendar' then
      if new.calendar_occurrence_id is null then
        raise exception 'calendar_occurrence_not_found'
          using errcode = 'P0002';
      end if;

      select o.check_in_started_at
      into v_check_in_started_at
      from public.calendar_occurrences o
      where o.id = new.calendar_occurrence_id
      for update;

      if not found then
        raise exception 'calendar_occurrence_not_found'
          using errcode = 'P0002';
      end if;
    end if;

    if v_check_in_started_at is not null then
      raise exception 'application_check_in_started'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."prevent_application_entry_confirmation_after_check_in_start"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prevent_owner_as_collaborator"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
begin
  if exists (
    select 1
    from public.parari_books b
    where b.id = new.work_id
      and b.owner = new.user_id
  ) then
    raise exception 'work owner cannot be added as collaborator';
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."prevent_owner_as_collaborator"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."prevent_public_commerce_body"() RETURNS "trigger"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
begin
  if (new.is_public is true or new.visibility in ('public', 'unlisted')) and exists (
    select 1 from public.commerce_products p
    where p.work_id = new.id and p.product_type = 'work' and p.active
  ) then
    raise exception 'An active sale requires a private work body';
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."prevent_public_commerce_body"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."protect_commerce_work_body"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if new.product_type = 'work' and new.active then
    update public.parari_books
      set visibility = 'private', is_public = false
      where id = new.work_id and owner = new.owner_user_id and is_deleted is distinct from true;
    if not found then
      raise exception 'Invalid work for sale';
    end if;
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."protect_commerce_work_body"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."protect_profile_system_fields"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  if auth.role() = 'authenticated' then

    if tg_op = 'INSERT' then
      if new.is_monitor is true then
        raise exception 'is_monitor cannot be set by authenticated users';
      end if;

      if new.stripe_customer_id is not null then
        raise exception 'stripe_customer_id cannot be set by authenticated users';
      end if;
    end if;

    if tg_op = 'UPDATE' then
      if new.is_monitor is distinct from old.is_monitor then
        raise exception 'is_monitor cannot be changed by authenticated users';
      end if;

      if new.stripe_customer_id is distinct from old.stripe_customer_id then
        raise exception 'stripe_customer_id cannot be changed by authenticated users';
      end if;
    end if;

  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."protect_profile_system_fields"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."read_class_school"("p_school" "uuid", "p_user" "uuid") RETURNS "jsonb"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name,
    'classes', coalesce((
      select jsonb_agg(to_jsonb(c) - 'school_id' order by c.name, c.id)
      from public.school_classes c
      where c.school_id = s.id and (
        s.owner_user_id = p_user or (e.participation_mode = 'open' and c.product_id is null and not exists (
          select 1 from public.school_class_assignments a join public.school_classes grouped on grouped.id=a.class_id
          where a.enrollment_id=e.id and grouped.product_id is not null
        )) or exists (
          select 1 from public.school_class_assignments a
          where a.school_id = s.id and a.enrollment_id = e.id and a.class_id = c.id
        )
      )
    ), '[]'::jsonb)
  )
  from public.class_schools s
  left join public.school_enrollments e on e.school_id = s.id and e.user_id = p_user and e.status = 'active'
  where s.id = p_school and s.archived_at is null and (s.owner_user_id = p_user or e.id is not null);
$$;


ALTER FUNCTION "public"."read_class_school"("p_school" "uuid", "p_user" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."read_class_school_member"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") RETURNS "jsonb"
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select jsonb_build_object(
    'id', s.id, 'name', s.name,
    'classes', coalesce((
      select jsonb_agg(to_jsonb(c) - 'school_id' order by c.name, c.id)
      from public.school_classes c
      where c.school_id = s.id and (
        (e.participation_mode = 'open' and c.product_id is null and not exists (
          select 1 from public.school_class_assignments a join public.school_classes grouped on grouped.id=a.class_id
          where a.enrollment_id=e.id and grouped.product_id is not null
        )) or exists (
          select 1 from public.school_class_assignments a
          where a.school_id = s.id and a.enrollment_id = e.id and a.class_id = c.id
        )
      )
    ), '[]'::jsonb)
  )
  from public.class_schools s
  left join public.school_enrollments e on e.school_id = s.id and e.id = p_member and e.status = 'active'
  where s.id = p_school and s.archived_at is null and e.id is not null and public.class_member_access(p_actor,p_school,p_member);
$$;


ALTER FUNCTION "public"."read_class_school_member"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reconcile_class_b_contract"("p_school" "uuid", "p_attempt" "uuid", "p_owner" "uuid", "p_subscription" "text", "p_customer" "text", "p_status" "text", "p_blocks" integer, "p_paid" boolean, "p_period_end" timestamp with time zone) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_contract public.class_b_contracts%rowtype;
  v_status text;
  v_blocks integer;
  v_until timestamptz;
begin
  if p_blocks is null or p_blocks not between 1 and 1000000 or
     p_period_end is null or p_paid is null or
     coalesce(p_subscription,'')='' or coalesce(p_customer,'')='' then
    raise exception 'Invalid CLASS B contract state';
  end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_owner::text,110719));
  select * into v_contract from public.class_b_contracts
    where school_id=p_school and attempt_id=p_attempt and owner_user_id=p_owner for update;
  if not found or not exists(select 1 from public.class_schools
    where id=p_school and owner_user_id=p_owner) then
    raise exception 'Unknown CLASS B contract';
  end if;
  if (v_contract.stripe_subscription_id is not null and v_contract.stripe_subscription_id<>p_subscription)
    or (v_contract.stripe_customer_id is not null and v_contract.stripe_customer_id<>p_customer) then
    raise exception 'Mismatched CLASS B contract';
  end if;
  if v_contract.status='canceled' then return; end if;
  v_blocks:=v_contract.paid_blocks;
  v_until:=v_contract.paid_until;
  if p_status in ('canceled','incomplete_expired') then
    v_status:='canceled'; v_blocks:=0; v_until:=now();
  elsif p_status='active' and p_paid and p_period_end>now() then
    -- Do not overwrite a later paid period with an older one.
    if v_until is not null and (p_period_end<v_until or (p_period_end=v_until and p_blocks<v_blocks)) then return; end if;
    v_status:='active'; v_blocks:=p_blocks; v_until:=p_period_end;
  elsif p_status in ('past_due','unpaid','paused') then
    -- Do not extend access on failed invoices. Preserve only already paid time.
    v_status:='past_due';
  else
    v_status:=v_contract.status;
  end if;
  update public.class_b_contracts set stripe_subscription_id=p_subscription,
    stripe_customer_id=p_customer,status=v_status,paid_blocks=v_blocks,
    paid_until=v_until,updated_at=now()
    where school_id=p_school;
  if v_blocks>0 and v_until>now() then
    insert into public.class_feature_plans(school_id,plan,class_blocks,active_until,updated_at)
    values(p_school,'b',v_blocks,v_until,now())
    on conflict(school_id) do update set plan=excluded.plan,class_blocks=excluded.class_blocks,
      active_until=excluded.active_until,updated_at=excluded.updated_at;
  else
    update public.class_feature_plans set plan='a',class_blocks=1,active_until=now(),updated_at=now()
      where school_id=p_school;
  end if;
end;
$$;


ALTER FUNCTION "public"."reconcile_class_b_contract"("p_school" "uuid", "p_attempt" "uuid", "p_owner" "uuid", "p_subscription" "text", "p_customer" "text", "p_status" "text", "p_blocks" integer, "p_paid" boolean, "p_period_end" timestamp with time zone) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."remove_work_from_membership"("p_membership_id" "uuid", "p_book_id" "uuid") RETURNS "void"
    LANGUAGE "sql"
    SET "search_path" TO ''
    AS $$
  SELECT private.remove_work_from_membership_internal(
    p_membership_id,
    p_book_id
  );
$$;


ALTER FUNCTION "public"."remove_work_from_membership"("p_membership_id" "uuid", "p_book_id" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."report_class_member_absence"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date", "p_absent" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare lesson public.school_classes%rowtype; plan jsonb; expires date;
begin
  perform 1 from public.class_schools where id=p_school and archived_at is null for no key update;
  if not found or not public.class_member_access(p_actor,p_school,p_member) then raise no_data_found; end if;
  perform 1 from public.school_enrollments e join public.school_class_assignments a on a.enrollment_id=e.id
    where e.id=p_member and a.class_id=p_class and (a.self_selected or e.class_participation<>'flexible') for update of e;
  if not found then raise invalid_parameter_value; end if;
  select * into strict lesson from public.school_classes where id=p_class and school_id=p_school for update;
  if p_day < (select min(c.starts_on) from public.school_admission_cases c where c.school_id=p_school and c.enrollment_id=p_member)
    or not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day)
    or ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')<=now() then raise invalid_parameter_value; end if;
  plan := public.class_product_for_slot(p_school,p_class);
  if not p_absent then
    -- A released seat may have been booked by another member meanwhile.
    if exists(select 1 from public.school_attendance t where t.school_id=p_school and t.class_id=p_class
        and t.enrollment_id=p_member and t.lesson_date=p_day and t.absence_reported)
      and public.class_fixed_seat_count_on(p_school,p_class,p_day) +
        (select count(*) from public.school_class_visit_reservations r where r.class_id=p_class and r.visit_on=p_day)
        >= (plan->>'capacity')::integer then raise exception 'class full' using errcode='P0001'; end if;
    if exists(select 1 from public.school_class_makeups m join public.school_class_visit_reservations r on r.makeup_id=m.id
      where m.enrollment_id=p_member and m.source_class_id=p_class and m.missed_on=p_day) then raise invalid_parameter_value; end if;
    delete from public.school_class_makeups where enrollment_id=p_member and source_class_id=p_class and missed_on=p_day;
  end if;
  insert into public.school_attendance(school_id,enrollment_id,class_id,lesson_date,absence_reported)
    values(p_school,p_member,p_class,p_day,p_absent)
    on conflict(school_id,class_id,lesson_date,enrollment_id) do update set absence_reported=excluded.absence_reported;
  if p_absent and plan->>'makeup'='notice' then
    expires := (date_trunc('month',p_day::timestamp)+case when plan->>'makeupExpiry'='same_month' then interval '1 month' else interval '2 months' end-interval '1 day')::date;
    insert into public.school_class_makeups(school_id,enrollment_id,source_class_id,missed_on,expires_on)
      values(p_school,p_member,p_class,p_day,expires) on conflict(enrollment_id,source_class_id,missed_on) do nothing;
  end if;
end;
$$;


ALTER FUNCTION "public"."report_class_member_absence"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date", "p_absent" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."require_active_check_in_for_entry"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_origin text;
  v_check_in_started_at timestamptz;
begin
  if old.checked_in_at is null
     and new.checked_in_at is not null then
    select a.origin, a.check_in_started_at
    into v_origin, v_check_in_started_at
    from public.applications a
    where a.id = new.application_id
    for update;

    if not found then
      raise exception 'application_not_found'
        using errcode = 'P0002';
    end if;

    if v_origin = 'calendar' then
      if new.calendar_occurrence_id is null then
        raise exception 'calendar_occurrence_not_found'
          using errcode = 'P0002';
      end if;

      select o.check_in_started_at
      into v_check_in_started_at
      from public.calendar_occurrences o
      where o.id = new.calendar_occurrence_id
      for update;

      if not found then
        raise exception 'calendar_occurrence_not_found'
          using errcode = 'P0002';
      end if;
    end if;

    if v_check_in_started_at is null then
      raise exception 'application_check_in_not_started'
        using errcode = 'P0001';
    end if;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."require_active_check_in_for_entry"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reserve_member_class_makeup"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  member public.school_enrollments%rowtype;
  lesson public.school_classes%rowtype;
  credit public.school_class_makeups%rowtype;
  source_product uuid;
  plan jsonb;
  reserved integer;
begin
  if not public.class_member_access(p_actor,p_school,p_member) then raise no_data_found; end if;
  if p_day < (select min(c.starts_on) from public.school_admission_cases c where c.school_id=p_school and c.enrollment_id=p_member)
    then raise invalid_parameter_value; end if;
  perform 1 from public.class_schools where id=p_school and archived_at is null for no key update;
  if not found then raise no_data_found; end if;
  select * into strict member from public.school_enrollments where school_id=p_school and id=p_member and status='active' for update;
  select * into strict lesson from public.school_classes where school_id=p_school and id=p_class for update;
  select * into strict credit from public.school_class_makeups where school_id=p_school and enrollment_id=member.id and id=p_makeup;
  select product_id into source_product from public.school_classes where school_id=p_school and id=credit.source_class_id;
  plan := public.class_product_for_slot(p_school,p_class);
  if lesson.product_id is null or lesson.product_id is distinct from source_product or
    (member.class_participation='flexible' and not exists(select 1 from public.school_class_assignments a
      where a.enrollment_id=member.id and a.class_id=credit.source_class_id and a.self_selected)) or plan is null or (plan->>'makeup') not in ('approval','notice') or
    not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day) or
    ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')<=now() or p_day>credit.expires_on or
    not exists(select 1 from public.school_class_assignments where enrollment_id=member.id and class_id=credit.source_class_id)
  then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_visit_reservations where makeup_id=p_makeup and class_id=p_class and visit_on=p_day) then return; end if;
  if exists(select 1 from public.school_class_assignments where enrollment_id=member.id and class_id=p_class) or
    exists(select 1 from public.school_class_visit_reservations where makeup_id=p_makeup or
      (enrollment_id=member.id and visit_on=p_day and class_id=p_class)) then raise invalid_parameter_value; end if;
  reserved := public.class_fixed_seat_count_on(p_school,p_class,p_day);
  reserved := reserved + (select count(*) from public.school_class_visit_reservations where class_id=p_class and visit_on=p_day);
  if reserved >= (plan->>'capacity')::integer then raise exception 'class full' using errcode='P0001'; end if;
  insert into public.school_class_visit_reservations(school_id,enrollment_id,class_id,visit_on,makeup_id)
    values(p_school,member.id,p_class,p_day,p_makeup);
end;
$$;


ALTER FUNCTION "public"."reserve_member_class_makeup"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reserve_priced_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  quote integer;
begin
  if p_makeup is null then
    perform public.manage_class_visit(p_user,p_school,p_class,p_day,false);
  else
    perform public.reserve_school_class_makeup(p_user,p_school,p_class,p_day,p_makeup);
  end if;
  select r.surcharge_yen into strict quote from public.school_class_visit_reservations r join public.school_enrollments e on e.id=r.enrollment_id
    where r.school_id=p_school and r.class_id=p_class and r.visit_on=p_day and e.user_id=p_user;
  if quote is distinct from p_expected then raise exception 'class price changed' using errcode='P0003'; end if;
end;
$$;


ALTER FUNCTION "public"."reserve_priced_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reserve_priced_member_class_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  quote integer;
begin
  if p_makeup is null then
    perform public.manage_class_member_visit(p_actor,p_member,p_school,p_class,p_day,false);
  else
    perform public.reserve_member_class_makeup(p_actor,p_member,p_school,p_class,p_day,p_makeup);
  end if;
  select r.surcharge_yen into strict quote from public.school_class_visit_reservations r join public.school_enrollments e on e.id=r.enrollment_id
    where r.school_id=p_school and r.class_id=p_class and r.visit_on=p_day and e.id=p_member;
  if quote is distinct from p_expected then raise exception 'class price changed' using errcode='P0003'; end if;
end;
$$;


ALTER FUNCTION "public"."reserve_priced_member_class_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."reserve_school_class_makeup"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  member public.school_enrollments%rowtype;
  lesson public.school_classes%rowtype;
  credit public.school_class_makeups%rowtype;
  source_product uuid;
  plan jsonb;
  reserved integer;
begin
  perform 1 from public.class_schools where id=p_school and archived_at is null for share;
  if not found then raise no_data_found; end if;
  select * into strict member from public.school_enrollments where school_id=p_school and user_id=p_user and status='active' for update;
  select * into strict lesson from public.school_classes where school_id=p_school and id=p_class for update;
  select * into strict credit from public.school_class_makeups where school_id=p_school and enrollment_id=member.id and id=p_makeup;
  select product_id into source_product from public.school_classes where school_id=p_school and id=credit.source_class_id;
  plan := public.class_product_for_slot(p_school,p_class);
  if lesson.product_id is null or lesson.product_id is distinct from source_product or
    (member.class_participation='flexible' and not exists(select 1 from public.school_class_assignments a
      where a.enrollment_id=member.id and a.class_id=credit.source_class_id and a.self_selected)) or plan is null or (plan->>'makeup') not in ('approval','notice') or
    not public.school_class_runs_on(lesson.id,lesson.starts_on,lesson.cadence,p_day) or
    ((p_day+lesson.starts_at) at time zone 'Asia/Tokyo')<=now() or p_day>credit.expires_on or
    not exists(select 1 from public.school_class_assignments where enrollment_id=member.id and class_id=credit.source_class_id)
  then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_visit_reservations where makeup_id=p_makeup and class_id=p_class and visit_on=p_day) then return; end if;
  if exists(select 1 from public.school_class_assignments where enrollment_id=member.id and class_id=p_class) or
    exists(select 1 from public.school_class_visit_reservations where makeup_id=p_makeup or
      (enrollment_id=member.id and visit_on=p_day and class_id=p_class)) then raise invalid_parameter_value; end if;
  reserved := public.class_fixed_seat_count(p_school,p_class);
  reserved := reserved + (select count(*) from public.school_class_visit_reservations where class_id=p_class and visit_on=p_day);
  if reserved >= (plan->>'capacity')::integer then raise exception 'class full' using errcode='P0001'; end if;
  insert into public.school_class_visit_reservations(school_id,enrollment_id,class_id,visit_on,makeup_id)
    values(p_school,member.id,p_class,p_day,p_makeup);
end;
$$;


ALTER FUNCTION "public"."reserve_school_class_makeup"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."revoke_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text") RETURNS "void"
    LANGUAGE "sql" SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
 update public.commerce_subscriptions set
 revoked_invoice_ids=case when p_invoice_id=any(revoked_invoice_ids) then revoked_invoice_ids else array_append(revoked_invoice_ids,p_invoice_id) end,
 access_until=case when access_invoice_id=p_invoice_id then null else access_until end
 where id=p_subscription_id;
$$;


ALTER FUNCTION "public"."revoke_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_class_delivery"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if p_school is null then
    p_school := public.create_class_a(p_owner,p_school_name,p_class_name,p_starts_on,p_starts_at,p_cadence,p_location);
  else
    update public.class_schools set name=p_school_name where id=p_school and owner_user_id=p_owner and tier='a';
    if not found then raise no_data_found; end if;
  end if;
  update public.school_classes set name=p_class_name, starts_on=p_starts_on, starts_at=p_starts_at,
    cadence=p_cadence, location=p_location, delivery=p_delivery, meeting_url=p_meeting_url where school_id=p_school;
end;
$$;


ALTER FUNCTION "public"."save_class_delivery"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_class_delivery_with_duration"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if p_school is null then
    p_school := public.create_class_a(p_owner,p_school_name,p_class_name,p_starts_on,p_starts_at,p_cadence,p_location);
  else
    update public.class_schools set name=p_school_name where id=p_school and owner_user_id=p_owner and tier='a';
    if not found then raise no_data_found; end if;
  end if;
  perform 1 from public.school_recruitment where school_id=p_school for no key update;
  update public.school_classes set duration_minutes=p_duration, name=p_class_name, starts_on=p_starts_on, starts_at=p_starts_at,
    cadence=p_cadence, location=p_location, delivery=p_delivery, meeting_url=p_meeting_url where school_id=p_school;
end;
$$;


ALTER FUNCTION "public"."save_class_delivery_with_duration"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_class_intake_settings"("p_owner" "uuid", "p_school" "uuid", "p_settings" "jsonb", "p_all" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner and archived_at is null for update;
  if not found then raise no_data_found; end if;
  if jsonb_typeof(p_settings) is distinct from 'object' or
    coalesce(p_settings->>'route','') not in ('direct','briefing') or coalesce(p_settings->>'audience','') not in ('adult','minor')
    then raise invalid_parameter_value; end if;
  insert into public.school_recruitment as existing
    (school_id,information,kind,route,audience,booking_weeks,show_class_schedule,application_text,payment_mode,payment_url,arrival_text,confirmation_text)
  values(p_school,p_settings->>'information',p_settings->>'kind',p_settings->>'route',p_settings->>'audience',
    (p_settings->>'booking_weeks')::integer,coalesce((p_settings->>'show_class_schedule')::boolean,true),
    p_settings->>'application_text',p_settings->>'payment_mode',p_settings->>'payment_url',p_settings->>'arrival_text',p_settings->>'confirmation_text')
  on conflict(school_id) do update set information=excluded.information,kind=excluded.kind,route=excluded.route,audience=excluded.audience,
    booking_weeks=excluded.booking_weeks,show_class_schedule=coalesce((p_settings->>'show_class_schedule')::boolean,existing.show_class_schedule),
    application_text=excluded.application_text,payment_mode=excluded.payment_mode,payment_url=excluded.payment_url,
    arrival_text=excluded.arrival_text,confirmation_text=excluded.confirmation_text;
  if p_settings ? 'terms' then
    if jsonb_typeof(p_settings->'terms') is distinct from 'string' or length(p_settings->>'terms')>8000 then raise invalid_parameter_value; end if;
    insert into public.school_admission_settings(school_id,labels,briefing,test,proxy,terms)
      values(p_school,'{"operator":"先生","learner":"生徒","proxy":"保護者","admission":"入会"}'::jsonb,true,false,true,p_settings->>'terms')
      on conflict(school_id) do update set terms=excluded.terms;
  end if;
  if p_settings ? 'direct_completion' then
    update public.school_recruitment set direct_completion=p_settings->>'direct_completion' where school_id=p_school;
  end if;
  if p_all then
    update public.school_recruitment_offers set route_override=null,direct_completion=null where school_id=p_school and not link_only;
  end if;
end;
$$;


ALTER FUNCTION "public"."save_class_intake_settings"("p_owner" "uuid", "p_school" "uuid", "p_settings" "jsonb", "p_all" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_class_schedule_rules"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_rules" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner and archived_at is null for share;
  if not found then raise no_data_found; end if;
  update public.school_classes set schedule_rules=p_rules where id=p_class and school_id=p_school;
  if not found then raise no_data_found; end if;
  if exists (
    select 1 from public.school_class_visit_reservations r join public.school_classes c on c.id=r.class_id
    where r.class_id=p_class and r.visit_on >= (now() at time zone 'Asia/Tokyo')::date
      and not public.school_class_runs_on(c.id,c.starts_on,c.cadence,r.visit_on)
  ) then raise exception 'class_calendar_reserved_day' using errcode='P0001'; end if;
end;
$$;


ALTER FUNCTION "public"."save_class_schedule_rules"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_rules" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_class_slot_rows"("p_owner" "uuid", "p_school" "uuid", "p_rows" "jsonb") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  row_data jsonb;
  school_name text;
  slot_id uuid;
  target_product uuid;
begin
  if coalesce(jsonb_typeof(p_rows),'') <> 'array' or jsonb_array_length(p_rows) not between 1 and 12 then
    raise invalid_parameter_value;
  end if;
  select name into school_name from public.class_schools
    where id=p_school and owner_user_id=p_owner and tier='a' and archived_at is null for no key update;
  if not found then raise no_data_found; end if;

  for row_data in select value from jsonb_array_elements(p_rows) order by value->>'id' loop
    slot_id := (row_data->>'id')::uuid;
    target_product := (row_data->>'productId')::uuid;
    if (row_data->>'new')::boolean then
      if target_product is null or not exists (
        select 1 from public.school_class_products where id=target_product and school_id=p_school
      ) then raise invalid_parameter_value; end if;
      if exists (
        select 1 from public.school_classes where id=slot_id and (school_id<>p_school or product_id is distinct from (row_data->>'productId')::uuid)
      ) then raise no_data_found; end if;
    end if;
    perform public.save_school_priced_slot(
      p_owner,p_school,slot_id,(row_data->>'new')::boolean,school_name,row_data->>'name',
      (row_data->>'date')::date,(row_data->>'time')::time,row_data->>'cadence',row_data->>'location',
      row_data->>'delivery',row_data->>'meetingUrl',(row_data->>'duration')::integer,
      case when (row_data->>'new')::boolean then target_product else null end,(row_data->>'fee')::integer
    );
    perform public.save_class_schedule_rules(p_owner,p_school,slot_id,row_data->'rules');
  end loop;
end;
$$;


ALTER FUNCTION "public"."save_class_slot_rows"("p_owner" "uuid", "p_school" "uuid", "p_rows" "jsonb") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_parari_work_collaborative"("p_work_id" "uuid", "p_expected_revision" integer, "p_title" "text", "p_content" "text", "p_visibility" "text", "p_render_mode" "text" DEFAULT NULL::"text", "p_physical_pagination" boolean DEFAULT NULL::boolean, "p_entry_mode" "text" DEFAULT NULL::"text") RETURNS TABLE("status" "text", "revision" integer, "updated_at" timestamp with time zone, "updated_by" "uuid")
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public'
    AS $$
declare
  v_user_id uuid;
  v_is_owner boolean := false;
  v_is_editor boolean := false;
  v_current_revision integer;
  v_current_updated_at timestamptz;
  v_current_updated_by uuid;
begin

  v_user_id := auth.uid();

  if v_user_id is null then
    raise exception 'authentication required'
      using errcode = '28000';
  end if;


  -- 入力値確認
  if p_title is null then
    raise exception 'title is required';
  end if;

  if p_content is null then
    raise exception 'content is required';
  end if;

  if p_visibility not in ('private', 'unlisted', 'public') then
    raise exception 'invalid visibility';
  end if;


  -- Owner確認
  select (b.owner = v_user_id)
  into v_is_owner
  from public.parari_books b
  where b.id = p_work_id
    and coalesce(b.is_deleted, false) = false;

  if not found then
    raise exception 'work not found'
      using errcode = 'P0002';
  end if;


  -- Editor確認
  select exists (
    select 1
    from public.parari_work_collaborators c
    where c.work_id = p_work_id
      and c.user_id = v_user_id
      and c.role = 'editor'
  )
  into v_is_editor;


  if not (v_is_owner or v_is_editor) then
    raise exception 'permission denied'
      using errcode = '42501';
  end if;


  -- revisionが一致した場合だけ保存する
  update public.parari_books b
  set
    title = p_title,
    content = p_content,
    visibility = p_visibility,
    is_public = (p_visibility = 'public'),

    render_mode =
      case
        when p_render_mode is null
          then b.render_mode
        else p_render_mode
      end,

    physical_pagination =
      case
        when p_physical_pagination is null
          then b.physical_pagination
        else p_physical_pagination
      end,

    entry_mode =
      case
        when p_entry_mode is null
          then b.entry_mode
        else p_entry_mode
      end,

    updated_by = v_user_id,
    updated_at = now()

  where b.id = p_work_id
    and b.revision = p_expected_revision

  returning
    b.revision,
    b.updated_at,
    b.updated_by
  into
    v_current_revision,
    v_current_updated_at,
    v_current_updated_by;


  -- UPDATEできなかった＝revision競合
  if not found then

    select
      b.revision,
      b.updated_at,
      b.updated_by
    into
      v_current_revision,
      v_current_updated_at,
      v_current_updated_by
    from public.parari_books b
    where b.id = p_work_id;

    return query
    select
      'conflict'::text,
      v_current_revision,
      v_current_updated_at,
      v_current_updated_by;

    return;
  end if;


  return query
  select
    'saved'::text,
    v_current_revision,
    v_current_updated_at,
    v_current_updated_by;

end;
$$;


ALTER FUNCTION "public"."save_parari_work_collaborative"("p_work_id" "uuid", "p_expected_revision" integer, "p_title" "text", "p_content" "text", "p_visibility" "text", "p_render_mode" "text", "p_physical_pagination" boolean, "p_entry_mode" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_school_class"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if p_school is null then
    if not p_new then raise no_data_found; end if;
    insert into public.class_schools(owner_user_id,name) values(p_owner,p_school_name) returning id into p_school;
  else
    perform 1 from public.class_schools
    where id=p_school and owner_user_id=p_owner and tier='a' and archived_at is null for no key update;
    if not found then raise no_data_found; end if;
  end if;
  perform 1 from public.school_recruitment where school_id=p_school for no key update;
  if p_new then
    if exists(select 1 from public.school_classes where id=p_class and school_id<>p_school) then raise no_data_found; end if;
    insert into public.school_classes(id,school_id,name,starts_on,starts_at,cadence,location,delivery,meeting_url,duration_minutes)
    values(p_class,p_school,p_class_name,p_starts_on,p_starts_at,p_cadence,p_location,p_delivery,p_meeting_url,p_duration)
    on conflict(id) do nothing;
  else
    update public.school_classes set name=p_class_name,starts_on=p_starts_on,starts_at=p_starts_at,cadence=p_cadence,
      location=p_location,delivery=p_delivery,meeting_url=p_meeting_url,duration_minutes=p_duration
    where id=p_class and school_id=p_school;
    if not found then raise no_data_found; end if;
  end if;
  return p_class;
end;
$$;


ALTER FUNCTION "public"."save_school_class"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_school_content_product"("p_owner" "uuid", "p_school" "uuid", "p_product" "uuid", "p_name" "text", "p_design" "jsonb", "p_classes" "uuid"[]) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner for update;
  if not found then raise no_data_found; end if;
  if exists(
    select 1 from unnest(p_classes) c(id) where not exists(select 1 from public.school_classes s
      where s.id=c.id and s.school_id=p_school and (s.product_id is null or s.product_id=p_product))
  ) then raise invalid_parameter_value; end if;
  -- Existing membership and reservation links determine whether a schedule can be moved safely.
  if exists(
    select 1 from public.school_class_assignments a join public.school_class_assignments b on a.enrollment_id=b.enrollment_id
    where a.school_id=p_school and a.class_id=any(p_classes) and not(b.class_id=any(p_classes))
  ) or exists (
    select 1 from public.school_classes c where c.school_id=p_school and c.product_id=p_product and not(c.id=any(p_classes))
      and (exists(select 1 from public.school_class_assignments a where a.class_id=c.id) or
           exists(select 1 from public.school_class_visit_reservations r where r.class_id=c.id))
  ) then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_products where id=p_product and school_id<>p_school) then raise no_data_found; end if;
  insert into public.school_class_products(id,school_id,name,design) values(p_product,p_school,p_name,p_design)
    on conflict(id) do update set name=excluded.name,design=excluded.design;
  update public.school_classes set product_id=null where school_id=p_school and product_id=p_product and not(id=any(p_classes));
  update public.school_classes set product_id=p_product where school_id=p_school and id=any(p_classes);
end;
$$;


ALTER FUNCTION "public"."save_school_content_product"("p_owner" "uuid", "p_school" "uuid", "p_product" "uuid", "p_name" "text", "p_design" "jsonb", "p_classes" "uuid"[]) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_school_content_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if p_product is not null and (not p_new or not exists(select 1 from public.school_class_products
    where id=p_product and school_id=p_school)) then raise invalid_parameter_value; end if;
  perform public.save_school_class(p_owner,p_school,p_class,p_new,p_school_name,p_class_name,
    p_starts_on,p_starts_at,p_cadence,p_location,p_delivery,p_meeting_url,p_duration);
  if p_product is not null then
    update public.school_classes set product_id=p_product where id=p_class and school_id=p_school and product_id is null;
  end if;
  return p_class;
end;
$$;


ALTER FUNCTION "public"."save_school_content_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."save_school_priced_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid", "p_fee" integer) RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if p_product is not null and (not p_new or not exists(select 1 from public.school_class_products
    where id=p_product and school_id=p_school)) then raise invalid_parameter_value; end if;
  perform public.save_school_class(p_owner,p_school,p_class,p_new,p_school_name,p_class_name,
    p_starts_on,p_starts_at,p_cadence,p_location,p_delivery,p_meeting_url,p_duration);
  if p_product is not null then
    update public.school_classes set product_id=p_product where id=p_class and school_id=p_school and product_id is null;
  end if;
  update public.school_classes set fee_override_yen=p_fee where id=p_class;
  return p_class;
end;
$$;


ALTER FUNCTION "public"."save_school_priced_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid", "p_fee" integer) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."school_class_runs_on"("p_class" "uuid", "p_first" "date", "p_cadence" "text", "p_day" "date") RETURNS boolean
    LANGUAGE "sql" STABLE
    SET "search_path" TO ''
    AS $$
  select coalesce(
    (select p_day=any(s.days) from public.school_class_monthly_schedules s
      where s.class_id=p_class and s.month=date_trunc('month',p_day::timestamp)::date),
    (select p_day>=p_first and exists (
      select 1 from jsonb_array_elements(c.schedule_rules->'rules') r
      where case r->>'kind'
        when 'weekly' then extract(dow from p_day)=(r->>'weekday')::integer
        when 'nth' then extract(dow from p_day)=(r->>'weekday')::integer
          and ceil(extract(day from p_day)/7)=(r->>'ordinal')::integer
        when 'date' then extract(day from p_day)=(r->>'date')::integer
        else false end
    ) from public.school_classes c
    where c.id=p_class and jsonb_array_length(c.schedule_rules->'rules')>0),
    public.class_runs_on(p_first,p_cadence,p_day)
  );
$$;


ALTER FUNCTION "public"."school_class_runs_on"("p_class" "uuid", "p_first" "date", "p_cadence" "text", "p_day" "date") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_application_entry_pricing"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_amount numeric;
  v_currency text;
  v_application_amount numeric;
  v_application_currency text;
  v_payment_method text;
  v_payment_confirmation_required boolean;
  v_acceptance_mode text;
  v_payment_satisfied boolean;
  v_qualification_satisfied boolean;
begin
  select
    coalesce(a.payment_amount, 0),
    coalesce(nullif(a.payment_currency, ''), 'JPY'),
    a.payment_method,
    coalesce(a.payment_confirmation_required, false),
    a.acceptance_mode
  into
    v_application_amount,
    v_application_currency,
    v_payment_method,
    v_payment_confirmation_required,
    v_acceptance_mode
  from public.applications a
  where a.id = new.application_id;

  if not found then
    raise exception 'application not found for application entry';
  end if;

  if new.calendar_occurrence_id is not null then
    select
      coalesce(o.fee_amount, 0),
      coalesce(nullif(o.fee_currency, ''), 'JPY')
    into v_amount, v_currency
    from public.calendar_occurrences o
    where o.id = new.calendar_occurrence_id;

    if not found then
      raise exception 'calendar occurrence not found for application entry';
    end if;

    new.pricing_source := 'calendar_occurrence';
  else
    v_amount := v_application_amount;
    v_currency := v_application_currency;
    new.pricing_source := 'application';
  end if;

  new.pricing_amount := v_amount;
  new.pricing_currency := v_currency;
  new.expired_at := null;

  if v_amount > 0 then
    new.payment_status := 'unpaid';

    v_payment_satisfied := case
      when v_payment_method = 'on_site' then true
      when v_payment_method in ('none', 'parari') then false
      else not v_payment_confirmation_required
    end;
  else
    new.payment_status := 'not_required';
    v_payment_satisfied := true;
  end if;

  if v_acceptance_mode = 'approval' then
    new.qualification_status := 'pending';
    v_qualification_satisfied := false;
  else
    new.qualification_status := 'not_required';
    v_qualification_satisfied := true;
  end if;

  if
    v_amount > 0
    and v_payment_method = 'parari'
    and v_acceptance_mode = 'instant'
  then
    new.payment_hold_expires_at := now() + interval '15 minutes';
  else
    new.payment_hold_expires_at := null;
  end if;

  new.status := case
    when v_qualification_satisfied and v_payment_satisfied
      then 'confirmed'
    else 'submitted'
  end;

  return new;
end;
$$;


ALTER FUNCTION "public"."set_application_entry_pricing"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_class_a_admission"("p_owner" "uuid", "p_school" "uuid", "p_application" "uuid") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  v_class uuid;
  v_previous uuid;
begin
  perform 1 from public.class_schools where id = p_school and owner_user_id = p_owner and tier = 'a' for update;
  if not found then raise no_data_found; end if;
  select id into strict v_class from public.school_classes where school_id = p_school order by starts_on,id limit 1;
  select application_id into v_previous from public.school_admission_applications where school_id = p_school;

  perform 1 from public.applications where id in (v_previous, p_application) order by id for no key update;
  if p_application is not null and not exists (
    select 1 from public.applications
    where id = p_application and owner_user_id = p_owner and application_type = 'SCHOOL'
      and origin = 'manual' and calendar_item_id is null and archived_at is null
  ) then raise no_data_found; end if;

  if v_previous is not distinct from p_application then return; end if;
  delete from public.school_admission_applications where school_id = p_school;
  if p_application is null then return; end if;

  insert into public.school_admission_applications (application_id, school_id, class_id)
  values (p_application, p_school, v_class);

  -- Include completed admissions from before the operator linked the form.
  perform public.apply_school_admission(p_application, entry.user_id, entry.applicant_name)
  from (
    select distinct on (user_id) user_id, applicant_name
    from public.application_entries
    where application_id = p_application and status = 'confirmed' and user_id is not null
      and calendar_occurrence_id is null and calendar_recurring_booking_id is null
    order by user_id, created_at, id
  ) entry;
end;
$$;


ALTER FUNCTION "public"."set_class_a_admission"("p_owner" "uuid", "p_school" "uuid", "p_application" "uuid") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_class_business_archived"("p_owner" "uuid", "p_school" "uuid", "p_archived" boolean) RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner and tier='a' for update;
  if not found then raise no_data_found; end if;
  if p_archived then
    update public.school_recruitment set enabled=false where school_id=p_school and enabled;
    update public.class_schools set archived_at=coalesce(archived_at,now()) where id=p_school;
  else
    update public.class_schools set archived_at=null where id=p_school and archived_at is not null;
  end if;
end;
$$;


ALTER FUNCTION "public"."set_class_business_archived"("p_owner" "uuid", "p_school" "uuid", "p_archived" boolean) OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_class_visit_surcharge"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  new.surcharge_yen := coalesce(public.class_visit_surcharge(new.school_id,new.enrollment_id,new.class_id,new.makeup_id),0);
  return new;
end;
$$;


ALTER FUNCTION "public"."set_class_visit_surcharge"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_first_published_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  -- 新規作成時に最初から public の場合
  if TG_OP = 'INSERT' then
    if new.published_at is null
       and (
         new.visibility = 'public'
         or new.is_public = true
       )
    then
      new.published_at = now();
    end if;

    return new;
  end if;

  -- 既存作品が初めて public になった場合
  if TG_OP = 'UPDATE' then
    if new.published_at is null
       and (
         new.visibility = 'public'
         or new.is_public = true
       )
       and not (
         coalesce(old.visibility = 'public', false)
         or coalesce(old.is_public, false)
       )
    then
      new.published_at = now();
    end if;

    return new;
  end if;

  return new;
end;
$$;


ALTER FUNCTION "public"."set_first_published_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_parari_social_profile_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  new.updated_at = now();
  return new;
end;
$$;


ALTER FUNCTION "public"."set_parari_social_profile_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_school_member_classes"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_classes" "uuid"[], "p_mode" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  selected_product uuid;
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner for update;
  if not found then raise no_data_found; end if;
  perform 1 from public.school_enrollments e join public.class_schools s on s.id=e.school_id
    where e.school_id=p_school and e.id=p_member and s.owner_user_id=p_owner for update of e;
  if not found then raise no_data_found; end if;
  if p_mode not in ('fixed','multiple','flexible') or coalesce(cardinality(p_classes),0)<1 or
    (p_mode='fixed' and cardinality(p_classes)<>1) or
    exists(select 1 from unnest(p_classes) c(id) where not exists(select 1 from public.school_classes sc where sc.school_id=p_school and sc.id=c.id))
  then raise invalid_parameter_value; end if;
  select product_id into selected_product from public.school_classes where id=p_classes[1] and school_id=p_school;
  if exists(select 1 from public.school_classes where school_id=p_school and id=any(p_classes)
    and product_id is distinct from selected_product) then raise invalid_parameter_value; end if;
  update public.school_enrollments set participation_mode='assigned', class_participation=p_mode where id=p_member;
  delete from public.school_class_assignments a using public.school_classes c
    where a.class_id=c.id and a.school_id=p_school and a.enrollment_id=p_member
      and not(a.class_id=any(p_classes)) and (not a.self_selected or c.product_id is not distinct from selected_product);
  if p_mode='flexible' then
    update public.school_class_assignments set self_selected=false
      where school_id=p_school and enrollment_id=p_member and class_id=any(p_classes) and self_selected;
  end if;
  insert into public.school_class_assignments(school_id,enrollment_id,class_id)
    select p_school,p_member,c from unnest(p_classes) c on conflict do nothing;
end;
$$;


ALTER FUNCTION "public"."set_school_member_classes"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_classes" "uuid"[], "p_mode" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."set_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  -- 公開設定やシステム管理情報だけの変更では
  -- 作品の更新日時を変更しない。
  if (
    to_jsonb(new)
      - array[
          'visibility',
          'is_public',
          'published_at',
          'revision',
          'updated_at',
          'updated_by'
        ]
  ) is not distinct from (
    to_jsonb(old)
      - array[
          'visibility',
          'is_public',
          'published_at',
          'revision',
          'updated_at',
          'updated_by'
        ]
  ) then
    return new;
  end if;

  new.updated_at := now();

  return new;
end;
$$;


ALTER FUNCTION "public"."set_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."submit_direct_class_application"("p_public" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text") RETURNS "uuid"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  r public.school_recruitment%rowtype;
  current_terms text;
  result_id uuid;
begin
  select * into strict r from public.school_recruitment
  where public_id=p_public and enabled and route='direct' for update;
  if not exists(select 1 from public.class_schools s join public.profiles p on p.user_id=s.owner_user_id
    where s.id=r.school_id and p.is_monitor) then raise no_data_found; end if;
  select terms into current_terms from public.school_admission_settings where school_id=r.school_id;
  if r.information is distinct from p_information or coalesce(current_terms,'') is distinct from p_terms then
    raise invalid_parameter_value;
  end if;
  select id into result_id from public.school_admission_cases
  where school_id=r.school_id and applicant_email=p_email and name=p_name and source='public'
    and intake_slot_id is null and recruitment_offer_id is null and requested_class_id is null and decision <> 'withdrawn';
  if result_id is not null then return result_id; end if;
  insert into public.school_admission_cases
    (id,school_id,name,contact,source,briefing,test,decision,payment,applicant_email,applicant_name,intake_agreement,consent_at,agreed_terms)
  values(gen_random_uuid(),r.school_id,p_name,p_email,'public','skip','skip','pending',r.payment_mode,p_email,p_applicant,p_information,now(),p_terms)
  returning id into result_id;
  return result_id;
end;
$$;


ALTER FUNCTION "public"."submit_direct_class_application"("p_public" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."submit_school_intake_profile"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_audience" "text", "p_fields" "jsonb", "p_information" "text", "p_terms" "text") RETURNS TABLE("case_id" "uuid", "starts_at" timestamp with time zone, "school_name" "text", "kind" "text")
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $_$
declare
  r public.school_recruitment%rowtype;
  candidate public.school_admission_cases%rowtype;
  booked record;
  cid uuid;
  profile_contact text;
  applicant text;
  phone text;
  field text;
  effective_route text;
  configured_audience text;
  offer_information text;
  class_audience text;
  current_terms text;
begin
  if p_audience is null or p_audience not in ('adult','minor') or jsonb_typeof(p_fields) is distinct from 'object' then raise invalid_parameter_value; end if;
  foreach field in array array['name','email'] || case when p_audience='minor' then
    array['guardianName','guardianEmail','guardianPhone','guardianAddress'] else array[]::text[] end loop
    if jsonb_typeof(p_fields->field) is distinct from 'string' or length(btrim(p_fields->>field))=0 then raise invalid_parameter_value; end if;
  end loop;
  for field in select jsonb_object_keys(p_fields) loop
    if field not in ('name','email','phone','address','school','guardianName','guardianEmail','guardianPhone','guardianAddress')
      or jsonb_typeof(p_fields->field) is distinct from 'string' or length(p_fields->>field)>300 then raise invalid_parameter_value; end if;
  end loop;
  if length(p_fields->>'name')>120 or length(p_fields->>'guardianName')>120 or
    length(p_fields->>'email')>254 or (p_fields->>'email') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' or
    (p_audience='minor' and (length(p_fields->>'guardianEmail')>254 or (p_fields->>'guardianEmail') !~ '^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$')) or
    (coalesce(p_fields->>'phone','')<>'' and (p_fields->>'phone') !~ '^[+0-9()[:space:]-]{7,30}$') or
    (p_audience='minor' and (p_fields->>'guardianPhone') !~ '^[+0-9()[:space:]-]{7,30}$') then raise invalid_parameter_value; end if;
  profile_contact := lower(case when p_audience='minor' then p_fields->>'guardianEmail' else p_fields->>'email' end);
  applicant := case when p_audience='minor' then p_fields->>'guardianName' else p_fields->>'name' end;
  phone := case when p_audience='minor' then p_fields->>'guardianPhone' else p_fields->>'phone' end;
  select * into strict r from public.school_recruitment where public_id=p_public and enabled for update;
  select coalesce(r.audience,settings.briefing_design->>'audience','adult') into configured_audience
    from (select 1) base left join public.school_admission_settings settings on settings.school_id=r.school_id;
  if p_offer is not null then
    select coalesce(o.audience_override,configured_audience),o.information into strict configured_audience,offer_information
      from public.school_recruitment_offers o where o.id=p_offer and o.school_id=r.school_id and o.enabled;
  end if;
  if p_class is not null then
    select product.design->>'audience' into class_audience
      from public.school_classes c left join public.school_class_products product on product.id=c.product_id and product.school_id=c.school_id
      where c.id=p_class and c.school_id=r.school_id;
    if not found then raise no_data_found; end if;
    configured_audience := coalesce(class_audience,configured_audience);
  elsif p_offer is null and exists(select 1 from public.school_class_products where school_id=r.school_id and design ? 'audience') then
    raise invalid_parameter_value;
  end if;
  if p_audience is distinct from configured_audience then raise invalid_parameter_value; end if;
  if p_offer is not null and coalesce(nullif(btrim(offer_information),''),r.information) is distinct from p_information
    then raise invalid_parameter_value; end if;
  effective_route := r.route;
  if p_offer is not null then
    select coalesce(o.route_override,r.route) into strict effective_route from public.school_recruitment_offers o
      where o.id=p_offer and o.school_id=r.school_id and o.enabled;
    select * into strict booked from public.submit_school_offer(p_public,p_offer,p_class,p_slot,p_fields->>'name',applicant,profile_contact,offer_information,p_terms,phone);
    cid := booked.case_id;
  elsif effective_route='direct' and p_class is not null then
    if not exists(select 1 from public.class_schools school join public.profiles profile on profile.user_id=school.owner_user_id
      where school.id=r.school_id and profile.is_monitor) then raise no_data_found; end if;
    select settings.terms into current_terms from public.school_admission_settings settings where settings.school_id=r.school_id;
    if r.information is distinct from p_information or coalesce(current_terms,'') is distinct from p_terms then raise invalid_parameter_value; end if;
    select c.id into cid from public.school_admission_cases c where c.school_id=r.school_id and c.applicant_email=profile_contact
      and c.name=p_fields->>'name' and c.source='public' and c.intake_slot_id is null and c.recruitment_offer_id is null
      and c.requested_class_id=p_class and c.decision<>'withdrawn';
    if cid is null then
      insert into public.school_admission_cases(id,school_id,name,contact,source,briefing,test,decision,payment,applicant_email,
        applicant_name,intake_agreement,consent_at,agreed_terms,requested_class_id)
      values(gen_random_uuid(),r.school_id,p_fields->>'name',profile_contact,'public','skip','skip','pending',r.payment_mode,profile_contact,
        applicant,p_information,now(),p_terms,p_class) returning id into cid;
    end if;
  elsif effective_route='direct' then
    cid := public.submit_direct_class_application(p_public,p_fields->>'name',applicant,profile_contact,p_information,p_terms);
  else
    select * into strict booked from public.book_school_intake(p_public,p_slot,p_fields->>'name',applicant,profile_contact,p_information,phone);
    cid := booked.case_id;
  end if;
  select * into strict candidate from public.school_admission_cases where id=cid and school_id=r.school_id for update;
  if candidate.requested_class_id is not null and candidate.requested_class_id is distinct from p_class then raise invalid_parameter_value; end if;
  -- Retries cannot replace another applicant's saved identity or change adult/minor status.
  if candidate.applicant_audience is not null and
    (candidate.applicant_audience is distinct from p_audience or candidate.application_fields is distinct from p_fields)
    or candidate.applicant_audience is null and (candidate.enrollment_id is not null or candidate.invite_token is not null or candidate.applicant_user_id is not null)
    then raise invalid_parameter_value; end if;
  update public.school_admission_cases set applicant_audience=p_audience,application_fields=p_fields,requested_class_id=coalesce(requested_class_id,p_class),
    intake_agreement=case when candidate.applicant_audience is null then p_information else intake_agreement end,
    learner_email=case when p_audience='minor' then lower(p_fields->>'email') end,applicant_phone=nullif(phone,'') where id=cid;
  return query select cid,case when effective_route='briefing' then candidate.briefing_at else null end,s.name,r.kind
    from public.class_schools s where s.id=r.school_id;
end;
$_$;


ALTER FUNCTION "public"."submit_school_intake_profile"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_audience" "text", "p_fields" "jsonb", "p_information" "text", "p_terms" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."submit_school_offer"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text", "p_phone" "text") RETURNS TABLE("case_id" "uuid", "starts_at" timestamp with time zone, "school_name" "text", "kind" "text")
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
declare
  offer public.school_recruitment_offers%rowtype;
  recruitment public.school_recruitment%rowtype;
  candidate public.school_admission_cases%rowtype;
  booked record;
  terms text;
begin
  select * into strict recruitment from public.school_recruitment where public_id=p_public and enabled for update;
  select * into strict offer from public.school_recruitment_offers
    where id=p_offer and school_id=recruitment.school_id and enabled for share;
  if offer.information is distinct from p_information or p_class is null or not(p_class=any(offer.class_ids)) or
    not exists(select 1 from public.school_classes where school_id=offer.school_id and id=p_class)
  then raise invalid_parameter_value; end if;
  if coalesce(offer.route_override,recruitment.route)='briefing' then
    select * into strict booked from public.book_school_offer_intake(p_public,p_slot,p_name,p_applicant,p_email,recruitment.information,p_phone,p_offer);
    update public.school_admission_cases c set recruitment_offer_id=p_offer, requested_class_id=p_class, intake_agreement=p_information
      where id=booked.case_id and (recruitment_offer_id is null or recruitment_offer_id=p_offer and requested_class_id=p_class);
    if not found then raise invalid_parameter_value; end if;
    return query select booked.case_id, booked.starts_at, booked.school_name, booked.kind;
  else
    if not exists(select 1 from public.class_schools s join public.profiles p on p.user_id=s.owner_user_id
      where s.id=offer.school_id and p.is_monitor) then raise no_data_found; end if;
    select settings.terms into terms from public.school_admission_settings settings where school_id=offer.school_id;
    if coalesce(terms,'') is distinct from p_terms then raise invalid_parameter_value; end if;
    select * into candidate from public.school_admission_cases
      where recruitment_offer_id=p_offer and requested_class_id=p_class and applicant_email=p_email and name=p_name
        and source='public' and intake_slot_id is null and decision <> 'withdrawn';
    if not found then
      insert into public.school_admission_cases(id,school_id,name,contact,source,briefing,test,decision,payment,applicant_email,
        applicant_name,intake_agreement,consent_at,agreed_terms,recruitment_offer_id,requested_class_id)
      values(gen_random_uuid(),offer.school_id,p_name,p_email,'public','skip','skip','pending',recruitment.payment_mode,p_email,
        p_applicant,p_information,now(),p_terms,p_offer,p_class) returning * into candidate;
    end if;
    return query select candidate.id,null::timestamptz,s.name,recruitment.kind from public.class_schools s where s.id=offer.school_id;
  end if;
end;
$$;


ALTER FUNCTION "public"."submit_school_offer"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text", "p_phone" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."superuser_get_operator_user_by_email"("p_email" "text") RETURNS TABLE("user_id" "uuid", "email" "text", "username" "text", "display_name" "text", "parari_role" "text", "parari_active" boolean, "cpp_role" "text", "cpp_active" boolean, "is_superuser" boolean)
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'auth', 'pg_temp'
    AS $$
begin
  if not exists (
    select 1
    from public.parari_superusers s
    where s.user_id = auth.uid()
      and s.is_active = true
  ) then
    raise exception 'superuser access required';
  end if;

  if nullif(trim(coalesce(p_email, '')), '') is null then
    return;
  end if;

  return query
  select
    u.id,
    u.email::text,
    p.username,
    p.display_name,
    ps.role,
    coalesce(ps.is_active, false),
    cs.role,
    coalesce(cs.is_active, false),
    coalesce(su.is_active, false)
  from auth.users u
  left join public.profiles p on p.user_id = u.id
  left join public.parari_staff_users ps on ps.user_id = u.id
  left join public.cpp_staff_users cs on cs.user_id = u.id
  left join public.parari_superusers su on su.user_id = u.id
  where lower(u.email) = lower(trim(p_email))
  limit 1;
end;
$$;


ALTER FUNCTION "public"."superuser_get_operator_user_by_email"("p_email" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."superuser_set_operator_access"("p_user_id" "uuid", "p_scope" "text", "p_enabled" boolean, "p_role" "text" DEFAULT 'staff'::"text") RETURNS "void"
    LANGUAGE "plpgsql" SECURITY DEFINER
    SET "search_path" TO 'public', 'pg_temp'
    AS $$
begin
  if not exists (
    select 1 from public.parari_superusers s
    where s.user_id = auth.uid() and s.is_active = true
  ) then
    raise exception 'superuser access required';
  end if;

  if p_scope not in ('parari', 'cpp') then
    raise exception 'invalid scope';
  end if;

  if p_role not in ('admin', 'staff') then
    raise exception 'invalid role';
  end if;

  if p_scope = 'parari' then
    insert into public.parari_staff_users (user_id, role, is_active)
    values (p_user_id, p_role, p_enabled)
    on conflict (user_id) do update
      set role = excluded.role,
          is_active = excluded.is_active;
  else
    insert into public.cpp_staff_users (user_id, role, is_active)
    values (p_user_id, p_role, p_enabled)
    on conflict (user_id) do update
      set role = excluded.role,
          is_active = excluded.is_active;
  end if;
end;
$$;


ALTER FUNCTION "public"."superuser_set_operator_access"("p_user_id" "uuid", "p_scope" "text", "p_enabled" boolean, "p_role" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."sync_school_admission"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  if new.status <> 'confirmed' or new.user_id is null or new.calendar_occurrence_id is not null
      or new.calendar_recurring_booking_id is not null then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.status = 'confirmed' and old.user_id = new.user_id then
    return new;
  end if;

  -- Serialize confirmations with linking and unlinking the admission form.
  perform 1 from public.applications where id = new.application_id and application_type = 'SCHOOL'
    and origin = 'manual' and calendar_item_id is null for no key update;
  if found then
    perform public.apply_school_admission(new.application_id, new.user_id, new.applicant_name);
  end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."sync_school_admission"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."touch_application_entry_updated_at"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    AS $$
begin
  new.updated_at := now();
  return new;
end;
$$;


ALTER FUNCTION "public"."touch_application_entry_updated_at"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."update_class_a_schedule"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") RETURNS "void"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  update public.class_schools set name = p_school_name
  where id = p_school and owner_user_id = p_owner and tier = 'a';
  if not found then raise no_data_found; end if;
  update public.school_classes
  set name = p_class_name, starts_on = p_starts_on, starts_at = p_starts_at, cadence = p_cadence, location = p_location
  where school_id = p_school;
end;
$$;


ALTER FUNCTION "public"."update_class_a_schedule"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_commerce_work_access"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
 if not exists(select 1 from public.parari_books b where b.id=new.work_id and b.owner=new.owner_user_id) then raise exception 'Work owner mismatch'; end if;
 if new.one_time_product_id is not null and not exists(select 1 from public.commerce_products p where p.id=new.one_time_product_id and p.owner_user_id=new.owner_user_id and p.work_id=new.work_id and p.billing_interval='one_time') then raise exception 'Single purchase product mismatch'; end if;
 if new.subscription_product_id is not null and not exists(select 1 from public.commerce_products p where p.id=new.subscription_product_id and p.owner_user_id=new.owner_user_id and p.billing_interval='monthly') then raise exception 'Subscription product mismatch'; end if;
 return new;
end $$;


ALTER FUNCTION "public"."validate_commerce_work_access"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."validate_school_class_monthly_schedule"() RETURNS "trigger"
    LANGUAGE "plpgsql"
    SET "search_path" TO ''
    AS $$
begin
  -- The reservation procedures also lock this row before deciding whether the day is bookable.
  perform 1 from public.school_classes where id=new.class_id for update;
  if exists (
    select 1 from unnest(new.days) as selected(day)
    where day is null or day < new.month or day >= new.month + interval '1 month'
  ) then raise invalid_parameter_value; end if;
  if exists (
    select 1 from public.school_class_visit_reservations r
    where r.class_id=new.class_id and r.visit_on>=new.month and r.visit_on<new.month+interval '1 month'
      and not (r.visit_on=any(new.days))
  ) then raise exception 'class_calendar_reserved_day' using errcode='P0001'; end if;
  return new;
end;
$$;


ALTER FUNCTION "public"."validate_school_class_monthly_schedule"() OWNER TO "postgres";


CREATE OR REPLACE FUNCTION "public"."verified_class_guardian"("p_user" "uuid", "p_email" "text") RETURNS boolean
    LANGUAGE "sql" STABLE SECURITY DEFINER
    SET "search_path" TO ''
    AS $$
  select exists(select 1 from auth.users u where u.id=p_user
    and u.email_confirmed_at is not null and lower(u.email)=lower(p_email));
$$;


ALTER FUNCTION "public"."verified_class_guardian"("p_user" "uuid", "p_email" "text") OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."application_entries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "application_id" "uuid" NOT NULL,
    "applicant_user_id" "uuid",
    "applicant_email" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source_work_id" "uuid",
    "source_panel_id" "text",
    "publisher_user_id" "uuid",
    "message" "text",
    "status" "text" DEFAULT 'submitted'::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "applicant_name" "text"
);


ALTER TABLE "archive"."application_entries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."application_pass_books" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "application_id" "uuid" NOT NULL,
    "book_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "archive"."application_pass_books" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."applications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "event_name" "text" NOT NULL,
    "event_date" timestamp with time zone,
    "deadline" timestamp with time zone,
    "capacity" integer,
    "button_label" "text" DEFAULT '参加する'::"text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "description" "text",
    "visibility" "text" DEFAULT 'private'::"text" NOT NULL,
    "location" "text",
    CONSTRAINT "applications_capacity_check" CHECK ((("capacity" IS NULL) OR ("capacity" >= 1))),
    CONSTRAINT "applications_status_check1" CHECK (("status" = ANY (ARRAY['draft'::"text", 'open'::"text", 'closed'::"text"])))
);


ALTER TABLE "archive"."applications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."applications_legacy" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "book_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'confirmed'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "applications_status_check" CHECK (("status" = ANY (ARRAY['confirmed'::"text", 'waitlisted'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "archive"."applications_legacy" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."catalog_prices" (
    "stripe_price_id" "text" NOT NULL,
    "product_name" "text" NOT NULL,
    "price_name" "text" NOT NULL,
    "unit_amount" integer DEFAULT 0 NOT NULL,
    "currency" "text" NOT NULL,
    "active" boolean DEFAULT false NOT NULL,
    "metadata" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "archive"."catalog_prices" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."entitlements" (
    "id" bigint NOT NULL,
    "user_id" "uuid" NOT NULL,
    "sku" "text" NOT NULL,
    "start_at" timestamp with time zone NOT NULL,
    "end_at" timestamp with time zone NOT NULL,
    "source_purchase_id" bigint NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "archive"."entitlements" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "archive"."entitlements_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "archive"."entitlements_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "archive"."entitlements_id_seq" OWNED BY "archive"."entitlements"."id";



CREATE TABLE IF NOT EXISTS "archive"."gtp_answers" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "attempt_id" "uuid" NOT NULL,
    "page_id" "text",
    "panel_id" "text" NOT NULL,
    "value" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL
);


ALTER TABLE "archive"."gtp_answers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."gtp_attempts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "user_id" "uuid",
    "session_id" "text" NOT NULL,
    "meta" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL
);


ALTER TABLE "archive"."gtp_attempts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."gtp_event_cards" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "session_id" "text" NOT NULL,
    "list_id" "text" NOT NULL,
    "card_key" "text" NOT NULL,
    "values" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "deleted_at" timestamp with time zone
);


ALTER TABLE "archive"."gtp_event_cards" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."list_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "list_key" "text" NOT NULL,
    "data" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "archive"."list_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."product_pages" (
    "sku" "text" NOT NULL,
    "title" "text" NOT NULL,
    "short_description" "text" NOT NULL,
    "long_description" "text" NOT NULL,
    "sort_order" integer DEFAULT 100 NOT NULL,
    "is_public" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "entry_path" "text"
);


ALTER TABLE "archive"."product_pages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "archive"."purchases" (
    "id" bigint NOT NULL,
    "user_id" "uuid" NOT NULL,
    "stripe_event_id" "text" NOT NULL,
    "stripe_customer_id" "text",
    "stripe_payment_intent_id" "text" NOT NULL,
    "amount" integer NOT NULL,
    "currency" "text" NOT NULL,
    "raw" "jsonb" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "archive"."purchases" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "archive"."purchases_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "archive"."purchases_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "archive"."purchases_id_seq" OWNED BY "archive"."purchases"."id";



CREATE TABLE IF NOT EXISTS "archive"."user_entitlements" (
    "id" bigint NOT NULL,
    "user_id" "uuid" NOT NULL,
    "entitlement_key" "text" NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ends_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "archive"."user_entitlements" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "archive"."user_entitlements_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "archive"."user_entitlements_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "archive"."user_entitlements_id_seq" OWNED BY "archive"."user_entitlements"."id";



CREATE TABLE IF NOT EXISTS "archive"."webhook_errors" (
    "id" bigint NOT NULL,
    "event_type" "text",
    "reason" "text",
    "payload" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "archive"."webhook_errors" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "archive"."webhook_errors_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "archive"."webhook_errors_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "archive"."webhook_errors_id_seq" OWNED BY "archive"."webhook_errors"."id";



CREATE TABLE IF NOT EXISTS "archive"."webhook_logs" (
    "id" bigint NOT NULL,
    "event_type" "text" NOT NULL,
    "event_id" "text" NOT NULL,
    "seen_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "payload" "jsonb"
);


ALTER TABLE "archive"."webhook_logs" OWNER TO "postgres";


CREATE SEQUENCE IF NOT EXISTS "archive"."webhook_logs_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE "archive"."webhook_logs_id_seq" OWNER TO "postgres";


ALTER SEQUENCE "archive"."webhook_logs_id_seq" OWNED BY "archive"."webhook_logs"."id";



CREATE TABLE IF NOT EXISTS "cpp_private"."alumni_participation" (
    "user_id" "uuid" NOT NULL,
    "choice" "text" DEFAULT 'alumni'::"text" NOT NULL,
    "paused_membership_id" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "alumni_participation_choice_check" CHECK (("choice" = ANY (ARRAY['alumni'::"text", 'researcher'::"text"])))
);


ALTER TABLE "cpp_private"."alumni_participation" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "cpp_private"."alumni_test_accounts" (
    "operator_user_id" "uuid" NOT NULL,
    "test_user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "alumni_test_accounts_check" CHECK (("operator_user_id" <> "test_user_id"))
);


ALTER TABLE "cpp_private"."alumni_test_accounts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "cpp_private"."company_researcher_access" (
    "company_id" "uuid" NOT NULL,
    "payment_reference" "text" NOT NULL,
    "verified_by" "uuid" NOT NULL,
    "verified_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "valid_until" timestamp with time zone NOT NULL,
    "revoked_at" timestamp with time zone,
    CONSTRAINT "company_researcher_access_payment_reference_check" CHECK (("length"(TRIM(BOTH FROM "payment_reference")) > 0))
);


ALTER TABLE "cpp_private"."company_researcher_access" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "cpp_private"."live_operator_presence" (
    "user_id" "uuid" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "last_seen_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "cpp_private"."live_operator_presence" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "cpp_private"."message_blocks" (
    "owner_id" "uuid" NOT NULL,
    "blocked_id" "uuid" NOT NULL,
    CONSTRAINT "message_blocks_check" CHECK (("owner_id" <> "blocked_id"))
);


ALTER TABLE "cpp_private"."message_blocks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "cpp_private"."message_preferences" (
    "user_id" "uuid" NOT NULL,
    "accepting" boolean DEFAULT true NOT NULL
);


ALTER TABLE "cpp_private"."message_preferences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "cpp_private"."message_threads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_a" "uuid" NOT NULL,
    "user_b" "uuid" NOT NULL,
    "started_by" "uuid" NOT NULL,
    "pending_exception" boolean DEFAULT false NOT NULL,
    "read_a" bigint DEFAULT 0 NOT NULL,
    "read_b" bigint DEFAULT 0 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "message_threads_check" CHECK (("user_a" < "user_b")),
    CONSTRAINT "message_threads_check1" CHECK ((("started_by" = "user_a") OR ("started_by" = "user_b")))
);


ALTER TABLE "cpp_private"."message_threads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "cpp_private"."messages" (
    "id" bigint NOT NULL,
    "thread_id" "uuid" NOT NULL,
    "sender_id" "uuid" NOT NULL,
    "body" "text" NOT NULL,
    "exception_delivery" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "clock_timestamp"() NOT NULL,
    CONSTRAINT "messages_body_check" CHECK ((("length"(TRIM(BOTH FROM "body")) >= 1) AND ("length"(TRIM(BOTH FROM "body")) <= 4000)))
);


ALTER TABLE "cpp_private"."messages" OWNER TO "postgres";


ALTER TABLE "cpp_private"."messages" ALTER COLUMN "id" ADD GENERATED ALWAYS AS IDENTITY (
    SEQUENCE NAME "cpp_private"."messages_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "cpp_private"."mode_users" (
    "user_id" "uuid" NOT NULL,
    "protected" boolean DEFAULT false NOT NULL,
    "mode" "text" DEFAULT 'researcher'::"text" NOT NULL,
    CONSTRAINT "mode_users_mode_check" CHECK (("mode" = ANY (ARRAY['researcher'::"text", 'company'::"text", 'admin'::"text", 'alumni'::"text"])))
);


ALTER TABLE "cpp_private"."mode_users" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."application_guest_verifications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "application_id" "uuid" NOT NULL,
    "applicant_name" "text" NOT NULL,
    "applicant_email" "text" NOT NULL,
    "form_submission_id" "uuid",
    "calendar_occurrence_id" "uuid",
    "answers" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "token_hash" "text" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "application_guest_verifications_answers_object" CHECK (("jsonb_typeof"("answers") = 'object'::"text")),
    CONSTRAINT "application_guest_verifications_email_check" CHECK ((("char_length"("btrim"("applicant_email")) >= 3) AND ("char_length"("btrim"("applicant_email")) <= 320))),
    CONSTRAINT "application_guest_verifications_name_check" CHECK ((("char_length"("btrim"("applicant_name")) >= 1) AND ("char_length"("btrim"("applicant_name")) <= 120))),
    CONSTRAINT "application_guest_verifications_token_hash_check" CHECK (("token_hash" ~ '^[0-9a-f]{64}$'::"text"))
);


ALTER TABLE "public"."application_guest_verifications" OWNER TO "postgres";


COMMENT ON TABLE "public"."application_guest_verifications" IS 'Short-lived server-only guest APPLICATION requests awaiting email verification. No application_entry is created until verification succeeds.';



CREATE TABLE IF NOT EXISTS "public"."application_payments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "entry_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "provider" "text" DEFAULT 'square'::"text" NOT NULL,
    "status" "text" DEFAULT 'created'::"text" NOT NULL,
    "amount" numeric NOT NULL,
    "currency" "text" NOT NULL,
    "merchant_id" "text" NOT NULL,
    "location_id" "text" NOT NULL,
    "provider_order_id" "text",
    "provider_payment_link_id" "text",
    "provider_payment_id" "text",
    "checkout_url" "text",
    "idempotency_key" "text" NOT NULL,
    "completed_at" timestamp with time zone,
    "refunded_at" timestamp with time zone,
    "failure_code" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "application_payments_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "application_payments_provider_check" CHECK (("provider" = 'square'::"text")),
    CONSTRAINT "application_payments_status_check" CHECK (("status" = ANY (ARRAY['created'::"text", 'pending'::"text", 'paid'::"text", 'failed'::"text", 'cancelled'::"text", 'refund_pending'::"text", 'refunded'::"text"])))
);


ALTER TABLE "public"."application_payments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."applications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "application_type" "text" DEFAULT 'OTHER'::"text" NOT NULL,
    "title" "text" NOT NULL,
    "description" "text",
    "definition" "jsonb" DEFAULT '{"fields": []}'::"jsonb" NOT NULL,
    "form_id" "uuid",
    "acceptance_mode" "text" DEFAULT 'instant'::"text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "version" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "payment_method" "text" DEFAULT 'none'::"text" NOT NULL,
    "payment_amount" numeric(12,2),
    "payment_currency" "text" DEFAULT 'JPY'::"text" NOT NULL,
    "payment_url" "text",
    "payment_instructions" "text",
    "payment_confirmation_required" boolean DEFAULT false NOT NULL,
    "origin" "text" DEFAULT 'manual'::"text" NOT NULL,
    "calendar_item_id" "uuid",
    "cancellation_mode" "text" DEFAULT 'not_allowed'::"text" NOT NULL,
    "cancellation_deadline_at" timestamp with time zone,
    "cancellation_cutoff_minutes" integer,
    "check_in_started_at" timestamp with time zone,
    "archived_at" timestamp with time zone,
    "class_event_school_id" "uuid",
    "class_event" "jsonb",
    CONSTRAINT "applications_acceptance_mode_check" CHECK (("acceptance_mode" = ANY (ARRAY['instant'::"text", 'approval'::"text"]))),
    CONSTRAINT "applications_cancellation_cutoff_minutes_check" CHECK ((("cancellation_cutoff_minutes" IS NULL) OR ("cancellation_cutoff_minutes" >= 0))),
    CONSTRAINT "applications_cancellation_mode_check" CHECK (("cancellation_mode" = ANY (ARRAY['not_allowed'::"text", 'anytime'::"text", 'until_deadline'::"text"]))),
    CONSTRAINT "applications_class_event_pair" CHECK ((("class_event_school_id" IS NULL) = ("class_event" IS NULL))),
    CONSTRAINT "applications_definition_object" CHECK (("jsonb_typeof"("definition") = 'object'::"text")),
    CONSTRAINT "applications_description_length" CHECK ((("description" IS NULL) OR ("char_length"("description") <= 5000))),
    CONSTRAINT "applications_fields_array" CHECK (((NOT ("definition" ? 'fields'::"text")) OR ("jsonb_typeof"(("definition" -> 'fields'::"text")) = 'array'::"text"))),
    CONSTRAINT "applications_origin_check" CHECK (("origin" = ANY (ARRAY['manual'::"text", 'calendar'::"text"]))),
    CONSTRAINT "applications_payment_method_check" CHECK (("payment_method" = ANY (ARRAY['none'::"text", 'on_site'::"text", 'bank_transfer'::"text", 'payment_link'::"text", 'parari'::"text"]))),
    CONSTRAINT "applications_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'open'::"text", 'closed'::"text"]))),
    CONSTRAINT "applications_title_length" CHECK (("char_length"("title") <= 120)),
    CONSTRAINT "applications_title_not_blank" CHECK (("char_length"("btrim"("title")) >= 1)),
    CONSTRAINT "applications_type_check" CHECK (("application_type" = ANY (ARRAY['EVENT'::"text", 'RECRUITMENT'::"text", 'SCHOOL'::"text", 'CONTEST'::"text", 'VOLUNTEER'::"text", 'OTHER'::"text"]))),
    CONSTRAINT "applications_version_positive" CHECK (("version" >= 1))
);


ALTER TABLE "public"."applications" OWNER TO "postgres";


COMMENT ON COLUMN "public"."applications"."check_in_started_at" IS 'When organizer starts admission check-in for a manual APPLICATION. Once set, participant application/cancellation closes for that APPLICATION.';



COMMENT ON COLUMN "public"."applications"."archived_at" IS 'When set, this APPLICATION is archived: hidden from active selection, excluded from plan active-count limits, and retained for historical entry access.';



CREATE TABLE IF NOT EXISTS "public"."backup_parari_books_20260623" (
    "id" "uuid",
    "owner" "uuid",
    "title" "text",
    "content" "text",
    "is_public" boolean,
    "created_at" timestamp with time zone,
    "updated_at" timestamp with time zone,
    "is_deleted" boolean,
    "visibility" "text",
    "slug" "text",
    "stable_slug" "text",
    "custom_slug" "text",
    "expires_at" timestamp with time zone,
    "show_in_profile_works" boolean,
    "profile_works_order" integer,
    "application_enabled" boolean,
    "application_capacity" integer,
    "participant_book_id" "uuid",
    "event_starts_at" timestamp with time zone,
    "render_mode" "text",
    "physical_pagination" boolean,
    "entry_mode" "text"
);


ALTER TABLE "public"."backup_parari_books_20260623" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."backup_profile_links_20260623" (
    "id" "uuid",
    "user_id" "uuid",
    "label" "text",
    "url" "text",
    "icon" "text",
    "sort_order" integer,
    "is_enabled" boolean,
    "created_at" timestamp with time zone
);


ALTER TABLE "public"."backup_profile_links_20260623" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."backup_profiles_20260623" (
    "user_id" "uuid",
    "stripe_customer_id" "text",
    "username" "text",
    "display_name" "text",
    "bio" "text",
    "is_monitor" boolean,
    "representative_book_id" "uuid",
    "shelf_theme_mode" "text",
    "shelf_bar_theme" "text",
    "shelf_page_theme" "text",
    "shelf_panel_theme" "text",
    "tab_label_profile" "text",
    "tab_label_links" "text",
    "tab_label_works" "text",
    "avatar_url" "text",
    "cover_image_url" "text",
    "cta_enabled" boolean,
    "cta_label" "text",
    "cta_href" "text",
    "homepage_mode" "text",
    "homepage_book_id" "uuid",
    "homepage_tag_key" "text",
    "firstlook_tag_key" "text",
    "firstlook_layout" "text",
    "homepage_menu_count" integer,
    "homepage_header_logo_url" "text",
    "homepage_header_logo_align" "text",
    "homepage_show_username" boolean,
    "homepage_profile_image_style" "text",
    "homepage_profile_align" "text",
    "homepage_tab1_layout" "text",
    "homepage_tab2_layout" "text",
    "homepage_tab3_layout" "text",
    "homepage_tab1_type" "text",
    "homepage_tab2_type" "text",
    "homepage_tab3_type" "text"
);


ALTER TABLE "public"."backup_profiles_20260623" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."backup_user_bookshelf_20260623" (
    "id" "uuid",
    "user_id" "uuid",
    "book_id" "uuid",
    "type" "text",
    "created_at" timestamp with time zone
);


ALTER TABLE "public"."backup_user_bookshelf_20260623" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."calendar_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "duration_minutes" integer NOT NULL,
    "location" "text",
    "capacity" integer,
    "minimum_capacity" integer,
    "fee_amount" numeric,
    "fee_currency" "text" DEFAULT 'JPY'::"text" NOT NULL,
    "description_work_id" "uuid",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "summary" "text",
    "show_in_profile" boolean DEFAULT false NOT NULL,
    "visibility" "text" DEFAULT 'private'::"text" NOT NULL,
    "kind" "text" DEFAULT 'managed'::"text" NOT NULL,
    CONSTRAINT "calendar_items_capacity_check" CHECK ((("capacity" IS NULL) OR ("capacity" > 0))),
    CONSTRAINT "calendar_items_duration_minutes_check" CHECK (("duration_minutes" > 0)),
    CONSTRAINT "calendar_items_fee_amount_check" CHECK ((("fee_amount" IS NULL) OR ("fee_amount" >= (0)::numeric))),
    CONSTRAINT "calendar_items_kind_check" CHECK (("kind" = ANY (ARRAY['managed'::"text", 'personal'::"text"]))),
    CONSTRAINT "calendar_items_minimum_capacity_check" CHECK ((("minimum_capacity" IS NULL) OR ("minimum_capacity" > 0))),
    CONSTRAINT "calendar_items_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'archived'::"text"]))),
    CONSTRAINT "calendar_items_visibility_check" CHECK (("visibility" = ANY (ARRAY['private'::"text", 'public'::"text"])))
);


ALTER TABLE "public"."calendar_items" OWNER TO "postgres";


COMMENT ON COLUMN "public"."calendar_items"."summary" IS 'クラス・イベントのBrandPanelに表示する短い紹介文';



COMMENT ON COLUMN "public"."calendar_items"."show_in_profile" IS '主催者の公開プロフィールにこのクラス・イベントを表示するか';



COMMENT ON COLUMN "public"."calendar_items"."visibility" IS 'Public visibility of the CALENDAR item. private or public.';



COMMENT ON COLUMN "public"."calendar_items"."kind" IS 'managed = published/managed class or event resource; personal = private personal calendar entry used only in MY CALENDAR.';



CREATE TABLE IF NOT EXISTS "public"."calendar_occurrence_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "calendar_occurrence_id" "uuid" NOT NULL,
    "event_type" "text" NOT NULL,
    "before_data" "jsonb",
    "after_data" "jsonb",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "calendar_occurrence_events_event_type_check" CHECK (("event_type" = ANY (ARRAY['updated'::"text", 'cancelled'::"text", 'resumed'::"text"])))
);


ALTER TABLE "public"."calendar_occurrence_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."calendar_occurrences" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "calendar_item_id" "uuid" NOT NULL,
    "calendar_schedule_id" "uuid",
    "starts_at" timestamp with time zone NOT NULL,
    "ends_at" timestamp with time zone NOT NULL,
    "timezone" "text" NOT NULL,
    "title" "text" NOT NULL,
    "location" "text",
    "capacity" integer,
    "minimum_capacity" integer,
    "fee_amount" numeric,
    "fee_currency" "text" DEFAULT 'JPY'::"text" NOT NULL,
    "status" "text" DEFAULT 'scheduled'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source_starts_at" timestamp with time zone NOT NULL,
    "check_in_started_at" timestamp with time zone,
    CONSTRAINT "calendar_occurrences_capacity_check" CHECK ((("capacity" IS NULL) OR ("capacity" > 0))),
    CONSTRAINT "calendar_occurrences_check" CHECK (("ends_at" > "starts_at")),
    CONSTRAINT "calendar_occurrences_fee_amount_check" CHECK ((("fee_amount" IS NULL) OR ("fee_amount" >= (0)::numeric))),
    CONSTRAINT "calendar_occurrences_minimum_capacity_check" CHECK ((("minimum_capacity" IS NULL) OR ("minimum_capacity" > 0))),
    CONSTRAINT "calendar_occurrences_status_check" CHECK (("status" = ANY (ARRAY['scheduled'::"text", 'cancelled'::"text", 'completed'::"text"])))
);


ALTER TABLE "public"."calendar_occurrences" OWNER TO "postgres";


COMMENT ON COLUMN "public"."calendar_occurrences"."check_in_started_at" IS 'When organizer starts admission check-in for this occurrence. Once set, participant application/cancellation closes for this occurrence.';



CREATE TABLE IF NOT EXISTS "public"."calendar_recurring_bookings" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "application_id" "uuid" NOT NULL,
    "calendar_schedule_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "start_occurrence_id" "uuid",
    "start_source_starts_at" timestamp with time zone NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "stopped_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "end_on" "date",
    "remind_on" "date",
    CONSTRAINT "calendar_recurring_bookings_remind_on_check" CHECK ((("remind_on" IS NULL) OR (("end_on" IS NOT NULL) AND ("remind_on" <= "end_on")))),
    CONSTRAINT "calendar_recurring_bookings_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'stopped'::"text"]))),
    CONSTRAINT "calendar_recurring_bookings_stopped_check" CHECK (((("status" = 'active'::"text") AND ("stopped_at" IS NULL)) OR (("status" = 'stopped'::"text") AND ("stopped_at" IS NOT NULL))))
);


ALTER TABLE "public"."calendar_recurring_bookings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."calendar_schedules" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "calendar_item_id" "uuid" NOT NULL,
    "timezone" "text" DEFAULT 'Asia/Tokyo'::"text" NOT NULL,
    "start_date" "date" NOT NULL,
    "start_time" time without time zone NOT NULL,
    "end_date" "date",
    "recurrence_rule" "jsonb" DEFAULT '{"freq": "once"}'::"jsonb" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "name" "text",
    "occurrence_horizon_days" integer DEFAULT 30 NOT NULL,
    "application_open_days_before" integer DEFAULT 30 NOT NULL,
    "application_close_minutes_before" integer DEFAULT 180 NOT NULL,
    "location" "text",
    "duration_minutes" integer,
    "visibility" "text" DEFAULT 'private'::"text" NOT NULL,
    "show_in_profile" boolean DEFAULT false NOT NULL,
    CONSTRAINT "calendar_schedules_application_close_minutes_before_check" CHECK ((("application_close_minutes_before" >= 0) AND ("application_close_minutes_before" <= 525600))),
    CONSTRAINT "calendar_schedules_application_open_days_before_check" CHECK ((("application_open_days_before" >= 0) AND ("application_open_days_before" <= 730))),
    CONSTRAINT "calendar_schedules_application_window_order_check" CHECK (("application_close_minutes_before" <= ("application_open_days_before" * 1440))),
    CONSTRAINT "calendar_schedules_duration_minutes_check" CHECK ((("duration_minutes" IS NULL) OR ("duration_minutes" > 0))),
    CONSTRAINT "calendar_schedules_horizon_covers_application_open_check" CHECK (("occurrence_horizon_days" >= "application_open_days_before")),
    CONSTRAINT "calendar_schedules_name_length_check" CHECK ((("name" IS NULL) OR (("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 120)))),
    CONSTRAINT "calendar_schedules_occurrence_horizon_days_check" CHECK ((("occurrence_horizon_days" >= 1) AND ("occurrence_horizon_days" <= 730))),
    CONSTRAINT "calendar_schedules_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'paused'::"text", 'ended'::"text"]))),
    CONSTRAINT "calendar_schedules_visibility_check" CHECK (("visibility" = ANY (ARRAY['private'::"text", 'public'::"text"])))
);


ALTER TABLE "public"."calendar_schedules" OWNER TO "postgres";


COMMENT ON COLUMN "public"."calendar_schedules"."name" IS 'User-facing name for this schedule pattern within a calendar item.';



COMMENT ON COLUMN "public"."calendar_schedules"."occurrence_horizon_days" IS 'Rolling number of days ahead for which occurrences should be materialized.';



COMMENT ON COLUMN "public"."calendar_schedules"."application_open_days_before" IS 'Days before an occurrence when APPLICATION may start accepting entries.';



COMMENT ON COLUMN "public"."calendar_schedules"."application_close_minutes_before" IS 'Minutes before an occurrence when APPLICATION should stop accepting entries.';



COMMENT ON COLUMN "public"."calendar_schedules"."location" IS 'Optional location override for this schedule pattern. NULL inherits calendar_items.location.';



COMMENT ON COLUMN "public"."calendar_schedules"."duration_minutes" IS 'Optional duration override for this schedule pattern. NULL inherits calendar_items.duration_minutes.';



COMMENT ON COLUMN "public"."calendar_schedules"."visibility" IS 'Public visibility of this class or event.';



COMMENT ON COLUMN "public"."calendar_schedules"."show_in_profile" IS 'Whether this public class or event appears on the owner profile.';



CREATE TABLE IF NOT EXISTS "public"."class_b_contracts" (
    "school_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "attempt_id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "requested_blocks" integer NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "stripe_checkout_session_id" "text",
    "stripe_subscription_id" "text",
    "stripe_customer_id" "text",
    "paid_blocks" integer DEFAULT 0 NOT NULL,
    "paid_until" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "class_b_contracts_paid_blocks_check" CHECK ((("paid_blocks" >= 0) AND ("paid_blocks" <= 1000000))),
    CONSTRAINT "class_b_contracts_requested_blocks_check" CHECK ((("requested_blocks" >= 1) AND ("requested_blocks" <= 1000000))),
    CONSTRAINT "class_b_contracts_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'active'::"text", 'past_due'::"text", 'canceled'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."class_b_contracts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."class_business_fronts" (
    "school_id" "uuid" NOT NULL,
    "draft" "jsonb" NOT NULL,
    "published" "jsonb",
    "revision" integer NOT NULL,
    CONSTRAINT "class_business_fronts_draft_check" CHECK (("jsonb_typeof"("draft") = 'object'::"text")),
    CONSTRAINT "class_business_fronts_published_check" CHECK (("jsonb_typeof"("published") = 'object'::"text")),
    CONSTRAINT "class_business_fronts_revision_check" CHECK (("revision" > 0))
);


ALTER TABLE "public"."class_business_fronts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."class_event_pages" (
    "event_id" "uuid" NOT NULL,
    "work_id" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."class_event_pages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."class_feature_plans" (
    "school_id" "uuid" NOT NULL,
    "plan" "text" DEFAULT 'a'::"text" NOT NULL,
    "active_until" timestamp with time zone,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "class_blocks" integer DEFAULT 1 NOT NULL,
    CONSTRAINT "class_feature_plans_class_blocks_check" CHECK ((("class_blocks" >= 1) AND ("class_blocks" <= 1000000))),
    CONSTRAINT "class_feature_plans_plan_check" CHECK (("plan" = ANY (ARRAY['a'::"text", 'b'::"text"])))
);


ALTER TABLE "public"."class_feature_plans" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."class_onboarding_drafts" (
    "school_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "wizard" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "sales_answers" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "landing_page_id" "uuid",
    "revision" integer DEFAULT 1 NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "class_onboarding_drafts_revision_check" CHECK (("revision" >= 1)),
    CONSTRAINT "class_onboarding_drafts_sales_answers_check" CHECK (("jsonb_typeof"("sales_answers") = 'array'::"text")),
    CONSTRAINT "class_onboarding_drafts_wizard_check" CHECK (("jsonb_typeof"("wizard") = 'object'::"text"))
);


ALTER TABLE "public"."class_onboarding_drafts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."class_schools" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "tier" "text" DEFAULT 'a'::"text" NOT NULL,
    "business_type" "text" DEFAULT 'school'::"text" NOT NULL,
    "archived_at" timestamp with time zone,
    CONSTRAINT "class_schools_business_type_check" CHECK (("business_type" = ANY (ARRAY['school'::"text", 'studio'::"text", 'other'::"text"]))),
    CONSTRAINT "class_schools_name_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 120))),
    CONSTRAINT "class_schools_tier_check" CHECK (("tier" = 'a'::"text"))
);


ALTER TABLE "public"."class_schools" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."class_workshop_attendance" (
    "entry_id" "uuid" NOT NULL,
    "session_at" timestamp with time zone NOT NULL,
    "status" "text" NOT NULL,
    CONSTRAINT "class_workshop_attendance_status_check" CHECK (("status" = ANY (ARRAY['present'::"text", 'absent'::"text"])))
);


ALTER TABLE "public"."class_workshop_attendance" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_entitlements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "product_id" "uuid" NOT NULL,
    "work_id" "uuid",
    "source_purchase_id" "uuid",
    "source_subscription_id" "text",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "starts_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone,
    "remaining_uses" integer,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "commerce_entitlements_remaining_uses_check" CHECK ((("remaining_uses" IS NULL) OR ("remaining_uses" >= 0))),
    CONSTRAINT "commerce_entitlements_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'revoked'::"text", 'expired'::"text"])))
);


ALTER TABLE "public"."commerce_entitlements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_platform_fee_ledger" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "subscription_id" "uuid",
    "provider_charge_id" "text" NOT NULL,
    "gross_amount" numeric NOT NULL,
    "fee_amount" numeric NOT NULL,
    "currency" "text" NOT NULL,
    "paid_at" timestamp with time zone NOT NULL,
    "billing_month" "date" NOT NULL,
    "status" "text" DEFAULT 'open'::"text" NOT NULL,
    "stripe_invoice_id" "text",
    "stripe_invoice_item_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "commerce_platform_fee_ledger_fee_amount_check" CHECK (("fee_amount" >= (0)::numeric)),
    CONSTRAINT "commerce_platform_fee_ledger_gross_amount_check" CHECK (("gross_amount" > (0)::numeric)),
    CONSTRAINT "commerce_platform_fee_ledger_status_check" CHECK (("status" = ANY (ARRAY['open'::"text", 'invoiced'::"text", 'paid'::"text", 'waived'::"text"])))
);


ALTER TABLE "public"."commerce_platform_fee_ledger" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_products" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "product_type" "text" NOT NULL,
    "work_id" "uuid",
    "name" "text" NOT NULL,
    "description" "text",
    "amount" numeric NOT NULL,
    "currency" "text" DEFAULT 'JPY'::"text" NOT NULL,
    "billing_interval" "text" DEFAULT 'one_time'::"text" NOT NULL,
    "active" boolean DEFAULT true NOT NULL,
    "square_plan_id" "text",
    "square_plan_variation_id" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "listing_visibility" "text",
    "preview_page_count" integer DEFAULT 1 NOT NULL,
    CONSTRAINT "commerce_products_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "commerce_products_billing_interval_check" CHECK (("billing_interval" = ANY (ARRAY['one_time'::"text", 'monthly'::"text"]))),
    CONSTRAINT "commerce_products_check" CHECK (((("product_type" = 'work'::"text") AND ("work_id" IS NOT NULL) AND ("billing_interval" = 'one_time'::"text")) OR ("product_type" <> 'work'::"text"))),
    CONSTRAINT "commerce_products_check1" CHECK (((("billing_interval" = 'monthly'::"text") AND ("product_type" = ANY (ARRAY['recurring'::"text", 'service'::"text"]))) OR ("billing_interval" = 'one_time'::"text"))),
    CONSTRAINT "commerce_products_listing_visibility_check" CHECK (("listing_visibility" = ANY (ARRAY['public'::"text", 'unlisted'::"text"]))),
    CONSTRAINT "commerce_products_preview_page_count_check" CHECK ((("preview_page_count" >= 1) AND ("preview_page_count" <= 200))),
    CONSTRAINT "commerce_products_product_type_check" CHECK (("product_type" = ANY (ARRAY['work'::"text", 'service'::"text", 'recurring'::"text"])))
);


ALTER TABLE "public"."commerce_products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_purchases" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "buyer_user_id" "uuid" NOT NULL,
    "buyer_email" "text",
    "provider" "text" DEFAULT 'square'::"text" NOT NULL,
    "status" "text" DEFAULT 'created'::"text" NOT NULL,
    "amount" numeric NOT NULL,
    "currency" "text" NOT NULL,
    "merchant_id" "text" NOT NULL,
    "location_id" "text" NOT NULL,
    "provider_order_id" "text",
    "provider_payment_link_id" "text",
    "provider_payment_id" "text",
    "checkout_url" "text",
    "idempotency_key" "text" NOT NULL,
    "app_fee_amount" numeric DEFAULT 0 NOT NULL,
    "completed_at" timestamp with time zone,
    "refunded_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "refunded_amount" numeric DEFAULT 0 NOT NULL,
    CONSTRAINT "commerce_purchases_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "commerce_purchases_app_fee_amount_check" CHECK (("app_fee_amount" >= (0)::numeric)),
    CONSTRAINT "commerce_purchases_provider_check" CHECK (("provider" = 'square'::"text")),
    CONSTRAINT "commerce_purchases_refunded_amount_check" CHECK (("refunded_amount" >= (0)::numeric)),
    CONSTRAINT "commerce_purchases_status_check" CHECK (("status" = ANY (ARRAY['created'::"text", 'pending'::"text", 'paid'::"text", 'failed'::"text", 'cancelled'::"text", 'refunded'::"text"])))
);


ALTER TABLE "public"."commerce_purchases" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_refunds" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "purchase_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "buyer_user_id" "uuid" NOT NULL,
    "provider_refund_id" "text" NOT NULL,
    "amount" numeric NOT NULL,
    "currency" "text" NOT NULL,
    "status" "text" DEFAULT 'completed'::"text" NOT NULL,
    "completed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "commerce_refunds_amount_check" CHECK (("amount" > (0)::numeric)),
    CONSTRAINT "commerce_refunds_status_check" CHECK (("status" = ANY (ARRAY['completed'::"text", 'failed'::"text"])))
);


ALTER TABLE "public"."commerce_refunds" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_subscription_checkouts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "buyer_user_id" "uuid" NOT NULL,
    "buyer_email" "text",
    "provider_order_id" "text" NOT NULL,
    "provider_payment_link_id" "text" NOT NULL,
    "checkout_url" "text",
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "billing_amount" numeric NOT NULL,
    "billing_currency" "text" NOT NULL,
    "square_plan_variation_id" "text" NOT NULL,
    CONSTRAINT "commerce_subscription_checkouts_billing_amount_check" CHECK (("billing_amount" > (0)::numeric)),
    CONSTRAINT "commerce_subscription_checkouts_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'active'::"text", 'expired'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."commerce_subscription_checkouts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_subscriptions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "product_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "buyer_user_id" "uuid" NOT NULL,
    "provider" "text" DEFAULT 'square'::"text" NOT NULL,
    "provider_customer_id" "text",
    "provider_subscription_id" "text" NOT NULL,
    "status" "text" DEFAULT 'PENDING'::"text" NOT NULL,
    "app_fee_bps" integer DEFAULT 500 NOT NULL,
    "started_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "canceled_at" timestamp with time zone,
    "last_payment_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "buyer_email" "text",
    "billing_amount" numeric NOT NULL,
    "billing_currency" "text" NOT NULL,
    "access_until" timestamp with time zone,
    "access_invoice_id" "text",
    "revoked_invoice_ids" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    CONSTRAINT "commerce_subscriptions_app_fee_bps_check" CHECK ((("app_fee_bps" >= 0) AND ("app_fee_bps" <= 10000))),
    CONSTRAINT "commerce_subscriptions_billing_amount_check" CHECK (("billing_amount" > (0)::numeric)),
    CONSTRAINT "commerce_subscriptions_provider_check" CHECK (("provider" = 'square'::"text"))
);


ALTER TABLE "public"."commerce_subscriptions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."commerce_work_access" (
    "work_id" "uuid" NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "one_time_product_id" "uuid",
    "subscription_product_id" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."commerce_work_access" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_alumni" (
    "user_id" "uuid" NOT NULL,
    "participation_year" smallint,
    "participation_location" "text",
    "cpp_memory" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_alumni_cpp_memory_check" CHECK ((("char_length"("btrim"("cpp_memory")) >= 1) AND ("char_length"("btrim"("cpp_memory")) <= 2000))),
    CONSTRAINT "cpp_alumni_participation_location_check" CHECK ((("char_length"("btrim"("participation_location")) >= 1) AND ("char_length"("btrim"("participation_location")) <= 120))),
    CONSTRAINT "cpp_alumni_participation_year_check" CHECK ((("participation_year" >= 2005) AND ("participation_year" <= 2100)))
);


ALTER TABLE "public"."cpp_alumni" OWNER TO "postgres";


COMMENT ON TABLE "public"."cpp_alumni" IS 'CPP alumni registration. Shared identity/profile fields remain in existing PARARI/CPP social profile tables.';



COMMENT ON COLUMN "public"."cpp_alumni"."participation_year" IS 'Legacy mirror of the first CPP participation. Full history is in cpp_alumni_participations.';



COMMENT ON COLUMN "public"."cpp_alumni"."participation_location" IS 'Legacy mirror of the first CPP participation. Full history is in cpp_alumni_participations.';



COMMENT ON COLUMN "public"."cpp_alumni"."cpp_memory" IS 'Memory or impression from CPP participation, up to 2000 characters.';



CREATE TABLE IF NOT EXISTS "public"."cpp_alumni_announcements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "is_important" boolean DEFAULT false NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "published_at" timestamp with time zone,
    CONSTRAINT "cpp_alumni_announcements_body_check" CHECK ((("char_length"("btrim"("body")) >= 1) AND ("char_length"("btrim"("body")) <= 10000))),
    CONSTRAINT "cpp_alumni_announcements_publication" CHECK ((("status" <> 'published'::"text") OR ("published_at" IS NOT NULL))),
    CONSTRAINT "cpp_alumni_announcements_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'published'::"text"]))),
    CONSTRAINT "cpp_alumni_announcements_title_check" CHECK ((("char_length"("btrim"("title")) >= 1) AND ("char_length"("btrim"("title")) <= 120)))
);


ALTER TABLE "public"."cpp_alumni_announcements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_alumni_updates" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "body" "text" NOT NULL,
    "work_url" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "hidden_at" timestamp with time zone,
    "hidden_by" "uuid",
    CONSTRAINT "cpp_alumni_updates_body_check" CHECK ((("char_length"("btrim"("body")) >= 1) AND ("char_length"("btrim"("body")) <= 200))),
    CONSTRAINT "cpp_alumni_updates_work_url_check" CHECK ((("work_url" IS NULL) OR (("char_length"("work_url") <= 2048) AND ("work_url" ~ '^https://(www\.)?parari\.app/[^[:space:]\\]+$'::"text"))))
);


ALTER TABLE "public"."cpp_alumni_updates" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_companies" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_by_user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "slug" "text" DEFAULT ('company-'::"text" || "substr"("replace"(("gen_random_uuid"())::"text", '-'::"text", ''::"text"), 1, 12)) NOT NULL,
    "logo_path" "text",
    "industry" "text",
    "headquarters" "text",
    "website_url" "text",
    "short_description" "text",
    "profile_body" "text",
    "researcher_message" "text",
    "visibility" "text" DEFAULT 'draft'::"text" NOT NULL,
    "published_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "tagline" "text",
    "presentation_type" "text",
    "recruitment_display_mode" "text" DEFAULT 'hybrid'::"text" NOT NULL,
    CONSTRAINT "cpp_companies_name_check" CHECK (("char_length"("btrim"("name")) >= 1)),
    CONSTRAINT "cpp_companies_presentation_type_check" CHECK ((("presentation_type" IS NULL) OR ("presentation_type" = ANY (ARRAY['position_first'::"text", 'researcher_first'::"text", 'research_first'::"text", 'culture_first'::"text", 'challenge_first'::"text"])))),
    CONSTRAINT "cpp_companies_recruitment_display_mode_check" CHECK (("recruitment_display_mode" = ANY (ARRAY['integrated'::"text", 'separate'::"text", 'hybrid'::"text"]))),
    CONSTRAINT "cpp_companies_visibility_check" CHECK (("visibility" = ANY (ARRAY['draft'::"text", 'published'::"text"])))
);


ALTER TABLE "public"."cpp_companies" OWNER TO "postgres";


COMMENT ON COLUMN "public"."cpp_companies"."recruitment_display_mode" IS 'How active recruitments are rendered: integrated on company page, separate detail pages, or hybrid summary + detail.';



CREATE TABLE IF NOT EXISTS "public"."cpp_company_consultant_invites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "created_by_user_id" "uuid" NOT NULL,
    "access_days" integer DEFAULT 14 NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '7 days'::interval) NOT NULL,
    "accepted_by_user_id" "uuid",
    "accepted_at" timestamp with time zone,
    "revoked_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_company_consultant_invites_access_days_check" CHECK ((("access_days" >= 1) AND ("access_days" <= 90)))
);


ALTER TABLE "public"."cpp_company_consultant_invites" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_content_blocks" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "created_by_user_id" "uuid" NOT NULL,
    "kind" "text" DEFAULT 'custom'::"text" NOT NULL,
    "title" "text" DEFAULT '新しいセクション'::"text" NOT NULL,
    "body" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_company_content_blocks_kind_check" CHECK (("kind" = ANY (ARRAY['company'::"text", 'research'::"text", 'culture'::"text", 'challenge'::"text", 'message'::"text", 'custom'::"text"])))
);


ALTER TABLE "public"."cpp_company_content_blocks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_materials" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "created_by_user_id" "uuid" NOT NULL,
    "title" "text" DEFAULT '新しい資料'::"text" NOT NULL,
    "material_type" "text" DEFAULT 'pdf'::"text" NOT NULL,
    "file_path" "text",
    "file_name" "text",
    "external_url" "text",
    "description" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_company_materials_material_type_check" CHECK (("material_type" = ANY (ARRAY['pdf'::"text", 'link'::"text", 'youtube'::"text"])))
);


ALTER TABLE "public"."cpp_company_materials" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_members" (
    "company_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'owner'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "access_expires_at" timestamp with time zone,
    CONSTRAINT "cpp_company_members_role_check" CHECK (("role" = ANY (ARRAY['owner'::"text", 'editor'::"text", 'consultant'::"text"])))
);


ALTER TABLE "public"."cpp_company_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_page_sections" (
    "company_id" "uuid" NOT NULL,
    "section_key" "text" NOT NULL,
    "is_visible" boolean DEFAULT true NOT NULL,
    "display_style" "text" DEFAULT 'standard'::"text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_company_page_sections_display_style_check" CHECK (("display_style" = ANY (ARRAY['standard'::"text", 'cards'::"text", 'featured'::"text", 'compact'::"text"]))),
    CONSTRAINT "cpp_company_page_sections_section_key_check" CHECK (("section_key" = ANY (ARRAY['company'::"text", 'research'::"text", 'positions'::"text", 'recruitments'::"text", 'materials'::"text"])))
);


ALTER TABLE "public"."cpp_company_page_sections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_position_research_fields" (
    "position_id" "uuid" NOT NULL,
    "research_field_id" "uuid" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_company_position_research_fields" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_positions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "created_by_user_id" "uuid" NOT NULL,
    "title" "text" DEFAULT '新しいポジション'::"text" NOT NULL,
    "summary" "text",
    "role_body" "text",
    "research_body" "text",
    "ideal_candidate_body" "text",
    "degree_requirement" "text",
    "employment_type" "text",
    "default_location" "text",
    "research_keywords" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_company_positions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_recruitment_fields" (
    "recruitment_id" "uuid" NOT NULL,
    "research_field_id" "uuid" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_company_recruitment_fields" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_recruitment_keywords" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "recruitment_id" "uuid" NOT NULL,
    "keyword" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_company_recruitment_keywords_keyword_check" CHECK ((("char_length"("btrim"("keyword")) >= 1) AND ("char_length"("btrim"("keyword")) <= 120)))
);


ALTER TABLE "public"."cpp_company_recruitment_keywords" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_recruitments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "company_id" "uuid" NOT NULL,
    "created_by_user_id" "uuid" NOT NULL,
    "title" "text" NOT NULL,
    "employment_type" "text",
    "location" "text",
    "degree_requirement" "text",
    "salary_text" "text",
    "positions_count" integer,
    "deadline" "date",
    "summary" "text",
    "job_body" "text",
    "qualifications_body" "text",
    "conditions_body" "text",
    "application_url" "text",
    "application_id" "uuid",
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "published_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "position_id" "uuid",
    "cycle_label" "text",
    "opens_on" "date",
    CONSTRAINT "cpp_company_recruitments_positions_count_check" CHECK ((("positions_count" IS NULL) OR ("positions_count" >= 1))),
    CONSTRAINT "cpp_company_recruitments_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'published'::"text", 'closed'::"text"]))),
    CONSTRAINT "cpp_company_recruitments_title_check" CHECK (("char_length"("btrim"("title")) >= 1))
);


ALTER TABLE "public"."cpp_company_recruitments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_company_registration_invites" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "code_hash" "text" NOT NULL,
    "code_last4" "text" NOT NULL,
    "company_name_hint" "text",
    "note" "text",
    "created_by_user_id" "uuid" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "used_at" timestamp with time zone,
    "used_by_user_id" "uuid",
    "company_id" "uuid",
    "revoked_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_company_registration_invites" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_consultant_active_company" (
    "user_id" "uuid" NOT NULL,
    "company_id" "uuid" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_consultant_active_company" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_live_call_notes" (
    "call_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "starred" boolean DEFAULT false NOT NULL,
    "memo" "text" DEFAULT ''::"text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_live_call_notes_memo_check" CHECK (("char_length"("memo") <= 2000))
);


ALTER TABLE "public"."cpp_live_call_notes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_live_event_attendees" (
    "event_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_seen_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_live_event_attendees" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_live_event_calls" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "event_id" "uuid" NOT NULL,
    "requester_id" "uuid" NOT NULL,
    "invited_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "started_at" timestamp with time zone,
    "ends_at" timestamp with time zone,
    CONSTRAINT "cpp_live_event_calls_check" CHECK (("requester_id" <> "invited_id")),
    CONSTRAINT "cpp_live_event_calls_check1" CHECK ((("status" <> 'active'::"text") OR (("started_at" IS NOT NULL) AND ("ends_at" IS NOT NULL)))),
    CONSTRAINT "cpp_live_event_calls_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'active'::"text", 'declined'::"text", 'ended'::"text"])))
);


ALTER TABLE "public"."cpp_live_event_calls" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_live_event_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "call_id" "uuid" NOT NULL,
    "sender_id" "uuid" NOT NULL,
    "body" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_live_event_messages_body_check" CHECK ((("char_length"("body") >= 1) AND ("char_length"("body") <= 2000)))
);


ALTER TABLE "public"."cpp_live_event_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_live_events" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "starts_at" timestamp with time zone NOT NULL,
    "ends_at" timestamp with time zone NOT NULL,
    "source_timezone" "text" DEFAULT 'Asia/Tokyo'::"text" NOT NULL,
    "audience" "text"[] NOT NULL,
    "status" "text" DEFAULT 'scheduled'::"text" NOT NULL,
    "created_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_development" boolean DEFAULT false NOT NULL,
    CONSTRAINT "cpp_live_event_time_check" CHECK ((("ends_at" > "starts_at") AND ("ends_at" <= ("starts_at" + '12:00:00'::interval)))),
    CONSTRAINT "cpp_live_events_audience_check" CHECK (((("cardinality"("audience") >= 1) AND ("cardinality"("audience") <= 3)) AND ("audience" <@ ARRAY['alumni'::"text", 'researcher'::"text", 'company'::"text"]))),
    CONSTRAINT "cpp_live_events_status_check" CHECK (("status" = ANY (ARRAY['scheduled'::"text", 'cancelled'::"text"]))),
    CONSTRAINT "cpp_live_events_title_check" CHECK ((("length"(TRIM(BOTH FROM "title")) >= 1) AND ("length"(TRIM(BOTH FROM "title")) <= 120)))
);


ALTER TABLE "public"."cpp_live_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_matching_test_assignments" (
    "user_id" "uuid" NOT NULL,
    "membership_id" "uuid" NOT NULL,
    "side" "text" NOT NULL,
    "assigned_by" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_matching_test_assignments_side_check" CHECK (("side" = ANY (ARRAY['CPP-R'::"text", 'CPP-C'::"text"])))
);


ALTER TABLE "public"."cpp_matching_test_assignments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_private_contacts" (
    "user_id" "uuid" NOT NULL,
    "email" "text",
    "phone" "text",
    "address" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_private_contacts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_profile_history" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "kind" "text" NOT NULL,
    "start_year" smallint,
    "start_month" smallint,
    "end_year" smallint,
    "end_month" smallint,
    "is_current" boolean DEFAULT false NOT NULL,
    "organization" "text",
    "division" "text",
    "title" "text",
    "notes" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "event_date" "date",
    "event_text" "text",
    CONSTRAINT "cpp_profile_history_end_month_check" CHECK ((("end_month" IS NULL) OR (("end_month" >= 1) AND ("end_month" <= 12)))),
    CONSTRAINT "cpp_profile_history_kind_check" CHECK (("kind" = ANY (ARRAY['education'::"text", 'career'::"text"]))),
    CONSTRAINT "cpp_profile_history_start_month_check" CHECK ((("start_month" IS NULL) OR (("start_month" >= 1) AND ("start_month" <= 12)))),
    CONSTRAINT "cpp_profile_history_years_check" CHECK (((("start_year" IS NULL) OR (("start_year" >= 1900) AND ("start_year" <= 2200))) AND (("end_year" IS NULL) OR (("end_year" >= 1900) AND ("end_year" <= 2200)))))
);


ALTER TABLE "public"."cpp_profile_history" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_profile_keywords" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "keyword" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_profile_keywords" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_profile_research_fields" (
    "user_id" "uuid" NOT NULL,
    "research_field_id" "uuid" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_profile_research_fields" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_profiles" (
    "user_id" "uuid" NOT NULL,
    "public_name" "text",
    "photo_path" "text",
    "degree_level" "text",
    "degree_text" "text",
    "affiliation" "text",
    "position_title" "text",
    "self_appeal" "text",
    "section_states" "jsonb" DEFAULT '{"history": "in_progress", "self_appeal": "in_progress", "publications": "in_progress", "research_summaries": "in_progress"}'::"jsonb" NOT NULL,
    "visibility" "text" DEFAULT 'draft'::"text" NOT NULL,
    "published_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "degree_status" "text",
    "degree_institution" "text",
    "degree_date" "date",
    "research_evidence" "text",
    "research_evidence_deferred" boolean DEFAULT true NOT NULL,
    "research_evidence_updated_at" timestamp with time zone,
    CONSTRAINT "cpp_profiles_degree_level_check" CHECK ((("degree_level" IS NULL) OR ("degree_level" = ANY (ARRAY['doctorate'::"text", 'masters'::"text", 'bachelors'::"text", 'doctoral_student'::"text", 'masters_student'::"text", 'other'::"text", 'none'::"text"])))),
    CONSTRAINT "cpp_profiles_degree_status_check" CHECK ((("degree_status" IS NULL) OR ("degree_status" = ANY (ARRAY['obtained'::"text", 'expected'::"text"])))),
    CONSTRAINT "cpp_profiles_section_states_object" CHECK (("jsonb_typeof"("section_states") = 'object'::"text")),
    CONSTRAINT "cpp_profiles_visibility_check" CHECK (("visibility" = ANY (ARRAY['draft'::"text", 'published'::"text"]))),
    CONSTRAINT "cpp_research_evidence_choice" CHECK (("research_evidence_deferred" OR (NULLIF("btrim"("research_evidence"), ''::"text") IS NOT NULL)))
);


ALTER TABLE "public"."cpp_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_publications" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "title" "text",
    "authors" "text",
    "venue" "text",
    "publication_year" smallint,
    "volume" "text",
    "issue" "text",
    "pages" "text",
    "doi" "text",
    "external_url" "text",
    "notes" "text",
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_publications_publication_year_check" CHECK ((("publication_year" IS NULL) OR (("publication_year" >= 1900) AND ("publication_year" <= 2200))))
);


ALTER TABLE "public"."cpp_publications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_research_fields" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "source" "text" DEFAULT 'JREC-IN'::"text" NOT NULL,
    "source_key" "text",
    "major_name_ja" "text" NOT NULL,
    "minor_name_ja" "text" NOT NULL,
    "major_name_en" "text",
    "minor_name_en" "text",
    "major_sort" integer DEFAULT 0 NOT NULL,
    "minor_sort" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."cpp_research_fields" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_research_summaries" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "slot" smallint NOT NULL,
    "title" "text",
    "body" "text",
    "pdf_path" "text",
    "pdf_name" "text",
    "is_in_progress" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_research_summaries_slot_check" CHECK ((("slot" >= 1) AND ("slot" <= 3)))
);


ALTER TABLE "public"."cpp_research_summaries" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_researcher_announcements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "is_important" boolean DEFAULT false NOT NULL,
    "created_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "published_at" timestamp with time zone,
    CONSTRAINT "cpp_researcher_announcements_body_check" CHECK ((("char_length"("btrim"("body")) >= 1) AND ("char_length"("btrim"("body")) <= 10000))),
    CONSTRAINT "cpp_researcher_announcements_publication" CHECK ((("status" <> 'published'::"text") OR ("published_at" IS NOT NULL))),
    CONSTRAINT "cpp_researcher_announcements_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'published'::"text"]))),
    CONSTRAINT "cpp_researcher_announcements_title_check" CHECK ((("char_length"("btrim"("title")) >= 1) AND ("char_length"("btrim"("title")) <= 120)))
);


ALTER TABLE "public"."cpp_researcher_announcements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."cpp_staff_users" (
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'staff'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "cpp_staff_users_role_check" CHECK (("role" = ANY (ARRAY['admin'::"text", 'staff'::"text"])))
);


ALTER TABLE "public"."cpp_staff_users" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."form_submissions" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "form_id" "uuid" NOT NULL,
    "form_version" integer NOT NULL,
    "user_id" "uuid",
    "answers" "jsonb" DEFAULT '{}'::"jsonb" NOT NULL,
    "form_snapshot" "jsonb" NOT NULL,
    "submitted_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "form_submissions_answers_is_object" CHECK (("jsonb_typeof"("answers") = 'object'::"text")),
    CONSTRAINT "form_submissions_snapshot_is_object" CHECK (("jsonb_typeof"("form_snapshot") = 'object'::"text")),
    CONSTRAINT "form_submissions_version_positive" CHECK (("form_version" >= 1))
);


ALTER TABLE "public"."form_submissions" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."forms" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "definition" "jsonb" DEFAULT '{"fields": []}'::"jsonb" NOT NULL,
    "version" integer DEFAULT 1 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "forms_definition_is_object" CHECK (("jsonb_typeof"("definition") = 'object'::"text")),
    CONSTRAINT "forms_description_length" CHECK ((("description" IS NULL) OR ("char_length"("description") <= 2000))),
    CONSTRAINT "forms_name_length" CHECK (("char_length"("name") <= 120)),
    CONSTRAINT "forms_name_not_blank" CHECK (("char_length"("btrim"("name")) >= 1)),
    CONSTRAINT "forms_version_positive" CHECK (("version" >= 1))
);


ALTER TABLE "public"."forms" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_member_preferences" (
    "membership_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "availability" "text" DEFAULT 'available'::"text" NOT NULL,
    "open_talk" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "live_entered_at" timestamp with time zone,
    "live_until" timestamp with time zone,
    "last_seen_at" timestamp with time zone,
    "is_live" boolean DEFAULT false NOT NULL,
    CONSTRAINT "live_member_preferences_availability_check" CHECK (("availability" = ANY (ARRAY['available'::"text", 'away'::"text"])))
);


ALTER TABLE "public"."live_member_preferences" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_open_talk_queue" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "membership_id" "uuid" NOT NULL,
    "host_user_id" "uuid" NOT NULL,
    "requester_user_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'waiting'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "resolved_at" timestamp with time zone,
    CONSTRAINT "live_open_talk_queue_check" CHECK (("host_user_id" <> "requester_user_id")),
    CONSTRAINT "live_open_talk_queue_status_check" CHECK (("status" = ANY (ARRAY['waiting'::"text", 'waitlist'::"text", 'served'::"text", 'cancelled'::"text", 'skipped'::"text"])))
);


ALTER TABLE "public"."live_open_talk_queue" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_room_members" (
    "room_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'member'::"text" NOT NULL,
    "status" "text" DEFAULT 'invited'::"text" NOT NULL,
    "invited_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "responded_at" timestamp with time zone,
    CONSTRAINT "live_room_members_role_check" CHECK (("role" = ANY (ARRAY['host'::"text", 'member'::"text"]))),
    CONSTRAINT "live_room_members_status_check" CHECK (("status" = ANY (ARRAY['invited'::"text", 'active'::"text", 'declined'::"text", 'left'::"text"])))
);


ALTER TABLE "public"."live_room_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_room_messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "room_id" "uuid" NOT NULL,
    "sender_user_id" "uuid" NOT NULL,
    "body" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "live_room_messages_body_check" CHECK ((("char_length"("body") >= 1) AND ("char_length"("body") <= 2000)))
);


ALTER TABLE "public"."live_room_messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."live_rooms" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "membership_id" "uuid" NOT NULL,
    "room_type" "text" DEFAULT 'group'::"text" NOT NULL,
    "title" "text",
    "created_by" "uuid" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ended_at" timestamp with time zone,
    "access_mode" "text" DEFAULT 'closed'::"text" NOT NULL,
    "source_thread_id" "uuid",
    CONSTRAINT "live_rooms_access_mode_check" CHECK (("access_mode" = ANY (ARRAY['closed'::"text", 'open'::"text"]))),
    CONSTRAINT "live_rooms_room_type_check" CHECK (("room_type" = 'group'::"text")),
    CONSTRAINT "live_rooms_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'ended'::"text"])))
);


ALTER TABLE "public"."live_rooms" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."matching_conversation_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "membership_id" "uuid" NOT NULL,
    "requester_user_id" "uuid" NOT NULL,
    "target_user_id" "uuid" NOT NULL,
    "status" "text" DEFAULT 'pending'::"text" NOT NULL,
    "thread_id" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "responded_at" timestamp with time zone,
    "request_kind" "text" DEFAULT 'live'::"text" NOT NULL,
    CONSTRAINT "matching_conversation_requests_distinct_users" CHECK (("requester_user_id" <> "target_user_id")),
    CONSTRAINT "matching_conversation_requests_request_kind_check" CHECK (("request_kind" = ANY (ARRAY['live'::"text", 'knock'::"text"]))),
    CONSTRAINT "matching_conversation_requests_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'accepted'::"text", 'declined'::"text", 'cancelled'::"text"])))
);


ALTER TABLE "public"."matching_conversation_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."membership_join_requests" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "recruitment_id" "uuid" NOT NULL,
    "full_name" "text" NOT NULL,
    "email" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '24:00:00'::interval) NOT NULL,
    "completed_at" timestamp with time zone
);


ALTER TABLE "public"."membership_join_requests" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."membership_members" (
    "membership_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "source_recruitment_id" "uuid",
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "organization_id" "uuid",
    "view_organization_id" "uuid",
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "membership_members_status_check" CHECK (("status" = ANY (ARRAY['pending'::"text", 'active'::"text", 'suspended'::"text", 'ended'::"text"])))
);


ALTER TABLE "public"."membership_members" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."membership_organizations" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "membership_id" "uuid" NOT NULL,
    "parent_organization_id" "uuid",
    "organization_key" "text" NOT NULL,
    "name" "text" NOT NULL,
    "organization_type" "text" DEFAULT 'group'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "membership_organizations_type_check" CHECK (("organization_type" = ANY (ARRAY['group'::"text", 'entity'::"text"])))
);


ALTER TABLE "public"."membership_organizations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."membership_recruitments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "membership_id" "uuid" NOT NULL,
    "book_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."membership_recruitments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."membership_works" (
    "membership_id" "uuid" NOT NULL,
    "book_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "organization_id" "uuid"
);


ALTER TABLE "public"."membership_works" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."memberships" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "description" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "membership_mode" "text" DEFAULT 'normal'::"text" NOT NULL,
    CONSTRAINT "memberships_membership_mode_check" CHECK (("membership_mode" = ANY (ARRAY['normal'::"text", 'matching'::"text"])))
);


ALTER TABLE "public"."memberships" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."message_thread_contexts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "thread_id" "uuid" NOT NULL,
    "context_type" "text" NOT NULL,
    "context_id" "uuid" NOT NULL,
    "relationship_type" "text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "ended_at" timestamp with time zone,
    "user_a_role" "text",
    "user_b_role" "text",
    "session_started_at" timestamp with time zone,
    "session_expires_at" timestamp with time zone,
    "extension_count" integer DEFAULT 0 NOT NULL,
    "live_owner_user_id" "uuid",
    "live_mode" "text" DEFAULT 'private'::"text" NOT NULL,
    CONSTRAINT "message_thread_contexts_live_mode_check" CHECK (("live_mode" = ANY (ARRAY['private'::"text", 'open'::"text"]))),
    CONSTRAINT "message_thread_contexts_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'ended'::"text"]))),
    CONSTRAINT "message_thread_contexts_type_check" CHECK (("context_type" = ANY (ARRAY['application'::"text", 'calendar'::"text", 'membership'::"text", 'collaboration'::"text"])))
);


ALTER TABLE "public"."message_thread_contexts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."message_threads" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_a_id" "uuid" NOT NULL,
    "user_b_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "last_message_at" timestamp with time zone,
    "last_message_body" "text",
    "last_sender_user_id" "uuid",
    CONSTRAINT "message_threads_canonical_order" CHECK ((("user_a_id")::"text" < ("user_b_id")::"text")),
    CONSTRAINT "message_threads_distinct_users" CHECK (("user_a_id" <> "user_b_id"))
);


ALTER TABLE "public"."message_threads" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."messages" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "thread_id" "uuid" NOT NULL,
    "sender_user_id" "uuid" NOT NULL,
    "body" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "messages_body_length" CHECK ((("char_length"("btrim"("body")) >= 1) AND ("char_length"("btrim"("body")) <= 2000)))
);


ALTER TABLE "public"."messages" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_announcement_states" (
    "announcement_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "read_at" timestamp with time zone,
    "dismissed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."parari_announcement_states" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_announcements" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "title" "text" NOT NULL,
    "body" "text" NOT NULL,
    "status" "text" DEFAULT 'draft'::"text" NOT NULL,
    "is_important" boolean DEFAULT false NOT NULL,
    "created_by" "uuid" NOT NULL,
    "published_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_announcements_status_check" CHECK (("status" = ANY (ARRAY['draft'::"text", 'published'::"text"])))
);


ALTER TABLE "public"."parari_announcements" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_author_follows" (
    "follower_user_id" "uuid" NOT NULL,
    "author_user_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_author_follows_no_self" CHECK (("follower_user_id" <> "author_user_id"))
);


ALTER TABLE "public"."parari_author_follows" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_books" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner" "uuid" NOT NULL,
    "title" "text" DEFAULT 'Untitled'::"text" NOT NULL,
    "content" "text" DEFAULT ''::"text" NOT NULL,
    "is_public" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "is_deleted" boolean DEFAULT false,
    "visibility" "text" DEFAULT 'private'::"text",
    "slug" "text",
    "stable_slug" "text" NOT NULL,
    "custom_slug" "text",
    "expires_at" timestamp with time zone,
    "show_in_profile_works" boolean DEFAULT false,
    "profile_works_order" integer,
    "application_enabled" boolean DEFAULT false NOT NULL,
    "application_capacity" integer,
    "participant_book_id" "uuid",
    "event_starts_at" timestamp with time zone,
    "render_mode" "text",
    "physical_pagination" boolean DEFAULT false NOT NULL,
    "entry_mode" "text" DEFAULT 'work'::"text",
    "revision" integer DEFAULT 1 NOT NULL,
    "updated_by" "uuid",
    "create_request_id" "uuid",
    "published_at" timestamp with time zone,
    CONSTRAINT "parari_books_application_capacity_check" CHECK ((("application_capacity" IS NULL) OR ("application_capacity" >= 1))),
    CONSTRAINT "parari_books_visibility_check" CHECK (("visibility" = ANY (ARRAY['private'::"text", 'unlisted'::"text", 'public'::"text", 'membership'::"text"])))
);


ALTER TABLE "public"."parari_books" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_english_dictionary" (
    "id" bigint NOT NULL,
    "word" "text" NOT NULL,
    "normalized_word" "text" GENERATED ALWAYS AS ("lower"("btrim"("word"))) STORED,
    "lemma" "text" NOT NULL,
    "pos" "text" DEFAULT 'unknown'::"text" NOT NULL,
    "form_type" "text" DEFAULT 'base'::"text" NOT NULL,
    "sense_id" "text" DEFAULT '1'::"text" NOT NULL,
    "meaning_ja" "text" DEFAULT ''::"text" NOT NULL,
    "eiken_level" "text",
    "eiken_levels" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "parari_level" "text",
    "importance" smallint DEFAULT 1 NOT NULL,
    "entry_kind" "text" DEFAULT 'word'::"text" NOT NULL,
    "source" "text" DEFAULT 'dictionary'::"text" NOT NULL,
    "category" "text",
    "note" "text",
    "note2" "text",
    "active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_by" "uuid",
    CONSTRAINT "parari_english_dictionary_eiken_check" CHECK ((("eiken_level" IS NULL) OR ("eiken_level" = ANY (ARRAY['5'::"text", '4'::"text", '3'::"text", 'pre2'::"text", '2'::"text", 'pre1'::"text", '1'::"text"])))),
    CONSTRAINT "parari_english_dictionary_importance_check" CHECK ((("importance" >= 1) AND ("importance" <= 3)))
);


ALTER TABLE "public"."parari_english_dictionary" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_english_dictionary_history" (
    "id" bigint NOT NULL,
    "dictionary_entry_id" bigint,
    "action" "text" NOT NULL,
    "before_value" "jsonb",
    "after_value" "jsonb",
    "changed_by" "uuid",
    "changed_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_english_dictionary_history_action_check" CHECK (("action" = ANY (ARRAY['create'::"text", 'update'::"text", 'delete'::"text", 'import'::"text"])))
);


ALTER TABLE "public"."parari_english_dictionary_history" OWNER TO "postgres";


ALTER TABLE "public"."parari_english_dictionary_history" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."parari_english_dictionary_history_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



ALTER TABLE "public"."parari_english_dictionary" ALTER COLUMN "id" ADD GENERATED BY DEFAULT AS IDENTITY (
    SEQUENCE NAME "public"."parari_english_dictionary_id_seq"
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1
);



CREATE TABLE IF NOT EXISTS "public"."parari_library_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_library_categories_name_check" CHECK ((("length"(TRIM(BOTH FROM "name")) >= 1) AND ("length"(TRIM(BOTH FROM "name")) <= 80)))
);


ALTER TABLE "public"."parari_library_categories" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_library_category_items" (
    "category_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "target_kind" "text" NOT NULL,
    "target_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_library_category_items_target_kind_check" CHECK (("target_kind" = ANY (ARRAY['author'::"text", 'work'::"text"])))
);


ALTER TABLE "public"."parari_library_category_items" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."parari_public_work_cards" WITH ("security_barrier"='true') AS
 SELECT "id",
    "owner",
    "title",
    "visibility",
    "is_public",
    "created_at",
    "updated_at",
    "published_at",
    "stable_slug",
    "custom_slug",
    "slug",
    "entry_mode",
    "show_in_profile_works",
    "profile_works_order",
    "is_deleted",
    "expires_at",
        CASE
            WHEN (("left"("upper"("ltrim"("content")), 6) = '[BOOK]'::"text") OR ("left"("upper"("ltrim"("content")), 10) = '[BOOKINFO]'::"text")) THEN 'book'::"text"
            WHEN (("left"("upper"("ltrim"("content")), 6) = '[PAGE]'::"text") OR ("left"("upper"("ltrim"("content")), 10) = '[PAGEINFO]'::"text")) THEN 'page'::"text"
            WHEN (("left"("upper"("ltrim"("content")), 5) = '[WEB]'::"text") OR ("left"("upper"("ltrim"("content")), 9) = '[WEBINFO]'::"text")) THEN 'web'::"text"
            ELSE 'unknown'::"text"
        END AS "work_kind",
    COALESCE(("regexp_match"("content", '(?m)^\\s*coverImage:\\s*(https?://[^\\s]+)'::"text"))[1], ("regexp_match"("content", '(?m)^\\s*mainImage:\\s*(https?://[^\\s]+)'::"text"))[1], ("regexp_match"("content", '(?m)^\\s*\\[IMAGE\\]\\s*(https?://[^\\s]+)'::"text"))[1], ''::"text") AS "cover_image",
    COALESCE(NULLIF("title", ''::"text"), ("regexp_match"("content", '(?m)^\\s*title:\\s*(.+)$'::"text"))[1], 'Untitled'::"text") AS "display_title"
   FROM "public"."parari_books" "b"
  WHERE (("visibility" = 'public'::"text") AND ("is_deleted" IS NOT TRUE) AND (("expires_at" IS NULL) OR ("expires_at" > "now"())) AND (NOT (EXISTS ( SELECT 1
           FROM "public"."commerce_products" "p"
          WHERE (("p"."work_id" = "b"."id") AND ("p"."product_type" = 'work'::"text") AND ("p"."active" = true))))));


ALTER VIEW "public"."parari_public_work_cards" OWNER TO "postgres";


CREATE OR REPLACE VIEW "public"."parari_public_works" WITH ("security_barrier"='true', "security_invoker"='true') AS
 SELECT "id",
    "owner",
    "title",
        CASE
            WHEN (COALESCE("content", ''::"text") ~* '\[PAYWALL'::"text") THEN NULL::"text"
            ELSE "content"
        END AS "content",
    "is_public",
    "created_at",
    "updated_at",
    "is_deleted",
    "visibility",
    "slug",
    "stable_slug",
    "custom_slug",
    "expires_at",
    "show_in_profile_works",
    "profile_works_order",
    "render_mode",
    "physical_pagination",
    "entry_mode",
    "published_at"
   FROM "public"."parari_books"
  WHERE (("is_deleted" IS NOT TRUE) AND ("visibility" = ANY (ARRAY['public'::"text", 'unlisted'::"text"])));


ALTER VIEW "public"."parari_public_works" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_reading_states" (
    "user_id" "uuid" NOT NULL,
    "work_id" "uuid" NOT NULL,
    "state" "text" NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_reading_states_state_check" CHECK (("state" = ANY (ARRAY['to_read'::"text", 'reading'::"text", 'read'::"text"])))
);


ALTER TABLE "public"."parari_reading_states" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_social_profiles" (
    "user_id" "uuid" NOT NULL,
    "display_name" "text",
    "photo_url" "text",
    "affiliation" "text",
    "role_title" "text",
    "topics" "text"[] DEFAULT '{}'::"text"[] NOT NULL,
    "intro" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."parari_social_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_staff_users" (
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'admin'::"text" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."parari_staff_users" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_superusers" (
    "user_id" "uuid" NOT NULL,
    "is_active" boolean DEFAULT true NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."parari_superusers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_work_categories" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_work_categories_name_length_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 80)))
);


ALTER TABLE "public"."parari_work_categories" OWNER TO "postgres";


COMMENT ON TABLE "public"."parari_work_categories" IS 'User-owned categories shared across owned works and saved bookshelf works.';



CREATE TABLE IF NOT EXISTS "public"."parari_work_category_links" (
    "work_id" "uuid" NOT NULL,
    "category_id" "uuid" NOT NULL,
    "owner" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."parari_work_category_links" OWNER TO "postgres";


COMMENT ON TABLE "public"."parari_work_category_links" IS 'Personal category assignments for owned or bookshelf PARARI works.';



CREATE TABLE IF NOT EXISTS "public"."parari_work_collaborators" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "work_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "role" "text" DEFAULT 'editor'::"text" NOT NULL,
    "invited_by" "uuid",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "parari_work_collaborators_role_check" CHECK (("role" = 'editor'::"text"))
);


ALTER TABLE "public"."parari_work_collaborators" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_work_edit_locks" (
    "work_id" "uuid" NOT NULL,
    "user_id" "uuid" NOT NULL,
    "revision" integer NOT NULL,
    "acquired_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "heartbeat_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "expires_at" timestamp with time zone DEFAULT ("now"() + '00:03:00'::interval) NOT NULL
);


ALTER TABLE "public"."parari_work_edit_locks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."parari_work_stars" (
    "user_id" "uuid" NOT NULL,
    "work_id" "uuid" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."parari_work_stars" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profile_links" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "label" "text" NOT NULL,
    "url" "text" NOT NULL,
    "icon" "text",
    "sort_order" integer DEFAULT 0,
    "is_enabled" boolean DEFAULT true,
    "created_at" timestamp with time zone DEFAULT "now"()
);


ALTER TABLE "public"."profile_links" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."profiles" (
    "user_id" "uuid" NOT NULL,
    "stripe_customer_id" "text",
    "username" "text",
    "display_name" "text",
    "bio" "text",
    "is_monitor" boolean DEFAULT false NOT NULL,
    "representative_book_id" "uuid",
    "shelf_theme_mode" "text",
    "shelf_bar_theme" "text" DEFAULT 'cream'::"text",
    "shelf_page_theme" "text" DEFAULT 'cream'::"text",
    "shelf_panel_theme" "text" DEFAULT 'cream'::"text",
    "tab_label_profile" "text",
    "tab_label_links" "text",
    "tab_label_works" "text",
    "avatar_url" "text",
    "cover_image_url" "text",
    "cta_enabled" boolean DEFAULT false,
    "cta_label" "text",
    "cta_href" "text",
    "homepage_mode" "text" DEFAULT 'profile'::"text",
    "homepage_book_id" "uuid",
    "homepage_tag_key" "text" DEFAULT 'works'::"text",
    "firstlook_tag_key" "text" DEFAULT 'works'::"text",
    "firstlook_layout" "text" DEFAULT 'cards'::"text",
    "homepage_menu_count" integer DEFAULT 3,
    "homepage_header_logo_url" "text",
    "homepage_header_logo_align" "text" DEFAULT 'center'::"text",
    "homepage_show_username" boolean DEFAULT true,
    "homepage_profile_image_style" "text" DEFAULT 'circle'::"text",
    "homepage_profile_align" "text" DEFAULT 'left'::"text",
    "homepage_tab1_layout" "text" DEFAULT 'cards'::"text",
    "homepage_tab2_layout" "text" DEFAULT 'linktree'::"text",
    "homepage_tab3_layout" "text" DEFAULT 'cards'::"text",
    "homepage_tab1_type" "text" DEFAULT 'profile'::"text",
    "homepage_tab2_type" "text" DEFAULT 'links'::"text",
    "homepage_tab3_type" "text" DEFAULT 'works'::"text",
    "profile_body" "text",
    "public_page_pattern" "text",
    "public_page_draft" "jsonb",
    "public_page_published" "jsonb",
    "public_page_published_at" timestamp with time zone,
    "public_page_ideas" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "public_page_active_idea_id" "text",
    "author_directory_opt_in" boolean DEFAULT false NOT NULL,
    "introduction_work_id" "uuid",
    CONSTRAINT "profiles_firstlook_layout_check" CHECK (("firstlook_layout" = ANY (ARRAY['cards'::"text", 'linktree'::"text"]))),
    CONSTRAINT "profiles_firstlook_tag_key_check" CHECK (("firstlook_tag_key" = ANY (ARRAY['profile'::"text", 'links'::"text", 'works'::"text"]))),
    CONSTRAINT "profiles_homepage_header_logo_align_check" CHECK (("homepage_header_logo_align" = ANY (ARRAY['left'::"text", 'center'::"text", 'right'::"text"]))),
    CONSTRAINT "profiles_homepage_menu_count_check" CHECK (("homepage_menu_count" = ANY (ARRAY[1, 2, 3]))),
    CONSTRAINT "profiles_homepage_mode_check" CHECK (("homepage_mode" = ANY (ARRAY['profile'::"text", 'book'::"text", 'tag'::"text"]))),
    CONSTRAINT "profiles_homepage_profile_align_check" CHECK (("homepage_profile_align" = ANY (ARRAY['left'::"text", 'center'::"text", 'right'::"text"]))),
    CONSTRAINT "profiles_homepage_profile_image_style_check" CHECK (("homepage_profile_image_style" = ANY (ARRAY['circle'::"text", 'logo'::"text", 'none'::"text"]))),
    CONSTRAINT "profiles_homepage_tag_key_check" CHECK (("homepage_tag_key" = ANY (ARRAY['profile'::"text", 'links'::"text", 'works'::"text"]))),
    CONSTRAINT "profiles_public_page_ideas_is_array" CHECK (("jsonb_typeof"("public_page_ideas") = 'array'::"text")),
    CONSTRAINT "profiles_public_page_pattern_check" CHECK ((("public_page_pattern" IS NULL) OR ("public_page_pattern" = ANY (ARRAY['person-first'::"text", 'offer-first'::"text", 'story-first'::"text", 'welcome-first'::"text"])))),
    CONSTRAINT "profiles_shelf_theme_mode_check" CHECK (("shelf_theme_mode" = ANY (ARRAY['mint'::"text", 'lavender'::"text", 'peach'::"text", 'sky'::"text", 'lemon'::"text", 'random'::"text"]))),
    CONSTRAINT "profiles_username_format_check" CHECK ((("username" IS NULL) OR (("username" ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'::"text") AND (("char_length"("username") >= 5) AND ("char_length"("username") <= 32)))))
);


ALTER TABLE "public"."profiles" OWNER TO "postgres";


COMMENT ON COLUMN "public"."profiles"."public_page_pattern" IS 'Public page presentation pattern. null keeps legacy profile page. Values: person-first, offer-first, story-first, welcome-first.';



COMMENT ON COLUMN "public"."profiles"."public_page_draft" IS '3Q METHODなどで制作中のトップページ。公開ページには影響しない。';



COMMENT ON COLUMN "public"."profiles"."public_page_published" IS '公開済みトップページのスナップショット。';



COMMENT ON COLUMN "public"."profiles"."public_page_published_at" IS 'トップページを最後に公開した日時。';



COMMENT ON COLUMN "public"."profiles"."public_page_ideas" IS '3Q METHODで作成するプロフィールページ案。MVPでは最大3件。編集しても公開ページには直接反映しない。';



COMMENT ON COLUMN "public"."profiles"."public_page_active_idea_id" IS '現在公開中の3Qプロフィールの元になったページ案ID。';



CREATE TABLE IF NOT EXISTS "public"."school_admission_applications" (
    "application_id" "uuid" NOT NULL,
    "school_id" "uuid" NOT NULL,
    "class_id" "uuid" NOT NULL
);


ALTER TABLE "public"."school_admission_applications" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_admission_cases" (
    "id" "uuid" NOT NULL,
    "school_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "contact" "text" DEFAULT ''::"text" NOT NULL,
    "source" "text" NOT NULL,
    "briefing" "text" NOT NULL,
    "briefing_at" timestamp with time zone,
    "test" "text" NOT NULL,
    "test_at" timestamp with time zone,
    "score" "text" DEFAULT ''::"text" NOT NULL,
    "decision" "text" NOT NULL,
    "starts_on" "date",
    "deadline" "date",
    "payment" "text" NOT NULL,
    "received_at" timestamp with time zone,
    "consent_at" timestamp with time zone,
    "invite_token" "uuid",
    "agreed_terms" "text",
    "enrollment_id" "uuid",
    "revision" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "intake_slot_id" "uuid",
    "applicant_email" "text",
    "applicant_name" "text",
    "intake_agreement" "text",
    "applicant_phone" "text",
    "briefing_followup" "jsonb",
    "learner_email" "text",
    "trial_dates" timestamp with time zone[] DEFAULT '{}'::timestamp with time zone[] NOT NULL,
    "application_fields" "jsonb",
    "applicant_user_id" "uuid",
    "recruitment_offer_id" "uuid",
    "requested_class_id" "uuid",
    "applicant_audience" "text",
    "registration_token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "learner_token" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "learner_user_id" "uuid",
    "direct_completion" "text",
    CONSTRAINT "school_admission_cases_applicant_audience_check" CHECK (("applicant_audience" = ANY (ARRAY['adult'::"text", 'minor'::"text"]))),
    CONSTRAINT "school_admission_cases_briefing_check" CHECK (("briefing" = ANY (ARRAY['skip'::"text", 'pending'::"text", 'booked'::"text", 'done'::"text", 'missed'::"text"]))),
    CONSTRAINT "school_admission_cases_decision_check" CHECK (("decision" = ANY (ARRAY['pending'::"text", 'approved'::"text", 'held'::"text", 'rejected'::"text", 'waitlist'::"text", 'withdrawn'::"text"]))),
    CONSTRAINT "school_admission_cases_direct_completion_check" CHECK (("direct_completion" = ANY (ARRAY['review'::"text", 'automatic'::"text"]))),
    CONSTRAINT "school_admission_cases_payment_check" CHECK (("payment" = ANY (ARRAY['free'::"text", 'advance'::"text", 'onsite'::"text"]))),
    CONSTRAINT "school_admission_cases_source_check" CHECK (("source" = ANY (ARRAY['public'::"text", 'referral'::"text", 'invite'::"text"]))),
    CONSTRAINT "school_admission_cases_test_check" CHECK (("test" = ANY (ARRAY['skip'::"text", 'pending'::"text", 'booked'::"text", 'taken'::"text", 'graded'::"text"])))
);


ALTER TABLE "public"."school_admission_cases" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_admission_settings" (
    "school_id" "uuid" NOT NULL,
    "labels" "jsonb" NOT NULL,
    "briefing" boolean NOT NULL,
    "test" boolean NOT NULL,
    "proxy" boolean NOT NULL,
    "terms" "text" NOT NULL,
    "briefing_design" "jsonb"
);


ALTER TABLE "public"."school_admission_settings" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_attendance" (
    "school_id" "uuid" NOT NULL,
    "enrollment_id" "uuid" NOT NULL,
    "class_id" "uuid" NOT NULL,
    "lesson_date" "date" NOT NULL,
    "absence_reported" boolean DEFAULT false NOT NULL,
    "actual" "text",
    CONSTRAINT "school_attendance_actual_check" CHECK (("actual" = ANY (ARRAY['present'::"text", 'absent'::"text"])))
);


ALTER TABLE "public"."school_attendance" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_class_assignments" (
    "school_id" "uuid" NOT NULL,
    "enrollment_id" "uuid" NOT NULL,
    "class_id" "uuid" NOT NULL,
    "self_selected" boolean DEFAULT false NOT NULL
);


ALTER TABLE "public"."school_class_assignments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_class_makeups" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_id" "uuid" NOT NULL,
    "enrollment_id" "uuid" NOT NULL,
    "source_class_id" "uuid" NOT NULL,
    "missed_on" "date" NOT NULL,
    "expires_on" "date" NOT NULL
);


ALTER TABLE "public"."school_class_makeups" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_class_monthly_schedules" (
    "class_id" "uuid" NOT NULL,
    "month" "date" NOT NULL,
    "days" "date"[] DEFAULT '{}'::"date"[] NOT NULL,
    "confirmed" boolean DEFAULT false NOT NULL,
    "revision" integer DEFAULT 0 NOT NULL,
    CONSTRAINT "school_class_monthly_schedules_days_check" CHECK (("cardinality"("days") <= 31)),
    CONSTRAINT "school_class_monthly_schedules_month_check" CHECK ((EXTRACT(day FROM "month") = (1)::numeric))
);


ALTER TABLE "public"."school_class_monthly_schedules" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_class_product_designs" (
    "school_id" "uuid" NOT NULL,
    "design" "jsonb" NOT NULL,
    CONSTRAINT "school_class_product_designs_design_check" CHECK (("jsonb_typeof"("design") = 'object'::"text"))
);


ALTER TABLE "public"."school_class_product_designs" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_class_products" (
    "id" "uuid" NOT NULL,
    "school_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "design" "jsonb" NOT NULL,
    CONSTRAINT "school_class_products_design_check" CHECK (("jsonb_typeof"("design") = 'object'::"text")),
    CONSTRAINT "school_class_products_name_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 120)))
);


ALTER TABLE "public"."school_class_products" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_class_surcharge_receipts" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_id" "uuid" NOT NULL,
    "enrollment_id" "uuid" NOT NULL,
    "class_id" "uuid" NOT NULL,
    "visit_on" "date" NOT NULL,
    "amount_yen" integer NOT NULL,
    "paid_at" timestamp with time zone NOT NULL,
    CONSTRAINT "school_class_surcharge_receipts_amount_yen_check" CHECK (("amount_yen" > 0))
);


ALTER TABLE "public"."school_class_surcharge_receipts" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_class_visit_reservations" (
    "school_id" "uuid" NOT NULL,
    "enrollment_id" "uuid" NOT NULL,
    "class_id" "uuid" NOT NULL,
    "visit_on" "date" NOT NULL,
    "makeup_id" "uuid",
    "surcharge_yen" integer DEFAULT 0 NOT NULL,
    "surcharge_paid_at" timestamp with time zone,
    CONSTRAINT "school_class_visit_reservations_surcharge_yen_check" CHECK ((("surcharge_yen" >= 0) AND ("surcharge_yen" <= 1000000)))
);


ALTER TABLE "public"."school_class_visit_reservations" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_classes" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "starts_on" "date" NOT NULL,
    "starts_at" time without time zone NOT NULL,
    "cadence" "text" NOT NULL,
    "location" "text",
    "delivery" "text" DEFAULT 'onsite'::"text" NOT NULL,
    "meeting_url" "text",
    "duration_minutes" integer DEFAULT 60 NOT NULL,
    "product_id" "uuid",
    "fee_override_yen" integer,
    "schedule_rules" "jsonb",
    CONSTRAINT "school_class_delivery" CHECK (((("delivery" = 'onsite'::"text") AND ("meeting_url" IS NULL)) OR (("delivery" = ANY (ARRAY['online'::"text", 'hybrid'::"text"])) AND ("meeting_url" ~ '^https://'::"text") AND ("meeting_url" IS NOT NULL) AND (("delivery" <> 'hybrid'::"text") OR (NULLIF("btrim"("location"), ''::"text") IS NOT NULL))))),
    CONSTRAINT "school_classes_cadence_check" CHECK (("cadence" = ANY (ARRAY['weekly'::"text", 'monthly'::"text"]))),
    CONSTRAINT "school_classes_duration_minutes_check" CHECK ((("duration_minutes" >= 5) AND ("duration_minutes" <= 480))),
    CONSTRAINT "school_classes_fee_override_yen_check" CHECK ((("fee_override_yen" >= 0) AND ("fee_override_yen" <= 1000000))),
    CONSTRAINT "school_classes_location_check" CHECK (("char_length"("location") <= 200)),
    CONSTRAINT "school_classes_name_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 120))),
    CONSTRAINT "school_classes_schedule_rules_check" CHECK ((("schedule_rules" IS NULL) OR ("jsonb_typeof"("schedule_rules") = 'object'::"text")))
);


ALTER TABLE "public"."school_classes" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_enrollments" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "school_id" "uuid" NOT NULL,
    "user_id" "uuid",
    "name" "text" NOT NULL,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "participation_mode" "text" DEFAULT 'assigned'::"text" NOT NULL,
    "joined_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "class_participation" "text" DEFAULT 'fixed'::"text" NOT NULL,
    "contract_fee_yen" integer,
    CONSTRAINT "school_enrollments_class_participation_check" CHECK (("class_participation" = ANY (ARRAY['fixed'::"text", 'multiple'::"text", 'flexible'::"text"]))),
    CONSTRAINT "school_enrollments_contract_fee_yen_check" CHECK ((("contract_fee_yen" >= 0) AND ("contract_fee_yen" <= 1000000))),
    CONSTRAINT "school_enrollments_name_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 120))),
    CONSTRAINT "school_enrollments_participation_mode_check" CHECK (("participation_mode" = ANY (ARRAY['assigned'::"text", 'open'::"text"]))),
    CONSTRAINT "school_enrollments_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'ended'::"text"])))
);


ALTER TABLE "public"."school_enrollments" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_recruitment" (
    "school_id" "uuid" NOT NULL,
    "public_id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "information" "text" NOT NULL,
    "kind" "text" NOT NULL,
    "route" "text" DEFAULT 'briefing'::"text" NOT NULL,
    "application_text" "text" DEFAULT ''::"text" NOT NULL,
    "payment_mode" "text" DEFAULT 'free'::"text" NOT NULL,
    "payment_url" "text",
    "arrival_text" "text" DEFAULT ''::"text" NOT NULL,
    "confirmation_text" "text" DEFAULT ''::"text" NOT NULL,
    "booking_weeks" integer DEFAULT 4 NOT NULL,
    "office_hours" "jsonb" DEFAULT '[]'::"jsonb" NOT NULL,
    "office_duration" integer DEFAULT 30 NOT NULL,
    "office_location" "text",
    "show_class_schedule" boolean DEFAULT false NOT NULL,
    "audience" "text",
    "direct_completion" "text" DEFAULT 'review'::"text" NOT NULL,
    CONSTRAINT "school_recruitment_audience_check" CHECK (("audience" = ANY (ARRAY['adult'::"text", 'minor'::"text"]))),
    CONSTRAINT "school_recruitment_booking_weeks_check" CHECK ((("booking_weeks" >= 1) AND ("booking_weeks" <= 4))),
    CONSTRAINT "school_recruitment_direct_completion_check" CHECK (("direct_completion" = ANY (ARRAY['review'::"text", 'automatic'::"text"]))),
    CONSTRAINT "school_recruitment_information_check" CHECK (("char_length"("information") <= 4000)),
    CONSTRAINT "school_recruitment_kind_check" CHECK (("kind" = ANY (ARRAY['説明会'::"text", '体験'::"text", '見学'::"text"]))),
    CONSTRAINT "school_recruitment_office_duration_check" CHECK ((("office_duration" >= 5) AND ("office_duration" <= 480))),
    CONSTRAINT "school_recruitment_office_hours_check" CHECK (("jsonb_typeof"("office_hours") = 'array'::"text")),
    CONSTRAINT "school_recruitment_payment_mode_check" CHECK (("payment_mode" = ANY (ARRAY['free'::"text", 'onsite'::"text", 'advance'::"text"]))),
    CONSTRAINT "school_recruitment_route_check" CHECK (("route" = ANY (ARRAY['briefing'::"text", 'direct'::"text"])))
);


ALTER TABLE "public"."school_recruitment" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_recruitment_blocks" (
    "id" "uuid" NOT NULL,
    "school_id" "uuid" NOT NULL,
    "starts_at" timestamp with time zone NOT NULL,
    "ends_at" timestamp with time zone NOT NULL,
    CONSTRAINT "school_recruitment_blocks_check" CHECK (("ends_at" > "starts_at"))
);


ALTER TABLE "public"."school_recruitment_blocks" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_recruitment_offers" (
    "id" "uuid" NOT NULL,
    "school_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "information" "text" DEFAULT ''::"text" NOT NULL,
    "class_ids" "uuid"[] NOT NULL,
    "enabled" boolean DEFAULT false NOT NULL,
    "route_override" "text",
    "audience_override" "text",
    "direct_completion" "text",
    "link_only" boolean DEFAULT false NOT NULL,
    CONSTRAINT "school_recruitment_offers_audience_override_check" CHECK (("audience_override" = ANY (ARRAY['adult'::"text", 'minor'::"text"]))),
    CONSTRAINT "school_recruitment_offers_check" CHECK (((NOT "link_only") OR ((NOT ("route_override" IS DISTINCT FROM 'direct'::"text")) AND (NOT ("direct_completion" IS DISTINCT FROM 'review'::"text"))))),
    CONSTRAINT "school_recruitment_offers_class_ids_check" CHECK (("cardinality"("class_ids") > 0)),
    CONSTRAINT "school_recruitment_offers_direct_completion_check" CHECK (("direct_completion" = ANY (ARRAY['review'::"text", 'automatic'::"text"]))),
    CONSTRAINT "school_recruitment_offers_information_check" CHECK (("char_length"("information") <= 4000)),
    CONSTRAINT "school_recruitment_offers_name_check" CHECK ((("char_length"("btrim"("name")) >= 1) AND ("char_length"("btrim"("name")) <= 120))),
    CONSTRAINT "school_recruitment_offers_route_override_check" CHECK (("route_override" = ANY (ARRAY['direct'::"text", 'briefing'::"text"])))
);


ALTER TABLE "public"."school_recruitment_offers" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."school_recruitment_slots" (
    "id" "uuid" NOT NULL,
    "school_id" "uuid" NOT NULL,
    "starts_at" timestamp with time zone NOT NULL,
    "capacity" integer NOT NULL,
    "closed" boolean DEFAULT false NOT NULL,
    "meeting_url" "text",
    "location" "text",
    "duration_minutes" integer DEFAULT 60 NOT NULL,
    "channel" "text" DEFAULT 'onsite'::"text" NOT NULL,
    "generated" boolean DEFAULT false NOT NULL,
    CONSTRAINT "school_recruitment_slots_capacity_check" CHECK ((("capacity" >= 1) AND ("capacity" <= 100))),
    CONSTRAINT "school_recruitment_slots_channel_check" CHECK (("channel" = ANY (ARRAY['onsite'::"text", 'phone'::"text"]))),
    CONSTRAINT "school_recruitment_slots_duration_minutes_check" CHECK ((("duration_minutes" >= 5) AND ("duration_minutes" <= 480))),
    CONSTRAINT "school_recruitment_slots_meeting_url_check" CHECK ((("meeting_url" IS NULL) OR ("meeting_url" ~ '^https://'::"text")))
);


ALTER TABLE "public"."school_recruitment_slots" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."seller_disclosures" (
    "owner_user_id" "uuid" NOT NULL,
    "seller_type" "text" DEFAULT 'individual'::"text" NOT NULL,
    "legal_name" "text" DEFAULT ''::"text" NOT NULL,
    "representative_name" "text" DEFAULT ''::"text" NOT NULL,
    "postal_code" "text" DEFAULT ''::"text" NOT NULL,
    "address" "text" DEFAULT ''::"text" NOT NULL,
    "phone" "text" DEFAULT ''::"text" NOT NULL,
    "contact_email" "text" DEFAULT ''::"text" NOT NULL,
    "delivery_terms" "text" DEFAULT ''::"text" NOT NULL,
    "return_terms" "text" DEFAULT ''::"text" NOT NULL,
    "payment_terms" "text" DEFAULT ''::"text" NOT NULL,
    "privacy_policy" "text" DEFAULT ''::"text" NOT NULL,
    "published" boolean DEFAULT false NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "seller_disclosures_seller_type_check" CHECK (("seller_type" = ANY (ARRAY['individual'::"text", 'company'::"text"])))
);


ALTER TABLE "public"."seller_disclosures" OWNER TO "postgres";


COMMENT ON TABLE "public"."seller_disclosures" IS 'Seller-authored statutory disclosure and privacy text, published only after explicit confirmation.';



CREATE TABLE IF NOT EXISTS "public"."square_connections" (
    "owner_user_id" "uuid" NOT NULL,
    "merchant_id" "text" NOT NULL,
    "location_id" "text" NOT NULL,
    "access_token_enc" "text" NOT NULL,
    "refresh_token_enc" "text",
    "token_expires_at" timestamp with time zone,
    "status" "text" DEFAULT 'active'::"text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "environment" "text" NOT NULL,
    CONSTRAINT "square_connections_environment_check" CHECK (("environment" = ANY (ARRAY['sandbox'::"text", 'production'::"text"]))),
    CONSTRAINT "square_connections_status_check" CHECK (("status" = ANY (ARRAY['active'::"text", 'revoked'::"text", 'error'::"text"])))
);


ALTER TABLE "public"."square_connections" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."square_oauth_states" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "owner_user_id" "uuid" NOT NULL,
    "state_hash" "text" NOT NULL,
    "expires_at" timestamp with time zone NOT NULL,
    "consumed_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."square_oauth_states" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."square_webhook_events" (
    "event_id" "text" NOT NULL,
    "event_type" "text" NOT NULL,
    "merchant_id" "text",
    "received_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "processed_at" timestamp with time zone
);


ALTER TABLE "public"."square_webhook_events" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_billing" (
    "user_id" "uuid" NOT NULL,
    "stripe_customer_id" "text",
    "stripe_subscription_id" "text",
    "plan" "text" DEFAULT 'free'::"text" NOT NULL,
    "billing_status" "text" DEFAULT 'none'::"text" NOT NULL,
    "price_id" "text",
    "current_period_end" timestamp with time zone,
    "cancel_at_period_end" boolean DEFAULT false NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_billing_plan_check" CHECK (("plan" = ANY (ARRAY['free'::"text", 'plus'::"text", 'organizer'::"text", 'host'::"text", 'pro'::"text"]))),
    CONSTRAINT "user_billing_status_check" CHECK (("billing_status" = ANY (ARRAY['none'::"text", 'active'::"text", 'trialing'::"text", 'past_due'::"text", 'canceled'::"text", 'incomplete'::"text", 'incomplete_expired'::"text", 'unpaid'::"text"])))
);


ALTER TABLE "public"."user_billing" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_bookshelf" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "book_id" "uuid" NOT NULL,
    "type" "text" NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    CONSTRAINT "user_bookshelf_type_check" CHECK (("type" = ANY (ARRAY['read_later'::"text", 'viewed'::"text", 'shelf'::"text", 'participant'::"text", 'managed'::"text"])))
);


ALTER TABLE "public"."user_bookshelf" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_private_profiles" (
    "user_id" "uuid" NOT NULL,
    "full_name" "text",
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_private_profiles" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_shelf_items" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "shelf_id" "uuid" NOT NULL,
    "book_id" "uuid" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_shelf_items" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_shelves" (
    "id" "uuid" DEFAULT "gen_random_uuid"() NOT NULL,
    "user_id" "uuid" NOT NULL,
    "name" "text" NOT NULL,
    "sort_order" integer DEFAULT 0 NOT NULL,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL
);


ALTER TABLE "public"."user_shelves" OWNER TO "postgres";


CREATE TABLE IF NOT EXISTS "public"."user_workspace_preferences" (
    "user_id" "uuid" NOT NULL,
    "studio_enabled" boolean DEFAULT false NOT NULL,
    "studio_enabled_at" timestamp with time zone,
    "created_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "updated_at" timestamp with time zone DEFAULT "now"() NOT NULL,
    "start_destination" "text" DEFAULT 'library'::"text" NOT NULL,
    "last_workspace" "text" DEFAULT 'library'::"text" NOT NULL,
    "studio_paused" boolean DEFAULT false NOT NULL,
    CONSTRAINT "user_workspace_preferences_last_workspace_check" CHECK (("last_workspace" = ANY (ARRAY['library'::"text", 'studio'::"text"]))),
    CONSTRAINT "user_workspace_preferences_start_destination_check" CHECK (("start_destination" = ANY (ARRAY['library'::"text", 'studio'::"text", 'last'::"text"])))
);


ALTER TABLE "public"."user_workspace_preferences" OWNER TO "postgres";


COMMENT ON COLUMN "public"."user_workspace_preferences"."studio_paused" IS 'Explicitly hides STUDIO from the member until they choose to resume; does not affect existing works or contracts.';



ALTER TABLE ONLY "archive"."entitlements" ALTER COLUMN "id" SET DEFAULT "nextval"('"archive"."entitlements_id_seq"'::"regclass");



ALTER TABLE ONLY "archive"."purchases" ALTER COLUMN "id" SET DEFAULT "nextval"('"archive"."purchases_id_seq"'::"regclass");



ALTER TABLE ONLY "archive"."user_entitlements" ALTER COLUMN "id" SET DEFAULT "nextval"('"archive"."user_entitlements_id_seq"'::"regclass");



ALTER TABLE ONLY "archive"."webhook_errors" ALTER COLUMN "id" SET DEFAULT "nextval"('"archive"."webhook_errors_id_seq"'::"regclass");



ALTER TABLE ONLY "archive"."webhook_logs" ALTER COLUMN "id" SET DEFAULT "nextval"('"archive"."webhook_logs_id_seq"'::"regclass");



ALTER TABLE ONLY "archive"."application_entries"
    ADD CONSTRAINT "application_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."application_pass_books"
    ADD CONSTRAINT "application_pass_books_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."applications_legacy"
    ADD CONSTRAINT "applications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."applications"
    ADD CONSTRAINT "applications_pkey1" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."applications_legacy"
    ADD CONSTRAINT "applications_user_book_unique" UNIQUE ("user_id", "book_id");



ALTER TABLE ONLY "archive"."catalog_prices"
    ADD CONSTRAINT "catalog_prices_pkey" PRIMARY KEY ("stripe_price_id");



ALTER TABLE ONLY "archive"."entitlements"
    ADD CONSTRAINT "entitlements_no_overlap" EXCLUDE USING "gist" ("user_id" WITH =, "sku" WITH =, "tstzrange"("start_at", "end_at", '[)'::"text") WITH &&);



ALTER TABLE ONLY "archive"."entitlements"
    ADD CONSTRAINT "entitlements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."entitlements"
    ADD CONSTRAINT "entitlements_user_sku_unique" UNIQUE ("user_id", "sku");



ALTER TABLE ONLY "archive"."gtp_answers"
    ADD CONSTRAINT "gtp_answers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."gtp_attempts"
    ADD CONSTRAINT "gtp_attempts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."gtp_event_cards"
    ADD CONSTRAINT "gtp_event_cards_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."list_items"
    ADD CONSTRAINT "list_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."product_pages"
    ADD CONSTRAINT "product_pages_pkey" PRIMARY KEY ("sku");



ALTER TABLE ONLY "archive"."purchases"
    ADD CONSTRAINT "purchases_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."purchases"
    ADD CONSTRAINT "purchases_stripe_event_id_key" UNIQUE ("stripe_event_id");



ALTER TABLE ONLY "archive"."user_entitlements"
    ADD CONSTRAINT "user_entitlements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."webhook_errors"
    ADD CONSTRAINT "webhook_errors_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "archive"."webhook_logs"
    ADD CONSTRAINT "webhook_logs_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "cpp_private"."alumni_participation"
    ADD CONSTRAINT "alumni_participation_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "cpp_private"."alumni_test_accounts"
    ADD CONSTRAINT "alumni_test_accounts_pkey" PRIMARY KEY ("operator_user_id");



ALTER TABLE ONLY "cpp_private"."alumni_test_accounts"
    ADD CONSTRAINT "alumni_test_accounts_test_user_id_key" UNIQUE ("test_user_id");



ALTER TABLE ONLY "cpp_private"."company_researcher_access"
    ADD CONSTRAINT "company_researcher_access_pkey" PRIMARY KEY ("company_id");



ALTER TABLE ONLY "cpp_private"."live_operator_presence"
    ADD CONSTRAINT "live_operator_presence_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "cpp_private"."message_blocks"
    ADD CONSTRAINT "message_blocks_pkey" PRIMARY KEY ("owner_id", "blocked_id");



ALTER TABLE ONLY "cpp_private"."message_preferences"
    ADD CONSTRAINT "message_preferences_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "cpp_private"."message_threads"
    ADD CONSTRAINT "message_threads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "cpp_private"."message_threads"
    ADD CONSTRAINT "message_threads_user_a_user_b_key" UNIQUE ("user_a", "user_b");



ALTER TABLE ONLY "cpp_private"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "cpp_private"."mode_users"
    ADD CONSTRAINT "mode_users_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."application_entries"
    ADD CONSTRAINT "application_entries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."application_guest_verifications"
    ADD CONSTRAINT "application_guest_verifications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."application_guest_verifications"
    ADD CONSTRAINT "application_guest_verifications_token_hash_key" UNIQUE ("token_hash");



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_entry_id_key" UNIQUE ("entry_id");



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_idempotency_key_key" UNIQUE ("idempotency_key");



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_provider_order_id_key" UNIQUE ("provider_order_id");



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_provider_payment_id_key" UNIQUE ("provider_payment_id");



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_provider_payment_link_id_key" UNIQUE ("provider_payment_link_id");



ALTER TABLE ONLY "public"."applications"
    ADD CONSTRAINT "applications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_items"
    ADD CONSTRAINT "calendar_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_occurrence_events"
    ADD CONSTRAINT "calendar_occurrence_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_occurrences"
    ADD CONSTRAINT "calendar_occurrences_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_occurrences"
    ADD CONSTRAINT "calendar_occurrences_schedule_source_start_unique" UNIQUE ("calendar_schedule_id", "source_starts_at");



ALTER TABLE ONLY "public"."calendar_recurring_bookings"
    ADD CONSTRAINT "calendar_recurring_bookings_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."calendar_schedules"
    ADD CONSTRAINT "calendar_schedules_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."class_b_contracts"
    ADD CONSTRAINT "class_b_contracts_attempt_id_key" UNIQUE ("attempt_id");



ALTER TABLE ONLY "public"."class_b_contracts"
    ADD CONSTRAINT "class_b_contracts_pkey" PRIMARY KEY ("school_id");



ALTER TABLE ONLY "public"."class_b_contracts"
    ADD CONSTRAINT "class_b_contracts_stripe_checkout_session_id_key" UNIQUE ("stripe_checkout_session_id");



ALTER TABLE ONLY "public"."class_b_contracts"
    ADD CONSTRAINT "class_b_contracts_stripe_subscription_id_key" UNIQUE ("stripe_subscription_id");



ALTER TABLE ONLY "public"."class_business_fronts"
    ADD CONSTRAINT "class_business_fronts_pkey" PRIMARY KEY ("school_id");



ALTER TABLE ONLY "public"."class_event_pages"
    ADD CONSTRAINT "class_event_pages_pkey" PRIMARY KEY ("event_id");



ALTER TABLE ONLY "public"."class_feature_plans"
    ADD CONSTRAINT "class_feature_plans_pkey" PRIMARY KEY ("school_id");



ALTER TABLE ONLY "public"."class_onboarding_drafts"
    ADD CONSTRAINT "class_onboarding_drafts_pkey" PRIMARY KEY ("school_id");



ALTER TABLE ONLY "public"."class_schools"
    ADD CONSTRAINT "class_schools_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."class_workshop_attendance"
    ADD CONSTRAINT "class_workshop_attendance_pkey" PRIMARY KEY ("entry_id", "session_at");



ALTER TABLE ONLY "public"."commerce_entitlements"
    ADD CONSTRAINT "commerce_entitlements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."commerce_entitlements"
    ADD CONSTRAINT "commerce_entitlements_user_id_product_id_key" UNIQUE ("user_id", "product_id");



ALTER TABLE ONLY "public"."commerce_platform_fee_ledger"
    ADD CONSTRAINT "commerce_platform_fee_ledger_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."commerce_platform_fee_ledger"
    ADD CONSTRAINT "commerce_platform_fee_ledger_provider_charge_id_key" UNIQUE ("provider_charge_id");



ALTER TABLE ONLY "public"."commerce_products"
    ADD CONSTRAINT "commerce_products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_idempotency_key_key" UNIQUE ("idempotency_key");



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_provider_order_id_key" UNIQUE ("provider_order_id");



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_provider_payment_id_key" UNIQUE ("provider_payment_id");



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_provider_payment_link_id_key" UNIQUE ("provider_payment_link_id");



ALTER TABLE ONLY "public"."commerce_refunds"
    ADD CONSTRAINT "commerce_refunds_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."commerce_refunds"
    ADD CONSTRAINT "commerce_refunds_provider_refund_id_key" UNIQUE ("provider_refund_id");



ALTER TABLE ONLY "public"."commerce_subscription_checkouts"
    ADD CONSTRAINT "commerce_subscription_checkouts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."commerce_subscription_checkouts"
    ADD CONSTRAINT "commerce_subscription_checkouts_provider_order_id_key" UNIQUE ("provider_order_id");



ALTER TABLE ONLY "public"."commerce_subscription_checkouts"
    ADD CONSTRAINT "commerce_subscription_checkouts_provider_payment_link_id_key" UNIQUE ("provider_payment_link_id");



ALTER TABLE ONLY "public"."commerce_subscriptions"
    ADD CONSTRAINT "commerce_subscriptions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."commerce_subscriptions"
    ADD CONSTRAINT "commerce_subscriptions_provider_subscription_id_key" UNIQUE ("provider_subscription_id");



ALTER TABLE ONLY "public"."commerce_work_access"
    ADD CONSTRAINT "commerce_work_access_pkey" PRIMARY KEY ("work_id");



ALTER TABLE ONLY "public"."cpp_alumni_announcements"
    ADD CONSTRAINT "cpp_alumni_announcements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_alumni_participations"
    ADD CONSTRAINT "cpp_alumni_participations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_alumni_participations"
    ADD CONSTRAINT "cpp_alumni_participations_unique" UNIQUE ("user_id", "participation_year", "participation_location");



ALTER TABLE ONLY "public"."cpp_alumni"
    ADD CONSTRAINT "cpp_alumni_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."cpp_alumni_updates"
    ADD CONSTRAINT "cpp_alumni_updates_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_companies"
    ADD CONSTRAINT "cpp_companies_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_companies"
    ADD CONSTRAINT "cpp_companies_slug_key" UNIQUE ("slug");



ALTER TABLE ONLY "public"."cpp_company_consultant_invites"
    ADD CONSTRAINT "cpp_company_consultant_invites_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_company_consultant_invites"
    ADD CONSTRAINT "cpp_company_consultant_invites_token_key" UNIQUE ("token");



ALTER TABLE ONLY "public"."cpp_company_content_blocks"
    ADD CONSTRAINT "cpp_company_content_blocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_company_materials"
    ADD CONSTRAINT "cpp_company_materials_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_company_members"
    ADD CONSTRAINT "cpp_company_members_pkey" PRIMARY KEY ("company_id", "user_id");



ALTER TABLE ONLY "public"."cpp_company_page_sections"
    ADD CONSTRAINT "cpp_company_page_sections_pkey" PRIMARY KEY ("company_id", "section_key");



ALTER TABLE ONLY "public"."cpp_company_position_research_fields"
    ADD CONSTRAINT "cpp_company_position_research_fields_pkey" PRIMARY KEY ("position_id", "research_field_id");



ALTER TABLE ONLY "public"."cpp_company_positions"
    ADD CONSTRAINT "cpp_company_positions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_company_recruitment_fields"
    ADD CONSTRAINT "cpp_company_recruitment_fields_pkey" PRIMARY KEY ("recruitment_id", "research_field_id");



ALTER TABLE ONLY "public"."cpp_company_recruitment_keywords"
    ADD CONSTRAINT "cpp_company_recruitment_keywords_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_company_recruitments"
    ADD CONSTRAINT "cpp_company_recruitments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_company_registration_invites"
    ADD CONSTRAINT "cpp_company_registration_invites_code_hash_key" UNIQUE ("code_hash");



ALTER TABLE ONLY "public"."cpp_company_registration_invites"
    ADD CONSTRAINT "cpp_company_registration_invites_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_consultant_active_company"
    ADD CONSTRAINT "cpp_consultant_active_company_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."cpp_live_call_notes"
    ADD CONSTRAINT "cpp_live_call_notes_pkey" PRIMARY KEY ("call_id", "user_id");



ALTER TABLE ONLY "public"."cpp_live_event_attendees"
    ADD CONSTRAINT "cpp_live_event_attendees_pkey" PRIMARY KEY ("event_id", "user_id");



ALTER TABLE ONLY "public"."cpp_live_event_calls"
    ADD CONSTRAINT "cpp_live_event_calls_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_live_event_messages"
    ADD CONSTRAINT "cpp_live_event_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_live_events"
    ADD CONSTRAINT "cpp_live_events_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_matching_test_assignments"
    ADD CONSTRAINT "cpp_matching_test_assignments_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."cpp_private_contacts"
    ADD CONSTRAINT "cpp_private_contacts_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."cpp_profile_history"
    ADD CONSTRAINT "cpp_profile_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_profile_keywords"
    ADD CONSTRAINT "cpp_profile_keywords_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_profile_research_fields"
    ADD CONSTRAINT "cpp_profile_research_fields_pkey" PRIMARY KEY ("user_id", "research_field_id");



ALTER TABLE ONLY "public"."cpp_profiles"
    ADD CONSTRAINT "cpp_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."cpp_publications"
    ADD CONSTRAINT "cpp_publications_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_research_fields"
    ADD CONSTRAINT "cpp_research_fields_major_name_ja_minor_name_ja_key" UNIQUE ("major_name_ja", "minor_name_ja");



ALTER TABLE ONLY "public"."cpp_research_fields"
    ADD CONSTRAINT "cpp_research_fields_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_research_fields"
    ADD CONSTRAINT "cpp_research_fields_source_source_key_key" UNIQUE ("source", "source_key");



ALTER TABLE ONLY "public"."cpp_research_summaries"
    ADD CONSTRAINT "cpp_research_summaries_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_research_summaries"
    ADD CONSTRAINT "cpp_research_summaries_user_id_slot_key" UNIQUE ("user_id", "slot") DEFERRABLE INITIALLY DEFERRED;



ALTER TABLE ONLY "public"."cpp_researcher_announcements"
    ADD CONSTRAINT "cpp_researcher_announcements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."cpp_staff_users"
    ADD CONSTRAINT "cpp_staff_users_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."form_submissions"
    ADD CONSTRAINT "form_submissions_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."forms"
    ADD CONSTRAINT "forms_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."live_member_preferences"
    ADD CONSTRAINT "live_member_preferences_pkey" PRIMARY KEY ("membership_id", "user_id");



ALTER TABLE ONLY "public"."live_open_talk_queue"
    ADD CONSTRAINT "live_open_talk_queue_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."live_room_members"
    ADD CONSTRAINT "live_room_members_pkey" PRIMARY KEY ("room_id", "user_id");



ALTER TABLE ONLY "public"."live_room_messages"
    ADD CONSTRAINT "live_room_messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."live_rooms"
    ADD CONSTRAINT "live_rooms_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."matching_conversation_requests"
    ADD CONSTRAINT "matching_conversation_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."membership_join_requests"
    ADD CONSTRAINT "membership_join_requests_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."membership_members"
    ADD CONSTRAINT "membership_members_pkey" PRIMARY KEY ("membership_id", "user_id");



ALTER TABLE ONLY "public"."membership_organizations"
    ADD CONSTRAINT "membership_organizations_id_membership_key" UNIQUE ("id", "membership_id");



ALTER TABLE ONLY "public"."membership_organizations"
    ADD CONSTRAINT "membership_organizations_membership_key_key" UNIQUE ("membership_id", "organization_key");



ALTER TABLE ONLY "public"."membership_organizations"
    ADD CONSTRAINT "membership_organizations_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."membership_recruitments"
    ADD CONSTRAINT "membership_recruitments_membership_id_book_id_key" UNIQUE ("membership_id", "book_id");



ALTER TABLE ONLY "public"."membership_recruitments"
    ADD CONSTRAINT "membership_recruitments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."membership_works"
    ADD CONSTRAINT "membership_works_pkey" PRIMARY KEY ("membership_id", "book_id");



ALTER TABLE ONLY "public"."memberships"
    ADD CONSTRAINT "memberships_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."message_thread_contexts"
    ADD CONSTRAINT "message_thread_contexts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."message_thread_contexts"
    ADD CONSTRAINT "message_thread_contexts_unique_source" UNIQUE ("thread_id", "context_type", "context_id");



ALTER TABLE ONLY "public"."message_threads"
    ADD CONSTRAINT "message_threads_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."message_threads"
    ADD CONSTRAINT "message_threads_unique_pair" UNIQUE ("user_a_id", "user_b_id");



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_announcement_states"
    ADD CONSTRAINT "parari_announcement_states_pkey" PRIMARY KEY ("announcement_id", "user_id");



ALTER TABLE ONLY "public"."parari_announcements"
    ADD CONSTRAINT "parari_announcements_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_author_follows"
    ADD CONSTRAINT "parari_author_follows_pkey" PRIMARY KEY ("follower_user_id", "author_user_id");



ALTER TABLE ONLY "public"."parari_books"
    ADD CONSTRAINT "parari_books_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_english_dictionary_history"
    ADD CONSTRAINT "parari_english_dictionary_history_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_english_dictionary"
    ADD CONSTRAINT "parari_english_dictionary_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_library_categories"
    ADD CONSTRAINT "parari_library_categories_id_user_id_key" UNIQUE ("id", "user_id");



ALTER TABLE ONLY "public"."parari_library_categories"
    ADD CONSTRAINT "parari_library_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_library_categories"
    ADD CONSTRAINT "parari_library_categories_user_id_name_key" UNIQUE ("user_id", "name");



ALTER TABLE ONLY "public"."parari_library_category_items"
    ADD CONSTRAINT "parari_library_category_items_pkey" PRIMARY KEY ("category_id", "target_kind", "target_id");



ALTER TABLE ONLY "public"."parari_reading_states"
    ADD CONSTRAINT "parari_reading_states_pkey" PRIMARY KEY ("user_id", "work_id");



ALTER TABLE ONLY "public"."parari_social_profiles"
    ADD CONSTRAINT "parari_social_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."parari_staff_users"
    ADD CONSTRAINT "parari_staff_users_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."parari_superusers"
    ADD CONSTRAINT "parari_superusers_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."parari_work_categories"
    ADD CONSTRAINT "parari_work_categories_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_work_category_links"
    ADD CONSTRAINT "parari_work_category_links_pkey" PRIMARY KEY ("work_id", "category_id");



ALTER TABLE ONLY "public"."parari_work_collaborators"
    ADD CONSTRAINT "parari_work_collaborators_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."parari_work_collaborators"
    ADD CONSTRAINT "parari_work_collaborators_work_user_key" UNIQUE ("work_id", "user_id");



ALTER TABLE ONLY "public"."parari_work_edit_locks"
    ADD CONSTRAINT "parari_work_edit_locks_pkey" PRIMARY KEY ("work_id");



ALTER TABLE ONLY "public"."parari_work_stars"
    ADD CONSTRAINT "parari_work_stars_pkey" PRIMARY KEY ("user_id", "work_id");



ALTER TABLE ONLY "public"."profile_links"
    ADD CONSTRAINT "profile_links_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_stripe_customer_id_key" UNIQUE ("stripe_customer_id");



ALTER TABLE ONLY "public"."school_admission_applications"
    ADD CONSTRAINT "school_admission_applications_pkey" PRIMARY KEY ("application_id");



ALTER TABLE ONLY "public"."school_admission_applications"
    ADD CONSTRAINT "school_admission_applications_school_id_key" UNIQUE ("school_id");



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_invite_token_key" UNIQUE ("invite_token");



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_learner_token_key" UNIQUE ("learner_token");



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_registration_token_key" UNIQUE ("registration_token");



ALTER TABLE ONLY "public"."school_admission_settings"
    ADD CONSTRAINT "school_admission_settings_pkey" PRIMARY KEY ("school_id");



ALTER TABLE ONLY "public"."school_attendance"
    ADD CONSTRAINT "school_attendance_pkey" PRIMARY KEY ("school_id", "class_id", "lesson_date", "enrollment_id");



ALTER TABLE ONLY "public"."school_class_assignments"
    ADD CONSTRAINT "school_class_assignments_pkey" PRIMARY KEY ("school_id", "enrollment_id", "class_id");



ALTER TABLE ONLY "public"."school_class_makeups"
    ADD CONSTRAINT "school_class_makeups_enrollment_id_source_class_id_missed_o_key" UNIQUE ("enrollment_id", "source_class_id", "missed_on");



ALTER TABLE ONLY "public"."school_class_makeups"
    ADD CONSTRAINT "school_class_makeups_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_class_monthly_schedules"
    ADD CONSTRAINT "school_class_monthly_schedules_pkey" PRIMARY KEY ("class_id", "month");



ALTER TABLE ONLY "public"."school_class_product_designs"
    ADD CONSTRAINT "school_class_product_designs_pkey" PRIMARY KEY ("school_id");



ALTER TABLE ONLY "public"."school_class_products"
    ADD CONSTRAINT "school_class_products_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_class_products"
    ADD CONSTRAINT "school_class_products_school_id_id_key" UNIQUE ("school_id", "id");



ALTER TABLE ONLY "public"."school_class_surcharge_receipts"
    ADD CONSTRAINT "school_class_surcharge_receipts_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_class_visit_reservations"
    ADD CONSTRAINT "school_class_visit_reservations_makeup_id_key" UNIQUE ("makeup_id");



ALTER TABLE ONLY "public"."school_class_visit_reservations"
    ADD CONSTRAINT "school_class_visit_reservations_pkey" PRIMARY KEY ("enrollment_id", "class_id", "visit_on");



ALTER TABLE ONLY "public"."school_classes"
    ADD CONSTRAINT "school_classes_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_classes"
    ADD CONSTRAINT "school_classes_school_id_id_key" UNIQUE ("school_id", "id");



ALTER TABLE ONLY "public"."school_enrollments"
    ADD CONSTRAINT "school_enrollments_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_enrollments"
    ADD CONSTRAINT "school_enrollments_school_id_id_key" UNIQUE ("school_id", "id");



ALTER TABLE ONLY "public"."school_enrollments"
    ADD CONSTRAINT "school_enrollments_school_id_user_id_key" UNIQUE ("school_id", "user_id");



ALTER TABLE ONLY "public"."school_recruitment_blocks"
    ADD CONSTRAINT "school_recruitment_blocks_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_recruitment_offers"
    ADD CONSTRAINT "school_recruitment_offers_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_recruitment_offers"
    ADD CONSTRAINT "school_recruitment_offers_school_id_id_key" UNIQUE ("school_id", "id");



ALTER TABLE ONLY "public"."school_recruitment"
    ADD CONSTRAINT "school_recruitment_pkey" PRIMARY KEY ("school_id");



ALTER TABLE ONLY "public"."school_recruitment"
    ADD CONSTRAINT "school_recruitment_public_id_key" UNIQUE ("public_id");



ALTER TABLE ONLY "public"."school_recruitment_slots"
    ADD CONSTRAINT "school_recruitment_slots_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."school_recruitment_slots"
    ADD CONSTRAINT "school_recruitment_slots_school_id_id_key" UNIQUE ("school_id", "id");



ALTER TABLE ONLY "public"."seller_disclosures"
    ADD CONSTRAINT "seller_disclosures_pkey" PRIMARY KEY ("owner_user_id");



ALTER TABLE ONLY "public"."square_connections"
    ADD CONSTRAINT "square_connections_merchant_id_key" UNIQUE ("merchant_id");



ALTER TABLE ONLY "public"."square_connections"
    ADD CONSTRAINT "square_connections_pkey" PRIMARY KEY ("owner_user_id", "environment");



ALTER TABLE ONLY "public"."square_oauth_states"
    ADD CONSTRAINT "square_oauth_states_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."square_oauth_states"
    ADD CONSTRAINT "square_oauth_states_state_hash_key" UNIQUE ("state_hash");



ALTER TABLE ONLY "public"."square_webhook_events"
    ADD CONSTRAINT "square_webhook_events_pkey" PRIMARY KEY ("event_id");



ALTER TABLE ONLY "public"."user_billing"
    ADD CONSTRAINT "user_billing_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."user_billing"
    ADD CONSTRAINT "user_billing_stripe_customer_id_key" UNIQUE ("stripe_customer_id");



ALTER TABLE ONLY "public"."user_billing"
    ADD CONSTRAINT "user_billing_stripe_subscription_id_key" UNIQUE ("stripe_subscription_id");



ALTER TABLE ONLY "public"."user_bookshelf"
    ADD CONSTRAINT "user_bookshelf_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_private_profiles"
    ADD CONSTRAINT "user_private_profiles_pkey" PRIMARY KEY ("user_id");



ALTER TABLE ONLY "public"."user_shelf_items"
    ADD CONSTRAINT "user_shelf_items_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_shelves"
    ADD CONSTRAINT "user_shelves_pkey" PRIMARY KEY ("id");



ALTER TABLE ONLY "public"."user_workspace_preferences"
    ADD CONSTRAINT "user_workspace_preferences_pkey" PRIMARY KEY ("user_id");



CREATE INDEX "application_entries_applicant_user_id_idx" ON "archive"."application_entries" USING "btree" ("applicant_user_id");



CREATE INDEX "application_entries_application_id_idx" ON "archive"."application_entries" USING "btree" ("application_id");



CREATE UNIQUE INDEX "application_entries_unique_email_per_application_idx" ON "archive"."application_entries" USING "btree" ("application_id", "applicant_email");



CREATE INDEX "application_pass_books_application_id_idx" ON "archive"."application_pass_books" USING "btree" ("application_id");



CREATE UNIQUE INDEX "application_pass_books_application_unique_idx" ON "archive"."application_pass_books" USING "btree" ("application_id");



CREATE UNIQUE INDEX "application_pass_books_book_unique_idx" ON "archive"."application_pass_books" USING "btree" ("book_id");



CREATE INDEX "applications_book_id_idx" ON "archive"."applications_legacy" USING "btree" ("book_id");



CREATE INDEX "applications_book_id_status_idx" ON "archive"."applications_legacy" USING "btree" ("book_id", "status");



CREATE INDEX "applications_owner_user_id_idx" ON "archive"."applications" USING "btree" ("owner_user_id");



CREATE INDEX "applications_status_idx" ON "archive"."applications" USING "btree" ("status");



CREATE INDEX "applications_user_id_idx" ON "archive"."applications_legacy" USING "btree" ("user_id");



CREATE UNIQUE INDEX "gtp_answers_attempt_panel_uidx" ON "archive"."gtp_answers" USING "btree" ("attempt_id", "panel_id");



CREATE UNIQUE INDEX "gtp_event_cards_user_session_list_card" ON "archive"."gtp_event_cards" USING "btree" ("user_id", "session_id", "list_id", "card_key") WHERE ("deleted_at" IS NULL);



CREATE INDEX "idx_list_items_key" ON "archive"."list_items" USING "btree" ("list_key");



CREATE INDEX "idx_list_items_user_key" ON "archive"."list_items" USING "btree" ("user_id", "list_key");



CREATE UNIQUE INDEX "user_entitlements_unique" ON "archive"."user_entitlements" USING "btree" ("user_id", "entitlement_key");



CREATE INDEX "user_entitlements_user_id_idx" ON "archive"."user_entitlements" USING "btree" ("user_id");



CREATE INDEX "message_threads_a_updated" ON "cpp_private"."message_threads" USING "btree" ("user_a", "updated_at" DESC);



CREATE INDEX "message_threads_b_updated" ON "cpp_private"."message_threads" USING "btree" ("user_b", "updated_at" DESC);



CREATE INDEX "messages_thread_id" ON "cpp_private"."messages" USING "btree" ("thread_id", "id" DESC);



CREATE INDEX "application_entries_application_idx" ON "public"."application_entries" USING "btree" ("application_id", "created_at" DESC);



CREATE UNIQUE INDEX "application_entries_booking_user_unique_idx" ON "public"."application_entries" USING "btree" ("calendar_occurrence_id", "user_id") WHERE (("calendar_occurrence_id" IS NOT NULL) AND ("user_id" IS NOT NULL) AND ("status" = ANY (ARRAY['submitted'::"text", 'confirmed'::"text", 'rejected'::"text"])));



CREATE UNIQUE INDEX "application_entries_cancellation_token_key" ON "public"."application_entries" USING "btree" ("cancellation_token");



CREATE INDEX "application_entries_checked_in_at_idx" ON "public"."application_entries" USING "btree" ("checked_in_at") WHERE ("checked_in_at" IS NOT NULL);



CREATE UNIQUE INDEX "application_entries_class_event_staff_enrollment_uidx" ON "public"."application_entries" USING "btree" ("application_id", (("application_snapshot" ->> 'class_event_enrollment'::"text"))) WHERE (("application_snapshot" ? 'class_event_enrollment'::"text") AND ("status" = ANY (ARRAY['submitted'::"text", 'confirmed'::"text"])));



CREATE UNIQUE INDEX "application_entries_guest_application_email_unique_idx" ON "public"."application_entries" USING "btree" ("application_id", "lower"("btrim"("applicant_email"))) WHERE (("calendar_occurrence_id" IS NULL) AND ("user_id" IS NULL) AND ("applicant_email" IS NOT NULL) AND ("status" = ANY (ARRAY['submitted'::"text", 'confirmed'::"text", 'rejected'::"text"])));



CREATE UNIQUE INDEX "application_entries_guest_occurrence_email_unique_idx" ON "public"."application_entries" USING "btree" ("calendar_occurrence_id", "lower"("btrim"("applicant_email"))) WHERE (("calendar_occurrence_id" IS NOT NULL) AND ("user_id" IS NULL) AND ("applicant_email" IS NOT NULL) AND ("status" = ANY (ARRAY['submitted'::"text", 'confirmed'::"text", 'rejected'::"text"])));



CREATE INDEX "application_entries_occurrence_id_idx" ON "public"."application_entries" USING "btree" ("calendar_occurrence_id");



CREATE UNIQUE INDEX "application_entries_pass_code_unique_idx" ON "public"."application_entries" USING "btree" ("pass_code");



CREATE INDEX "application_entries_payment_hold_expiry_idx" ON "public"."application_entries" USING "btree" ("payment_hold_expires_at") WHERE (("status" = 'submitted'::"text") AND ("payment_hold_expires_at" IS NOT NULL));



CREATE INDEX "application_entries_recurring_booking_idx" ON "public"."application_entries" USING "btree" ("calendar_recurring_booking_id") WHERE ("calendar_recurring_booking_id" IS NOT NULL);



CREATE INDEX "application_entries_status_idx" ON "public"."application_entries" USING "btree" ("status");



CREATE INDEX "application_entries_user_id_idx" ON "public"."application_entries" USING "btree" ("user_id");



CREATE INDEX "application_guest_verifications_expiry_idx" ON "public"."application_guest_verifications" USING "btree" ("expires_at");



CREATE INDEX "application_guest_verifications_lookup_idx" ON "public"."application_guest_verifications" USING "btree" ("application_id", "applicant_email", "calendar_occurrence_id", "created_at" DESC);



CREATE INDEX "application_payments_owner_idx" ON "public"."application_payments" USING "btree" ("owner_user_id", "created_at" DESC);



CREATE UNIQUE INDEX "applications_calendar_item_unique_idx" ON "public"."applications" USING "btree" ("calendar_item_id") WHERE ("origin" = 'calendar'::"text");



CREATE INDEX "applications_class_event_school_idx" ON "public"."applications" USING "btree" ("class_event_school_id") WHERE ("class_event_school_id" IS NOT NULL);



CREATE INDEX "applications_form_id_idx" ON "public"."applications" USING "btree" ("form_id");



CREATE INDEX "applications_origin_idx" ON "public"."applications" USING "btree" ("origin");



CREATE INDEX "applications_owner_status_idx" ON "public"."applications" USING "btree" ("owner_user_id", "status");



CREATE INDEX "applications_owner_user_id_idx" ON "public"."applications" USING "btree" ("owner_user_id");



CREATE INDEX "applications_type_idx" ON "public"."applications" USING "btree" ("application_type");



CREATE INDEX "calendar_items_owner_user_id_idx" ON "public"."calendar_items" USING "btree" ("owner_user_id");



CREATE INDEX "calendar_occurrence_events_occurrence_created_idx" ON "public"."calendar_occurrence_events" USING "btree" ("calendar_occurrence_id", "created_at");



CREATE INDEX "calendar_occurrences_item_id_idx" ON "public"."calendar_occurrences" USING "btree" ("calendar_item_id");



CREATE INDEX "calendar_occurrences_starts_at_idx" ON "public"."calendar_occurrences" USING "btree" ("starts_at");



CREATE UNIQUE INDEX "calendar_recurring_bookings_active_unique" ON "public"."calendar_recurring_bookings" USING "btree" ("application_id", "calendar_schedule_id", "user_id") WHERE ("status" = 'active'::"text");



CREATE INDEX "calendar_recurring_bookings_end_on_idx" ON "public"."calendar_recurring_bookings" USING "btree" ("end_on") WHERE (("status" = 'active'::"text") AND ("end_on" IS NOT NULL));



CREATE INDEX "calendar_recurring_bookings_remind_on_idx" ON "public"."calendar_recurring_bookings" USING "btree" ("remind_on") WHERE (("status" = 'active'::"text") AND ("remind_on" IS NOT NULL));



CREATE INDEX "calendar_recurring_bookings_schedule_active_idx" ON "public"."calendar_recurring_bookings" USING "btree" ("calendar_schedule_id", "status");



CREATE INDEX "calendar_recurring_bookings_user_idx" ON "public"."calendar_recurring_bookings" USING "btree" ("user_id", "status");



CREATE INDEX "calendar_schedules_item_id_idx" ON "public"."calendar_schedules" USING "btree" ("calendar_item_id");



CREATE INDEX "class_event_pages_work_idx" ON "public"."class_event_pages" USING "btree" ("work_id");



CREATE INDEX "class_onboarding_drafts_owner_idx" ON "public"."class_onboarding_drafts" USING "btree" ("owner_user_id");



CREATE INDEX "class_schools_owner_idx" ON "public"."class_schools" USING "btree" ("owner_user_id", "tier");



CREATE INDEX "commerce_entitlements_work_user_idx" ON "public"."commerce_entitlements" USING "btree" ("work_id", "user_id") WHERE ("work_id" IS NOT NULL);



CREATE INDEX "commerce_platform_fee_ledger_owner_month_idx" ON "public"."commerce_platform_fee_ledger" USING "btree" ("owner_user_id", "billing_month", "status");



CREATE UNIQUE INDEX "commerce_products_active_work_interval_idx" ON "public"."commerce_products" USING "btree" ("work_id", "billing_interval") WHERE (("work_id" IS NOT NULL) AND ("active" = true));



CREATE INDEX "commerce_products_owner_idx" ON "public"."commerce_products" USING "btree" ("owner_user_id", "created_at" DESC);



CREATE UNIQUE INDEX "commerce_products_square_plan_variation_uidx" ON "public"."commerce_products" USING "btree" ("square_plan_variation_id") WHERE ("square_plan_variation_id" IS NOT NULL);



CREATE INDEX "commerce_purchases_buyer_idx" ON "public"."commerce_purchases" USING "btree" ("buyer_user_id", "created_at" DESC);



CREATE INDEX "commerce_purchases_owner_idx" ON "public"."commerce_purchases" USING "btree" ("owner_user_id", "created_at" DESC);



CREATE INDEX "commerce_refunds_purchase_idx" ON "public"."commerce_refunds" USING "btree" ("purchase_id", "created_at" DESC);



CREATE INDEX "commerce_subscription_checkouts_buyer_idx" ON "public"."commerce_subscription_checkouts" USING "btree" ("buyer_user_id", "created_at" DESC);



CREATE INDEX "commerce_subscription_checkouts_product_email_idx" ON "public"."commerce_subscription_checkouts" USING "btree" ("product_id", "lower"("buyer_email"), "created_at" DESC) WHERE ("buyer_email" IS NOT NULL);



CREATE INDEX "commerce_subscription_reader_idx" ON "public"."commerce_subscriptions" USING "btree" ("buyer_user_id", "product_id", "access_until");



CREATE INDEX "commerce_subscriptions_buyer_idx" ON "public"."commerce_subscriptions" USING "btree" ("buyer_user_id", "created_at" DESC);



CREATE INDEX "commerce_subscriptions_owner_idx" ON "public"."commerce_subscriptions" USING "btree" ("owner_user_id", "created_at" DESC);



CREATE INDEX "commerce_subscriptions_owner_status_idx" ON "public"."commerce_subscriptions" USING "btree" ("owner_user_id", "status", "created_at" DESC);



CREATE INDEX "commerce_work_access_once_idx" ON "public"."commerce_work_access" USING "btree" ("one_time_product_id");



CREATE INDEX "commerce_work_access_owner_idx" ON "public"."commerce_work_access" USING "btree" ("owner_user_id");



CREATE INDEX "commerce_work_access_subscription_idx" ON "public"."commerce_work_access" USING "btree" ("subscription_product_id");



CREATE INDEX "cpp_alumni_announcements_creator_idx" ON "public"."cpp_alumni_announcements" USING "btree" ("created_by");



CREATE INDEX "cpp_alumni_announcements_feed_idx" ON "public"."cpp_alumni_announcements" USING "btree" ("status", "is_important" DESC, "published_at" DESC, "id" DESC);



CREATE INDEX "cpp_alumni_created_at_idx" ON "public"."cpp_alumni" USING "btree" ("created_at");



CREATE INDEX "cpp_alumni_participations_user_sort_idx" ON "public"."cpp_alumni_participations" USING "btree" ("user_id", "sort_order", "created_at");



CREATE INDEX "cpp_alumni_updates_author_idx" ON "public"."cpp_alumni_updates" USING "btree" ("user_id", "created_at" DESC, "id" DESC);



CREATE INDEX "cpp_alumni_updates_feed_idx" ON "public"."cpp_alumni_updates" USING "btree" ("created_at" DESC, "id" DESC);



CREATE INDEX "cpp_alumni_updates_hidden_by_idx" ON "public"."cpp_alumni_updates" USING "btree" ("hidden_by") WHERE ("hidden_by" IS NOT NULL);



CREATE INDEX "cpp_company_consultant_invites_company_idx" ON "public"."cpp_company_consultant_invites" USING "btree" ("company_id", "created_at" DESC);



CREATE INDEX "cpp_company_content_blocks_company_sort_idx" ON "public"."cpp_company_content_blocks" USING "btree" ("company_id", "sort_order", "created_at");



CREATE INDEX "cpp_company_materials_company_sort_idx" ON "public"."cpp_company_materials" USING "btree" ("company_id", "sort_order", "created_at");



CREATE INDEX "cpp_company_members_user_id_idx" ON "public"."cpp_company_members" USING "btree" ("user_id");



CREATE INDEX "cpp_company_positions_company_sort_idx" ON "public"."cpp_company_positions" USING "btree" ("company_id", "sort_order", "created_at");



CREATE INDEX "cpp_company_recruitment_keywords_recruitment_id_idx" ON "public"."cpp_company_recruitment_keywords" USING "btree" ("recruitment_id", "sort_order");



CREATE INDEX "cpp_company_recruitments_company_id_idx" ON "public"."cpp_company_recruitments" USING "btree" ("company_id", "sort_order", "created_at");



CREATE INDEX "cpp_company_recruitments_position_idx" ON "public"."cpp_company_recruitments" USING "btree" ("position_id");



CREATE INDEX "cpp_company_registration_invites_created_at_idx" ON "public"."cpp_company_registration_invites" USING "btree" ("created_at" DESC);



CREATE INDEX "cpp_company_registration_invites_expires_at_idx" ON "public"."cpp_company_registration_invites" USING "btree" ("expires_at");



CREATE INDEX "cpp_live_calls_participants_idx" ON "public"."cpp_live_event_calls" USING "btree" ("event_id", "status", "created_at" DESC);



CREATE INDEX "cpp_live_event_msgs_idx" ON "public"."cpp_live_event_messages" USING "btree" ("call_id", "created_at", "id");



CREATE INDEX "cpp_live_events_dates_idx" ON "public"."cpp_live_events" USING "btree" ("starts_at") WHERE ("status" = 'scheduled'::"text");



CREATE INDEX "cpp_profile_history_user_kind_event_date_idx" ON "public"."cpp_profile_history" USING "btree" ("user_id", "kind", "event_date", "sort_order");



CREATE INDEX "cpp_profile_history_user_kind_sort_idx" ON "public"."cpp_profile_history" USING "btree" ("user_id", "kind", "sort_order");



CREATE UNIQUE INDEX "cpp_profile_keywords_user_keyword_ci_uq" ON "public"."cpp_profile_keywords" USING "btree" ("user_id", "lower"("btrim"("keyword")));



CREATE INDEX "cpp_profile_research_fields_field_idx" ON "public"."cpp_profile_research_fields" USING "btree" ("research_field_id", "user_id");



CREATE INDEX "cpp_profiles_affiliation_idx" ON "public"."cpp_profiles" USING "btree" ("affiliation");



CREATE INDEX "cpp_profiles_visibility_idx" ON "public"."cpp_profiles" USING "btree" ("visibility");



CREATE INDEX "cpp_publications_user_sort_idx" ON "public"."cpp_publications" USING "btree" ("user_id", "sort_order");



CREATE INDEX "cpp_publications_year_idx" ON "public"."cpp_publications" USING "btree" ("publication_year");



CREATE INDEX "cpp_research_evidence_queue_idx" ON "public"."cpp_profiles" USING "btree" ("research_evidence_deferred", "research_evidence_updated_at");



CREATE INDEX "cpp_research_summaries_user_slot_idx" ON "public"."cpp_research_summaries" USING "btree" ("user_id", "slot");



CREATE INDEX "cpp_researcher_announcements_creator_idx" ON "public"."cpp_researcher_announcements" USING "btree" ("created_by");



CREATE INDEX "cpp_researcher_announcements_feed_idx" ON "public"."cpp_researcher_announcements" USING "btree" ("status", "is_important" DESC, "published_at" DESC, "created_at" DESC, "id" DESC);



CREATE INDEX "form_submissions_form_id_idx" ON "public"."form_submissions" USING "btree" ("form_id");



CREATE INDEX "form_submissions_form_submitted_at_idx" ON "public"."form_submissions" USING "btree" ("form_id", "submitted_at" DESC);



CREATE INDEX "form_submissions_user_id_idx" ON "public"."form_submissions" USING "btree" ("user_id");



CREATE INDEX "forms_owner_user_id_idx" ON "public"."forms" USING "btree" ("owner_user_id");



CREATE INDEX "live_open_talk_queue_host_waiting" ON "public"."live_open_talk_queue" USING "btree" ("membership_id", "host_user_id", "created_at") WHERE ("status" = 'waiting'::"text");



CREATE UNIQUE INDEX "live_open_talk_queue_one_waiting" ON "public"."live_open_talk_queue" USING "btree" ("membership_id", "host_user_id", "requester_user_id") WHERE ("status" = 'waiting'::"text");



CREATE UNIQUE INDEX "live_person_queue_one_active" ON "public"."live_open_talk_queue" USING "btree" ("membership_id", "host_user_id", "requester_user_id") WHERE ("status" = ANY (ARRAY['waiting'::"text", 'waitlist'::"text"]));



CREATE UNIQUE INDEX "live_person_queue_one_active_per_requester" ON "public"."live_open_talk_queue" USING "btree" ("membership_id", "requester_user_id") WHERE ("status" = ANY (ARRAY['waiting'::"text", 'waitlist'::"text"]));



CREATE INDEX "live_room_members_user_status" ON "public"."live_room_members" USING "btree" ("user_id", "status");



CREATE INDEX "live_room_messages_room_created" ON "public"."live_room_messages" USING "btree" ("room_id", "created_at", "id");



CREATE UNIQUE INDEX "matching_conversation_requests_pending_direction_unique" ON "public"."matching_conversation_requests" USING "btree" ("membership_id", "requester_user_id", "target_user_id") WHERE ("status" = 'pending'::"text");



CREATE INDEX "matching_conversation_requests_requester_idx" ON "public"."matching_conversation_requests" USING "btree" ("requester_user_id", "created_at" DESC);



CREATE INDEX "matching_conversation_requests_target_idx" ON "public"."matching_conversation_requests" USING "btree" ("target_user_id", "created_at" DESC);



CREATE INDEX "membership_join_requests_email_idx" ON "public"."membership_join_requests" USING "btree" ("email");



CREATE INDEX "membership_join_requests_recruitment_id_idx" ON "public"."membership_join_requests" USING "btree" ("recruitment_id");



CREATE INDEX "membership_members_organization_idx" ON "public"."membership_members" USING "btree" ("membership_id", "organization_id");



CREATE INDEX "membership_members_status_idx" ON "public"."membership_members" USING "btree" ("membership_id", "status");



CREATE INDEX "membership_members_user_id_idx" ON "public"."membership_members" USING "btree" ("user_id");



CREATE INDEX "membership_members_view_organization_idx" ON "public"."membership_members" USING "btree" ("membership_id", "view_organization_id");



CREATE INDEX "membership_organizations_membership_idx" ON "public"."membership_organizations" USING "btree" ("membership_id");



CREATE INDEX "membership_organizations_parent_idx" ON "public"."membership_organizations" USING "btree" ("parent_organization_id");



CREATE INDEX "membership_recruitments_book_id_idx" ON "public"."membership_recruitments" USING "btree" ("book_id");



CREATE INDEX "membership_recruitments_membership_id_idx" ON "public"."membership_recruitments" USING "btree" ("membership_id");



CREATE INDEX "membership_works_book_id_idx" ON "public"."membership_works" USING "btree" ("book_id");



CREATE INDEX "membership_works_organization_idx" ON "public"."membership_works" USING "btree" ("membership_id", "organization_id");



CREATE INDEX "memberships_owner_user_id_idx" ON "public"."memberships" USING "btree" ("owner_user_id");



CREATE INDEX "message_thread_contexts_source_idx" ON "public"."message_thread_contexts" USING "btree" ("context_type", "context_id");



CREATE INDEX "message_thread_contexts_thread_status_idx" ON "public"."message_thread_contexts" USING "btree" ("thread_id", "status");



CREATE INDEX "message_threads_user_a_idx" ON "public"."message_threads" USING "btree" ("user_a_id", "last_message_at" DESC NULLS LAST);



CREATE INDEX "message_threads_user_b_idx" ON "public"."message_threads" USING "btree" ("user_b_id", "last_message_at" DESC NULLS LAST);



CREATE INDEX "messages_thread_created_idx" ON "public"."messages" USING "btree" ("thread_id", "created_at", "id");



CREATE INDEX "parari_author_follows_author_idx" ON "public"."parari_author_follows" USING "btree" ("author_user_id");



CREATE INDEX "parari_books_owner_active_idx" ON "public"."parari_books" USING "btree" ("owner") WHERE (COALESCE("is_deleted", false) = false);



CREATE INDEX "parari_books_owner_active_public_idx" ON "public"."parari_books" USING "btree" ("owner") WHERE ((COALESCE("is_deleted", false) = false) AND (("visibility" = 'public'::"text") OR (COALESCE("is_public", false) = true)));



CREATE UNIQUE INDEX "parari_books_owner_create_request_id_uidx" ON "public"."parari_books" USING "btree" ("owner", "create_request_id") WHERE ("create_request_id" IS NOT NULL);



CREATE UNIQUE INDEX "parari_books_owner_custom_slug_key" ON "public"."parari_books" USING "btree" ("owner", "custom_slug") WHERE ("custom_slug" IS NOT NULL);



CREATE INDEX "parari_books_owner_idx" ON "public"."parari_books" USING "btree" ("owner");



CREATE UNIQUE INDEX "parari_books_owner_slug_key" ON "public"."parari_books" USING "btree" ("owner", "slug") WHERE ("slug" IS NOT NULL);



CREATE UNIQUE INDEX "parari_books_owner_stable_slug_key" ON "public"."parari_books" USING "btree" ("owner", "stable_slug");



CREATE INDEX "parari_books_public_idx" ON "public"."parari_books" USING "btree" ("is_public");



CREATE INDEX "parari_english_dictionary_eiken_idx" ON "public"."parari_english_dictionary" USING "btree" ("eiken_level") WHERE ("active" = true);



CREATE INDEX "parari_english_dictionary_history_entry_idx" ON "public"."parari_english_dictionary_history" USING "btree" ("dictionary_entry_id", "changed_at" DESC);



CREATE UNIQUE INDEX "parari_english_dictionary_identity_idx" ON "public"."parari_english_dictionary" USING "btree" ("normalized_word", "lower"("lemma"), "pos", "form_type", "sense_id");



CREATE INDEX "parari_english_dictionary_lemma_idx" ON "public"."parari_english_dictionary" USING "btree" ("lower"("lemma"));



CREATE INDEX "parari_library_category_items_user_idx" ON "public"."parari_library_category_items" USING "btree" ("user_id");



CREATE UNIQUE INDEX "parari_work_categories_owner_name_unique_idx" ON "public"."parari_work_categories" USING "btree" ("owner", "lower"("btrim"("name")));



CREATE INDEX "parari_work_categories_owner_sort_idx" ON "public"."parari_work_categories" USING "btree" ("owner", "sort_order", "name");



CREATE INDEX "parari_work_category_links_category_idx" ON "public"."parari_work_category_links" USING "btree" ("category_id", "work_id");



CREATE INDEX "parari_work_category_links_owner_idx" ON "public"."parari_work_category_links" USING "btree" ("owner", "work_id");



CREATE INDEX "parari_work_collaborators_user_idx" ON "public"."parari_work_collaborators" USING "btree" ("user_id");



CREATE INDEX "parari_work_collaborators_work_idx" ON "public"."parari_work_collaborators" USING "btree" ("work_id");



CREATE INDEX "parari_work_edit_locks_user_id_idx" ON "public"."parari_work_edit_locks" USING "btree" ("user_id");



CREATE INDEX "parari_work_stars_work_idx" ON "public"."parari_work_stars" USING "btree" ("work_id");



CREATE UNIQUE INDEX "profiles_username_key" ON "public"."profiles" USING "btree" ("username") WHERE ("username" IS NOT NULL);



CREATE INDEX "school_admission_cases_school_idx" ON "public"."school_admission_cases" USING "btree" ("school_id", "created_at" DESC);



CREATE INDEX "school_attendance_enrollment_idx" ON "public"."school_attendance" USING "btree" ("school_id", "enrollment_id");



CREATE UNIQUE INDEX "school_case_intake_unique" ON "public"."school_admission_cases" USING "btree" ("intake_slot_id", "applicant_email", "name") WHERE (("decision" <> 'withdrawn'::"text") AND ("intake_slot_id" IS NOT NULL));



CREATE INDEX "school_cases_applicant_user_idx" ON "public"."school_admission_cases" USING "btree" ("applicant_user_id");



CREATE INDEX "school_cases_enrollment_idx" ON "public"."school_admission_cases" USING "btree" ("enrollment_id");



CREATE INDEX "school_cases_intake_slot_idx" ON "public"."school_admission_cases" USING "btree" ("intake_slot_id");



CREATE INDEX "school_cases_learner_user_idx" ON "public"."school_admission_cases" USING "btree" ("learner_user_id");



CREATE INDEX "school_class_assignments_class_idx" ON "public"."school_class_assignments" USING "btree" ("school_id", "class_id");



CREATE INDEX "school_class_products_school_idx" ON "public"."school_class_products" USING "btree" ("school_id");



CREATE INDEX "school_class_visit_capacity_idx" ON "public"."school_class_visit_reservations" USING "btree" ("class_id", "visit_on");



CREATE INDEX "school_classes_product_idx" ON "public"."school_classes" USING "btree" ("product_id") WHERE ("product_id" IS NOT NULL);



CREATE UNIQUE INDEX "school_direct_application_per_class_unique" ON "public"."school_admission_cases" USING "btree" ("school_id", "applicant_email", "name", "requested_class_id") NULLS NOT DISTINCT WHERE (("source" = 'public'::"text") AND ("intake_slot_id" IS NULL) AND ("recruitment_offer_id" IS NULL) AND ("applicant_email" IS NOT NULL) AND ("decision" <> 'withdrawn'::"text"));



CREATE INDEX "school_enrollments_user_idx" ON "public"."school_enrollments" USING "btree" ("user_id") WHERE ("status" = 'active'::"text");



CREATE UNIQUE INDEX "school_offer_direct_application_unique" ON "public"."school_admission_cases" USING "btree" ("recruitment_offer_id", "requested_class_id", "applicant_email", "name") WHERE (("source" = 'public'::"text") AND ("intake_slot_id" IS NULL) AND ("recruitment_offer_id" IS NOT NULL) AND ("applicant_email" IS NOT NULL) AND ("decision" <> 'withdrawn'::"text"));



CREATE INDEX "school_recruitment_blocks_school_start" ON "public"."school_recruitment_blocks" USING "btree" ("school_id", "starts_at");



CREATE INDEX "school_recruitment_offers_school_idx" ON "public"."school_recruitment_offers" USING "btree" ("school_id");



CREATE INDEX "square_oauth_states_owner_expiry_idx" ON "public"."square_oauth_states" USING "btree" ("owner_user_id", "expires_at");



CREATE INDEX "user_billing_billing_status_idx" ON "public"."user_billing" USING "btree" ("billing_status");



CREATE INDEX "user_billing_plan_idx" ON "public"."user_billing" USING "btree" ("plan");



CREATE INDEX "user_billing_stripe_customer_id_idx" ON "public"."user_billing" USING "btree" ("stripe_customer_id");



CREATE INDEX "user_billing_stripe_subscription_id_idx" ON "public"."user_billing" USING "btree" ("stripe_subscription_id");



CREATE UNIQUE INDEX "user_bookshelf_user_book_type_unique" ON "public"."user_bookshelf" USING "btree" ("user_id", "book_id", "type");



CREATE INDEX "user_bookshelf_user_type_created_at_idx" ON "public"."user_bookshelf" USING "btree" ("user_id", "type", "created_at" DESC);



CREATE UNIQUE INDEX "user_shelf_items_shelf_book_unique" ON "public"."user_shelf_items" USING "btree" ("shelf_id", "book_id");



CREATE UNIQUE INDEX "user_shelves_user_name_unique" ON "public"."user_shelves" USING "btree" ("user_id", "name");



CREATE OR REPLACE TRIGGER "set_applications_updated_at" BEFORE UPDATE ON "archive"."applications" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_applications_set_updated_at" BEFORE UPDATE ON "archive"."applications_legacy" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_gtp_answers_updated_at" BEFORE UPDATE ON "archive"."gtp_answers" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_user_entitlements_updated_at" BEFORE UPDATE ON "archive"."user_entitlements" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_researcher_participation_changed" AFTER INSERT OR UPDATE OF "choice" ON "cpp_private"."alumni_participation" FOR EACH ROW EXECUTE FUNCTION "cpp_private"."researcher_registration_changed"();



CREATE OR REPLACE TRIGGER "protect_mode_owner" BEFORE DELETE OR UPDATE ON "cpp_private"."mode_users" FOR EACH ROW EXECUTE FUNCTION "cpp_private"."protect_mode_owner"();



CREATE OR REPLACE TRIGGER "application_entries_prevent_confirmation_after_check_in_start" BEFORE UPDATE OF "status" ON "public"."application_entries" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_application_entry_confirmation_after_check_in_start"();



CREATE OR REPLACE TRIGGER "application_entries_require_active_check_in" BEFORE UPDATE OF "checked_in_at" ON "public"."application_entries" FOR EACH ROW EXECUTE FUNCTION "public"."require_active_check_in_for_entry"();



CREATE OR REPLACE TRIGGER "application_entries_set_pricing_before_insert" BEFORE INSERT ON "public"."application_entries" FOR EACH ROW EXECUTE FUNCTION "public"."set_application_entry_pricing"();



CREATE OR REPLACE TRIGGER "applications_calendar_payment_amount_ssot" BEFORE INSERT OR UPDATE OF "definition", "payment_amount" ON "public"."applications" FOR EACH ROW EXECUTE FUNCTION "public"."normalize_application_calendar_payment_amount"();



CREATE OR REPLACE TRIGGER "calendar_occurrence_change_history" AFTER UPDATE ON "public"."calendar_occurrences" FOR EACH ROW EXECUTE FUNCTION "public"."log_calendar_occurrence_change"();



CREATE OR REPLACE TRIGGER "capture_class_direct_completion" BEFORE UPDATE OF "applicant_audience" ON "public"."school_admission_cases" FOR EACH ROW EXECUTE FUNCTION "public"."capture_class_direct_completion"();



CREATE OR REPLACE TRIGGER "class_a_limit_active_enrollment" AFTER INSERT OR UPDATE OF "status", "school_id" ON "public"."school_enrollments" FOR EACH ROW EXECUTE FUNCTION "public"."class_a_guard_active_enrollment"();



CREATE OR REPLACE TRIGGER "class_a_limit_new_class" AFTER INSERT OR UPDATE OF "school_id" ON "public"."school_classes" FOR EACH ROW EXECUTE FUNCTION "public"."class_a_guard_new_class"();



CREATE OR REPLACE TRIGGER "class_event_entry_check" BEFORE INSERT ON "public"."application_entries" FOR EACH ROW EXECUTE FUNCTION "public"."check_class_event_entry"();



CREATE OR REPLACE TRIGGER "class_product_audience" BEFORE INSERT OR UPDATE ON "public"."school_class_products" FOR EACH ROW EXECUTE FUNCTION "public"."keep_class_product_audience"();



CREATE OR REPLACE TRIGGER "close_events_on_class_archive" AFTER UPDATE OF "archived_at" ON "public"."class_schools" FOR EACH ROW WHEN ((("old"."archived_at" IS NULL) AND ("new"."archived_at" IS NOT NULL))) EXECUTE FUNCTION "public"."close_archived_class_events"();



CREATE OR REPLACE TRIGGER "cpp_alumni_profile_visibility" BEFORE INSERT OR UPDATE OF "visibility" ON "public"."cpp_profiles" FOR EACH ROW EXECUTE FUNCTION "cpp_private"."enforce_alumni_profile_visibility"();



CREATE OR REPLACE TRIGGER "cpp_companies_set_updated_at" BEFORE UPDATE ON "public"."cpp_companies" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_company_consultant_update_guard" BEFORE UPDATE ON "public"."cpp_companies" FOR EACH ROW EXECUTE FUNCTION "public"."cpp_guard_company_consultant_update"();



CREATE OR REPLACE TRIGGER "cpp_company_content_blocks_updated_at" BEFORE UPDATE ON "public"."cpp_company_content_blocks" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_company_materials_updated_at" BEFORE UPDATE ON "public"."cpp_company_materials" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_company_page_sections_updated_at" BEFORE UPDATE ON "public"."cpp_company_page_sections" FOR EACH ROW EXECUTE FUNCTION "public"."cpp_company_page_sections_set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_company_positions_updated_at" BEFORE UPDATE ON "public"."cpp_company_positions" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_company_recruitments_set_updated_at" BEFORE UPDATE ON "public"."cpp_company_recruitments" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_initialize_alumni_participation" AFTER INSERT ON "public"."cpp_alumni" FOR EACH ROW EXECUTE FUNCTION "cpp_private"."initialize_alumni_participation"();



CREATE OR REPLACE TRIGGER "cpp_profile_history_date_sort" BEFORE INSERT OR UPDATE OF "event_date", "start_year", "start_month" ON "public"."cpp_profile_history" FOR EACH ROW EXECUTE FUNCTION "public"."cpp_set_history_sort_order"();



CREATE OR REPLACE TRIGGER "cpp_profile_history_set_updated_at" BEFORE UPDATE ON "public"."cpp_profile_history" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_profile_keywords_set_updated_at" BEFORE UPDATE ON "public"."cpp_profile_keywords" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_profiles_set_updated_at" BEFORE UPDATE ON "public"."cpp_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_publications_set_updated_at" BEFORE UPDATE ON "public"."cpp_publications" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_research_summaries_compact_after_delete" AFTER DELETE ON "public"."cpp_research_summaries" FOR EACH ROW EXECUTE FUNCTION "public"."cpp_compact_research_summary_slots"();



CREATE OR REPLACE TRIGGER "cpp_research_summaries_set_updated_at" BEFORE UPDATE ON "public"."cpp_research_summaries" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "cpp_researcher_contacts_saved" AFTER INSERT OR DELETE OR UPDATE ON "public"."cpp_private_contacts" FOR EACH ROW EXECUTE FUNCTION "cpp_private"."researcher_registration_changed"();



CREATE OR REPLACE TRIGGER "cpp_researcher_profile_saved" AFTER INSERT OR DELETE OR UPDATE OF "public_name", "degree_status", "degree_level", "degree_institution", "degree_date" ON "public"."cpp_profiles" FOR EACH ROW EXECUTE FUNCTION "cpp_private"."researcher_registration_changed"();



CREATE OR REPLACE TRIGGER "enforce_profile_collection_limit" BEFORE INSERT OR UPDATE OF "owner", "is_deleted", "show_in_profile_works" ON "public"."parari_books" FOR EACH ROW EXECUTE FUNCTION "private"."enforce_profile_collection_limit"();



CREATE OR REPLACE TRIGGER "enforce_profile_link_limit" BEFORE INSERT OR UPDATE OF "user_id", "is_enabled" ON "public"."profile_links" FOR EACH ROW EXECUTE FUNCTION "private"."enforce_profile_link_limit"();



CREATE OR REPLACE TRIGGER "enforce_web_work_limit" BEFORE INSERT OR UPDATE OF "owner", "is_deleted", "content" ON "public"."parari_books" FOR EACH ROW EXECUTE FUNCTION "private"."enforce_web_work_limit"();



CREATE OR REPLACE TRIGGER "prepare_application_update" BEFORE UPDATE ON "public"."applications" FOR EACH ROW EXECUTE FUNCTION "public"."prepare_application_update"();



CREATE OR REPLACE TRIGGER "prepare_form_update" BEFORE UPDATE ON "public"."forms" FOR EACH ROW EXECUTE FUNCTION "public"."prepare_form_update"();



CREATE OR REPLACE TRIGGER "prevent_public_commerce_body" BEFORE UPDATE OF "visibility", "is_public" ON "public"."parari_books" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_public_commerce_body"();



CREATE OR REPLACE TRIGGER "price_class_visit" BEFORE INSERT ON "public"."school_class_visit_reservations" FOR EACH ROW EXECUTE FUNCTION "public"."set_class_visit_surcharge"();



CREATE OR REPLACE TRIGGER "protect_commerce_work_body" BEFORE INSERT OR UPDATE OF "active", "work_id", "owner_user_id", "product_type" ON "public"."commerce_products" FOR EACH ROW EXECUTE FUNCTION "public"."protect_commerce_work_body"();



CREATE OR REPLACE TRIGGER "protect_profile_system_fields" BEFORE INSERT OR UPDATE ON "public"."profiles" FOR EACH ROW EXECUTE FUNCTION "public"."protect_profile_system_fields"();



CREATE OR REPLACE TRIGGER "serialize_class_recruitment_block" BEFORE INSERT OR DELETE ON "public"."school_recruitment_blocks" FOR EACH ROW EXECUTE FUNCTION "public"."lock_class_recruitment_block"();



CREATE OR REPLACE TRIGGER "set_cpp_private_contacts_updated_at" BEFORE UPDATE ON "public"."cpp_private_contacts" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_memberships_updated_at" BEFORE UPDATE ON "public"."memberships" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "set_parari_social_profile_updated_at" BEFORE UPDATE ON "public"."parari_social_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_parari_social_profile_updated_at"();



CREATE OR REPLACE TRIGGER "set_user_private_profiles_updated_at" BEFORE UPDATE ON "public"."user_private_profiles" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "sync_school_admission" AFTER INSERT OR UPDATE OF "status", "user_id" ON "public"."application_entries" FOR EACH ROW EXECUTE FUNCTION "public"."sync_school_admission"();



CREATE OR REPLACE TRIGGER "touch_application_entry_updated_at" BEFORE UPDATE ON "public"."application_entries" FOR EACH ROW EXECUTE FUNCTION "public"."touch_application_entry_updated_at"();



CREATE OR REPLACE TRIGGER "trg_cpp_live_initialize_session_timing" BEFORE INSERT OR UPDATE ON "public"."message_thread_contexts" FOR EACH ROW EXECUTE FUNCTION "public"."cpp_live_initialize_session_timing"();



CREATE OR REPLACE TRIGGER "trg_parari_books_plan_limits" BEFORE INSERT OR UPDATE ON "public"."parari_books" FOR EACH ROW EXECUTE FUNCTION "public"."parari_enforce_plan_limits"();



CREATE OR REPLACE TRIGGER "trg_parari_books_revision" BEFORE UPDATE ON "public"."parari_books" FOR EACH ROW EXECUTE FUNCTION "public"."bump_parari_book_revision"();



CREATE OR REPLACE TRIGGER "trg_parari_books_updated" BEFORE UPDATE ON "public"."parari_books" FOR EACH ROW EXECUTE FUNCTION "public"."set_updated_at"();



CREATE OR REPLACE TRIGGER "trg_prevent_owner_as_collaborator" BEFORE INSERT OR UPDATE ON "public"."parari_work_collaborators" FOR EACH ROW EXECUTE FUNCTION "public"."prevent_owner_as_collaborator"();



CREATE OR REPLACE TRIGGER "trg_set_first_published_at" BEFORE INSERT OR UPDATE ON "public"."parari_books" FOR EACH ROW EXECUTE FUNCTION "public"."set_first_published_at"();



CREATE OR REPLACE TRIGGER "user_workspace_preferences_paid_pause_guard" BEFORE INSERT OR UPDATE OF "studio_paused" ON "public"."user_workspace_preferences" FOR EACH ROW EXECUTE FUNCTION "parari_internal"."require_free_before_studio_pause"();



CREATE OR REPLACE TRIGGER "validate_school_class_monthly_schedule" BEFORE INSERT OR UPDATE ON "public"."school_class_monthly_schedules" FOR EACH ROW EXECUTE FUNCTION "public"."validate_school_class_monthly_schedule"();



CREATE OR REPLACE TRIGGER "validate_work_access" BEFORE INSERT OR UPDATE ON "public"."commerce_work_access" FOR EACH ROW EXECUTE FUNCTION "public"."validate_commerce_work_access"();



ALTER TABLE ONLY "archive"."application_entries"
    ADD CONSTRAINT "application_entries_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "archive"."application_entries"
    ADD CONSTRAINT "application_entries_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "archive"."applications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."application_pass_books"
    ADD CONSTRAINT "application_pass_books_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "archive"."applications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."application_pass_books"
    ADD CONSTRAINT "application_pass_books_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."applications_legacy"
    ADD CONSTRAINT "applications_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."applications"
    ADD CONSTRAINT "applications_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."applications_legacy"
    ADD CONSTRAINT "applications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."entitlements"
    ADD CONSTRAINT "entitlements_source_purchase_id_fkey" FOREIGN KEY ("source_purchase_id") REFERENCES "archive"."purchases"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."entitlements"
    ADD CONSTRAINT "entitlements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."gtp_answers"
    ADD CONSTRAINT "gtp_answers_attempt_id_fkey" FOREIGN KEY ("attempt_id") REFERENCES "archive"."gtp_attempts"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."purchases"
    ADD CONSTRAINT "purchases_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "archive"."user_entitlements"
    ADD CONSTRAINT "user_entitlements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."alumni_participation"
    ADD CONSTRAINT "alumni_participation_paused_membership_id_fkey" FOREIGN KEY ("paused_membership_id") REFERENCES "public"."memberships"("id");



ALTER TABLE ONLY "cpp_private"."alumni_participation"
    ADD CONSTRAINT "alumni_participation_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."alumni_test_accounts"
    ADD CONSTRAINT "alumni_test_accounts_operator_user_id_fkey" FOREIGN KEY ("operator_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."alumni_test_accounts"
    ADD CONSTRAINT "alumni_test_accounts_test_user_id_fkey" FOREIGN KEY ("test_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."company_researcher_access"
    ADD CONSTRAINT "company_researcher_access_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."company_researcher_access"
    ADD CONSTRAINT "company_researcher_access_verified_by_fkey" FOREIGN KEY ("verified_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "cpp_private"."live_operator_presence"
    ADD CONSTRAINT "live_operator_presence_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."message_blocks"
    ADD CONSTRAINT "message_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."message_blocks"
    ADD CONSTRAINT "message_blocks_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."message_preferences"
    ADD CONSTRAINT "message_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."message_threads"
    ADD CONSTRAINT "message_threads_started_by_fkey" FOREIGN KEY ("started_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "cpp_private"."message_threads"
    ADD CONSTRAINT "message_threads_user_a_fkey" FOREIGN KEY ("user_a") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."message_threads"
    ADD CONSTRAINT "message_threads_user_b_fkey" FOREIGN KEY ("user_b") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."messages"
    ADD CONSTRAINT "messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "cpp_private"."messages"
    ADD CONSTRAINT "messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "cpp_private"."message_threads"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "cpp_private"."mode_users"
    ADD CONSTRAINT "mode_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."application_entries"
    ADD CONSTRAINT "application_entries_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."application_entries"
    ADD CONSTRAINT "application_entries_calendar_occurrence_id_fkey" FOREIGN KEY ("calendar_occurrence_id") REFERENCES "public"."calendar_occurrences"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."application_entries"
    ADD CONSTRAINT "application_entries_calendar_recurring_booking_id_fkey" FOREIGN KEY ("calendar_recurring_booking_id") REFERENCES "public"."calendar_recurring_bookings"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."application_entries"
    ADD CONSTRAINT "application_entries_form_submission_id_fkey" FOREIGN KEY ("form_submission_id") REFERENCES "public"."form_submissions"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."application_entries"
    ADD CONSTRAINT "application_entries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."application_guest_verifications"
    ADD CONSTRAINT "application_guest_verifications_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."application_guest_verifications"
    ADD CONSTRAINT "application_guest_verifications_calendar_occurrence_id_fkey" FOREIGN KEY ("calendar_occurrence_id") REFERENCES "public"."calendar_occurrences"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."application_guest_verifications"
    ADD CONSTRAINT "application_guest_verifications_form_submission_id_fkey" FOREIGN KEY ("form_submission_id") REFERENCES "public"."form_submissions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "public"."application_entries"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."application_payments"
    ADD CONSTRAINT "application_payments_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."applications"
    ADD CONSTRAINT "applications_calendar_item_id_fkey" FOREIGN KEY ("calendar_item_id") REFERENCES "public"."calendar_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."applications"
    ADD CONSTRAINT "applications_class_event_school_id_fkey" FOREIGN KEY ("class_event_school_id") REFERENCES "public"."class_schools"("id");



ALTER TABLE ONLY "public"."applications"
    ADD CONSTRAINT "applications_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "public"."forms"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."applications"
    ADD CONSTRAINT "applications_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."calendar_occurrence_events"
    ADD CONSTRAINT "calendar_occurrence_events_calendar_occurrence_id_fkey" FOREIGN KEY ("calendar_occurrence_id") REFERENCES "public"."calendar_occurrences"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_occurrences"
    ADD CONSTRAINT "calendar_occurrences_calendar_item_id_fkey" FOREIGN KEY ("calendar_item_id") REFERENCES "public"."calendar_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_occurrences"
    ADD CONSTRAINT "calendar_occurrences_calendar_schedule_id_fkey" FOREIGN KEY ("calendar_schedule_id") REFERENCES "public"."calendar_schedules"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."calendar_recurring_bookings"
    ADD CONSTRAINT "calendar_recurring_bookings_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_recurring_bookings"
    ADD CONSTRAINT "calendar_recurring_bookings_calendar_schedule_id_fkey" FOREIGN KEY ("calendar_schedule_id") REFERENCES "public"."calendar_schedules"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_recurring_bookings"
    ADD CONSTRAINT "calendar_recurring_bookings_start_occurrence_id_fkey" FOREIGN KEY ("start_occurrence_id") REFERENCES "public"."calendar_occurrences"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."calendar_recurring_bookings"
    ADD CONSTRAINT "calendar_recurring_bookings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."calendar_schedules"
    ADD CONSTRAINT "calendar_schedules_calendar_item_id_fkey" FOREIGN KEY ("calendar_item_id") REFERENCES "public"."calendar_items"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."class_b_contracts"
    ADD CONSTRAINT "class_b_contracts_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."class_b_contracts"
    ADD CONSTRAINT "class_b_contracts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."class_business_fronts"
    ADD CONSTRAINT "class_business_fronts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."class_event_pages"
    ADD CONSTRAINT "class_event_pages_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."applications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."class_event_pages"
    ADD CONSTRAINT "class_event_pages_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."class_feature_plans"
    ADD CONSTRAINT "class_feature_plans_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."class_onboarding_drafts"
    ADD CONSTRAINT "class_onboarding_drafts_landing_page_id_fkey" FOREIGN KEY ("landing_page_id") REFERENCES "public"."parari_books"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."class_onboarding_drafts"
    ADD CONSTRAINT "class_onboarding_drafts_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."class_onboarding_drafts"
    ADD CONSTRAINT "class_onboarding_drafts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."class_schools"
    ADD CONSTRAINT "class_schools_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."class_workshop_attendance"
    ADD CONSTRAINT "class_workshop_attendance_entry_id_fkey" FOREIGN KEY ("entry_id") REFERENCES "public"."application_entries"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_entitlements"
    ADD CONSTRAINT "commerce_entitlements_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."commerce_products"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_entitlements"
    ADD CONSTRAINT "commerce_entitlements_source_purchase_id_fkey" FOREIGN KEY ("source_purchase_id") REFERENCES "public"."commerce_purchases"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."commerce_entitlements"
    ADD CONSTRAINT "commerce_entitlements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_entitlements"
    ADD CONSTRAINT "commerce_entitlements_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_platform_fee_ledger"
    ADD CONSTRAINT "commerce_platform_fee_ledger_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_platform_fee_ledger"
    ADD CONSTRAINT "commerce_platform_fee_ledger_subscription_id_fkey" FOREIGN KEY ("subscription_id") REFERENCES "public"."commerce_subscriptions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."commerce_products"
    ADD CONSTRAINT "commerce_products_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_products"
    ADD CONSTRAINT "commerce_products_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_buyer_user_id_fkey" FOREIGN KEY ("buyer_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_purchases"
    ADD CONSTRAINT "commerce_purchases_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."commerce_products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."commerce_refunds"
    ADD CONSTRAINT "commerce_refunds_buyer_user_id_fkey" FOREIGN KEY ("buyer_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_refunds"
    ADD CONSTRAINT "commerce_refunds_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_refunds"
    ADD CONSTRAINT "commerce_refunds_purchase_id_fkey" FOREIGN KEY ("purchase_id") REFERENCES "public"."commerce_purchases"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_subscription_checkouts"
    ADD CONSTRAINT "commerce_subscription_checkouts_buyer_user_id_fkey" FOREIGN KEY ("buyer_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_subscription_checkouts"
    ADD CONSTRAINT "commerce_subscription_checkouts_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_subscription_checkouts"
    ADD CONSTRAINT "commerce_subscription_checkouts_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."commerce_products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."commerce_subscriptions"
    ADD CONSTRAINT "commerce_subscriptions_buyer_user_id_fkey" FOREIGN KEY ("buyer_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_subscriptions"
    ADD CONSTRAINT "commerce_subscriptions_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_subscriptions"
    ADD CONSTRAINT "commerce_subscriptions_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "public"."commerce_products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."commerce_work_access"
    ADD CONSTRAINT "commerce_work_access_one_time_product_id_fkey" FOREIGN KEY ("one_time_product_id") REFERENCES "public"."commerce_products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."commerce_work_access"
    ADD CONSTRAINT "commerce_work_access_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."commerce_work_access"
    ADD CONSTRAINT "commerce_work_access_subscription_product_id_fkey" FOREIGN KEY ("subscription_product_id") REFERENCES "public"."commerce_products"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."commerce_work_access"
    ADD CONSTRAINT "commerce_work_access_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_alumni_announcements"
    ADD CONSTRAINT "cpp_alumni_announcements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_alumni_participations"
    ADD CONSTRAINT "cpp_alumni_participations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."cpp_alumni"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_alumni_updates"
    ADD CONSTRAINT "cpp_alumni_updates_hidden_by_fkey" FOREIGN KEY ("hidden_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_alumni_updates"
    ADD CONSTRAINT "cpp_alumni_updates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."cpp_alumni"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_alumni"
    ADD CONSTRAINT "cpp_alumni_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_companies"
    ADD CONSTRAINT "cpp_companies_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."cpp_company_consultant_invites"
    ADD CONSTRAINT "cpp_company_consultant_invites_accepted_by_user_id_fkey" FOREIGN KEY ("accepted_by_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_company_consultant_invites"
    ADD CONSTRAINT "cpp_company_consultant_invites_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_consultant_invites"
    ADD CONSTRAINT "cpp_company_consultant_invites_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_content_blocks"
    ADD CONSTRAINT "cpp_company_content_blocks_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_content_blocks"
    ADD CONSTRAINT "cpp_company_content_blocks_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cpp_company_materials"
    ADD CONSTRAINT "cpp_company_materials_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_materials"
    ADD CONSTRAINT "cpp_company_materials_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cpp_company_members"
    ADD CONSTRAINT "cpp_company_members_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_members"
    ADD CONSTRAINT "cpp_company_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_page_sections"
    ADD CONSTRAINT "cpp_company_page_sections_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_position_research_fields"
    ADD CONSTRAINT "cpp_company_position_research_fields_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."cpp_company_positions"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_position_research_fields"
    ADD CONSTRAINT "cpp_company_position_research_fields_research_field_id_fkey" FOREIGN KEY ("research_field_id") REFERENCES "public"."cpp_research_fields"("id");



ALTER TABLE ONLY "public"."cpp_company_positions"
    ADD CONSTRAINT "cpp_company_positions_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_positions"
    ADD CONSTRAINT "cpp_company_positions_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cpp_company_recruitment_fields"
    ADD CONSTRAINT "cpp_company_recruitment_fields_recruitment_id_fkey" FOREIGN KEY ("recruitment_id") REFERENCES "public"."cpp_company_recruitments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_recruitment_fields"
    ADD CONSTRAINT "cpp_company_recruitment_fields_research_field_id_fkey" FOREIGN KEY ("research_field_id") REFERENCES "public"."cpp_research_fields"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."cpp_company_recruitment_keywords"
    ADD CONSTRAINT "cpp_company_recruitment_keywords_recruitment_id_fkey" FOREIGN KEY ("recruitment_id") REFERENCES "public"."cpp_company_recruitments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_recruitments"
    ADD CONSTRAINT "cpp_company_recruitments_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_company_recruitments"
    ADD CONSTRAINT "cpp_company_recruitments_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_company_recruitments"
    ADD CONSTRAINT "cpp_company_recruitments_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."cpp_company_recruitments"
    ADD CONSTRAINT "cpp_company_recruitments_position_id_fkey" FOREIGN KEY ("position_id") REFERENCES "public"."cpp_company_positions"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_company_registration_invites"
    ADD CONSTRAINT "cpp_company_registration_invites_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_company_registration_invites"
    ADD CONSTRAINT "cpp_company_registration_invites_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."cpp_company_registration_invites"
    ADD CONSTRAINT "cpp_company_registration_invites_used_by_user_id_fkey" FOREIGN KEY ("used_by_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_consultant_active_company"
    ADD CONSTRAINT "cpp_consultant_active_company_company_id_fkey" FOREIGN KEY ("company_id") REFERENCES "public"."cpp_companies"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_consultant_active_company"
    ADD CONSTRAINT "cpp_consultant_active_company_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_live_call_notes"
    ADD CONSTRAINT "cpp_live_call_notes_call_id_fkey" FOREIGN KEY ("call_id") REFERENCES "public"."cpp_live_event_calls"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_live_call_notes"
    ADD CONSTRAINT "cpp_live_call_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_live_event_attendees"
    ADD CONSTRAINT "cpp_live_event_attendees_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."cpp_live_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_live_event_attendees"
    ADD CONSTRAINT "cpp_live_event_attendees_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_live_event_calls"
    ADD CONSTRAINT "cpp_live_event_calls_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "public"."cpp_live_events"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_live_event_calls"
    ADD CONSTRAINT "cpp_live_event_calls_invited_id_fkey" FOREIGN KEY ("invited_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cpp_live_event_calls"
    ADD CONSTRAINT "cpp_live_event_calls_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cpp_live_event_messages"
    ADD CONSTRAINT "cpp_live_event_messages_call_id_fkey" FOREIGN KEY ("call_id") REFERENCES "public"."cpp_live_event_calls"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_live_event_messages"
    ADD CONSTRAINT "cpp_live_event_messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cpp_live_events"
    ADD CONSTRAINT "cpp_live_events_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."cpp_matching_test_assignments"
    ADD CONSTRAINT "cpp_matching_test_assignments_assigned_by_fkey" FOREIGN KEY ("assigned_by") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_matching_test_assignments"
    ADD CONSTRAINT "cpp_matching_test_assignments_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_matching_test_assignments"
    ADD CONSTRAINT "cpp_matching_test_assignments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_private_contacts"
    ADD CONSTRAINT "cpp_private_contacts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_profile_history"
    ADD CONSTRAINT "cpp_profile_history_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."cpp_profiles"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_profile_keywords"
    ADD CONSTRAINT "cpp_profile_keywords_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."cpp_profiles"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_profile_research_fields"
    ADD CONSTRAINT "cpp_profile_research_fields_research_field_id_fkey" FOREIGN KEY ("research_field_id") REFERENCES "public"."cpp_research_fields"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."cpp_profile_research_fields"
    ADD CONSTRAINT "cpp_profile_research_fields_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."cpp_profiles"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_profiles"
    ADD CONSTRAINT "cpp_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_publications"
    ADD CONSTRAINT "cpp_publications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."cpp_profiles"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_research_summaries"
    ADD CONSTRAINT "cpp_research_summaries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "public"."cpp_profiles"("user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."cpp_researcher_announcements"
    ADD CONSTRAINT "cpp_researcher_announcements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."cpp_staff_users"
    ADD CONSTRAINT "cpp_staff_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."form_submissions"
    ADD CONSTRAINT "form_submissions_form_id_fkey" FOREIGN KEY ("form_id") REFERENCES "public"."forms"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."form_submissions"
    ADD CONSTRAINT "form_submissions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."forms"
    ADD CONSTRAINT "forms_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE RESTRICT;



ALTER TABLE ONLY "public"."live_member_preferences"
    ADD CONSTRAINT "live_member_preferences_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_member_preferences"
    ADD CONSTRAINT "live_member_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_open_talk_queue"
    ADD CONSTRAINT "live_open_talk_queue_host_user_id_fkey" FOREIGN KEY ("host_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_open_talk_queue"
    ADD CONSTRAINT "live_open_talk_queue_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_open_talk_queue"
    ADD CONSTRAINT "live_open_talk_queue_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_room_members"
    ADD CONSTRAINT "live_room_members_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."live_rooms"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_room_members"
    ADD CONSTRAINT "live_room_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_room_messages"
    ADD CONSTRAINT "live_room_messages_room_id_fkey" FOREIGN KEY ("room_id") REFERENCES "public"."live_rooms"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_room_messages"
    ADD CONSTRAINT "live_room_messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_rooms"
    ADD CONSTRAINT "live_rooms_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_rooms"
    ADD CONSTRAINT "live_rooms_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."live_rooms"
    ADD CONSTRAINT "live_rooms_source_thread_id_fkey" FOREIGN KEY ("source_thread_id") REFERENCES "public"."message_threads"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."matching_conversation_requests"
    ADD CONSTRAINT "matching_conversation_requests_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."matching_conversation_requests"
    ADD CONSTRAINT "matching_conversation_requests_requester_user_id_fkey" FOREIGN KEY ("requester_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."matching_conversation_requests"
    ADD CONSTRAINT "matching_conversation_requests_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."matching_conversation_requests"
    ADD CONSTRAINT "matching_conversation_requests_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "public"."message_threads"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."membership_join_requests"
    ADD CONSTRAINT "membership_join_requests_recruitment_id_fkey" FOREIGN KEY ("recruitment_id") REFERENCES "public"."membership_recruitments"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_members"
    ADD CONSTRAINT "membership_members_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_members"
    ADD CONSTRAINT "membership_members_organization_fkey" FOREIGN KEY ("organization_id", "membership_id") REFERENCES "public"."membership_organizations"("id", "membership_id");



ALTER TABLE ONLY "public"."membership_members"
    ADD CONSTRAINT "membership_members_source_recruitment_id_fkey" FOREIGN KEY ("source_recruitment_id") REFERENCES "public"."membership_recruitments"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."membership_members"
    ADD CONSTRAINT "membership_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_members"
    ADD CONSTRAINT "membership_members_view_organization_fkey" FOREIGN KEY ("view_organization_id", "membership_id") REFERENCES "public"."membership_organizations"("id", "membership_id");



ALTER TABLE ONLY "public"."membership_organizations"
    ADD CONSTRAINT "membership_organizations_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_organizations"
    ADD CONSTRAINT "membership_organizations_parent_fkey" FOREIGN KEY ("parent_organization_id", "membership_id") REFERENCES "public"."membership_organizations"("id", "membership_id");



ALTER TABLE ONLY "public"."membership_recruitments"
    ADD CONSTRAINT "membership_recruitments_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_recruitments"
    ADD CONSTRAINT "membership_recruitments_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_works"
    ADD CONSTRAINT "membership_works_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_works"
    ADD CONSTRAINT "membership_works_membership_id_fkey" FOREIGN KEY ("membership_id") REFERENCES "public"."memberships"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."membership_works"
    ADD CONSTRAINT "membership_works_organization_fkey" FOREIGN KEY ("organization_id", "membership_id") REFERENCES "public"."membership_organizations"("id", "membership_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."memberships"
    ADD CONSTRAINT "memberships_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."message_thread_contexts"
    ADD CONSTRAINT "message_thread_contexts_live_owner_user_id_fkey" FOREIGN KEY ("live_owner_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."message_thread_contexts"
    ADD CONSTRAINT "message_thread_contexts_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "public"."message_threads"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."message_threads"
    ADD CONSTRAINT "message_threads_last_sender_user_id_fkey" FOREIGN KEY ("last_sender_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."message_threads"
    ADD CONSTRAINT "message_threads_user_a_id_fkey" FOREIGN KEY ("user_a_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."message_threads"
    ADD CONSTRAINT "message_threads_user_b_id_fkey" FOREIGN KEY ("user_b_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_sender_user_id_fkey" FOREIGN KEY ("sender_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."messages"
    ADD CONSTRAINT "messages_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "public"."message_threads"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_announcement_states"
    ADD CONSTRAINT "parari_announcement_states_announcement_id_fkey" FOREIGN KEY ("announcement_id") REFERENCES "public"."parari_announcements"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_announcement_states"
    ADD CONSTRAINT "parari_announcement_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_announcements"
    ADD CONSTRAINT "parari_announcements_created_by_fkey" FOREIGN KEY ("created_by") REFERENCES "auth"."users"("id");



ALTER TABLE ONLY "public"."parari_author_follows"
    ADD CONSTRAINT "parari_author_follows_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_author_follows"
    ADD CONSTRAINT "parari_author_follows_follower_user_id_fkey" FOREIGN KEY ("follower_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_books"
    ADD CONSTRAINT "parari_books_owner_fkey" FOREIGN KEY ("owner") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_books"
    ADD CONSTRAINT "parari_books_participant_book_id_fkey" FOREIGN KEY ("participant_book_id") REFERENCES "public"."parari_books"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parari_books"
    ADD CONSTRAINT "parari_books_updated_by_fkey" FOREIGN KEY ("updated_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parari_library_categories"
    ADD CONSTRAINT "parari_library_categories_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_library_category_items"
    ADD CONSTRAINT "parari_library_category_items_category_id_user_id_fkey" FOREIGN KEY ("category_id", "user_id") REFERENCES "public"."parari_library_categories"("id", "user_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_reading_states"
    ADD CONSTRAINT "parari_reading_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_reading_states"
    ADD CONSTRAINT "parari_reading_states_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_social_profiles"
    ADD CONSTRAINT "parari_social_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_staff_users"
    ADD CONSTRAINT "parari_staff_users_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_superusers"
    ADD CONSTRAINT "parari_superusers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_categories"
    ADD CONSTRAINT "parari_work_categories_owner_fkey" FOREIGN KEY ("owner") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_category_links"
    ADD CONSTRAINT "parari_work_category_links_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "public"."parari_work_categories"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_category_links"
    ADD CONSTRAINT "parari_work_category_links_owner_fkey" FOREIGN KEY ("owner") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_category_links"
    ADD CONSTRAINT "parari_work_category_links_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_collaborators"
    ADD CONSTRAINT "parari_work_collaborators_invited_by_fkey" FOREIGN KEY ("invited_by") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."parari_work_collaborators"
    ADD CONSTRAINT "parari_work_collaborators_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_collaborators"
    ADD CONSTRAINT "parari_work_collaborators_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_edit_locks"
    ADD CONSTRAINT "parari_work_edit_locks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_edit_locks"
    ADD CONSTRAINT "parari_work_edit_locks_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_stars"
    ADD CONSTRAINT "parari_work_stars_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."parari_work_stars"
    ADD CONSTRAINT "parari_work_stars_work_id_fkey" FOREIGN KEY ("work_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_introduction_work_id_fkey" FOREIGN KEY ("introduction_work_id") REFERENCES "public"."parari_books"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."profiles"
    ADD CONSTRAINT "profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_admission_applications"
    ADD CONSTRAINT "school_admission_applications_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "public"."applications"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_admission_applications"
    ADD CONSTRAINT "school_admission_applications_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "public"."school_classes"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_applicant_user_id_fkey" FOREIGN KEY ("applicant_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_enrollment_id_fkey" FOREIGN KEY ("enrollment_id") REFERENCES "public"."school_enrollments"("id");



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_learner_user_id_fkey" FOREIGN KEY ("learner_user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_school_id_intake_slot_id_fkey" FOREIGN KEY ("school_id", "intake_slot_id") REFERENCES "public"."school_recruitment_slots"("school_id", "id");



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_school_id_recruitment_offer_id_fkey" FOREIGN KEY ("school_id", "recruitment_offer_id") REFERENCES "public"."school_recruitment_offers"("school_id", "id");



ALTER TABLE ONLY "public"."school_admission_cases"
    ADD CONSTRAINT "school_admission_cases_school_id_requested_class_id_fkey" FOREIGN KEY ("school_id", "requested_class_id") REFERENCES "public"."school_classes"("school_id", "id");



ALTER TABLE ONLY "public"."school_admission_settings"
    ADD CONSTRAINT "school_admission_settings_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_attendance"
    ADD CONSTRAINT "school_attendance_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "public"."school_classes"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_attendance"
    ADD CONSTRAINT "school_attendance_school_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "enrollment_id") REFERENCES "public"."school_enrollments"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_assignments"
    ADD CONSTRAINT "school_class_assignments_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "public"."school_classes"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_assignments"
    ADD CONSTRAINT "school_class_assignments_school_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "enrollment_id") REFERENCES "public"."school_enrollments"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_makeups"
    ADD CONSTRAINT "school_class_makeups_school_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "enrollment_id") REFERENCES "public"."school_enrollments"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_makeups"
    ADD CONSTRAINT "school_class_makeups_school_id_source_class_id_fkey" FOREIGN KEY ("school_id", "source_class_id") REFERENCES "public"."school_classes"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_monthly_schedules"
    ADD CONSTRAINT "school_class_monthly_schedules_class_id_fkey" FOREIGN KEY ("class_id") REFERENCES "public"."school_classes"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_product_designs"
    ADD CONSTRAINT "school_class_product_designs_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_products"
    ADD CONSTRAINT "school_class_products_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_surcharge_receipts"
    ADD CONSTRAINT "school_class_surcharge_receipts_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "public"."school_classes"("school_id", "id");



ALTER TABLE ONLY "public"."school_class_surcharge_receipts"
    ADD CONSTRAINT "school_class_surcharge_receipts_school_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "enrollment_id") REFERENCES "public"."school_enrollments"("school_id", "id");



ALTER TABLE ONLY "public"."school_class_surcharge_receipts"
    ADD CONSTRAINT "school_class_surcharge_receipts_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_visit_reservations"
    ADD CONSTRAINT "school_class_visit_reservations_makeup_id_fkey" FOREIGN KEY ("makeup_id") REFERENCES "public"."school_class_makeups"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_visit_reservations"
    ADD CONSTRAINT "school_class_visit_reservations_school_id_class_id_fkey" FOREIGN KEY ("school_id", "class_id") REFERENCES "public"."school_classes"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_class_visit_reservations"
    ADD CONSTRAINT "school_class_visit_reservations_school_id_enrollment_id_fkey" FOREIGN KEY ("school_id", "enrollment_id") REFERENCES "public"."school_enrollments"("school_id", "id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_classes"
    ADD CONSTRAINT "school_classes_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_classes"
    ADD CONSTRAINT "school_classes_school_id_product_id_fkey" FOREIGN KEY ("school_id", "product_id") REFERENCES "public"."school_class_products"("school_id", "id");



ALTER TABLE ONLY "public"."school_enrollments"
    ADD CONSTRAINT "school_enrollments_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_enrollments"
    ADD CONSTRAINT "school_enrollments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE SET NULL;



ALTER TABLE ONLY "public"."school_recruitment_blocks"
    ADD CONSTRAINT "school_recruitment_blocks_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."school_recruitment"("school_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_recruitment_offers"
    ADD CONSTRAINT "school_recruitment_offers_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."school_recruitment"("school_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_recruitment"
    ADD CONSTRAINT "school_recruitment_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."class_schools"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."school_recruitment_slots"
    ADD CONSTRAINT "school_recruitment_slots_school_id_fkey" FOREIGN KEY ("school_id") REFERENCES "public"."school_recruitment"("school_id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."seller_disclosures"
    ADD CONSTRAINT "seller_disclosures_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."square_connections"
    ADD CONSTRAINT "square_connections_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."square_oauth_states"
    ADD CONSTRAINT "square_oauth_states_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_billing"
    ADD CONSTRAINT "user_billing_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_bookshelf"
    ADD CONSTRAINT "user_bookshelf_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_bookshelf"
    ADD CONSTRAINT "user_bookshelf_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_private_profiles"
    ADD CONSTRAINT "user_private_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_shelf_items"
    ADD CONSTRAINT "user_shelf_items_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "public"."parari_books"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_shelf_items"
    ADD CONSTRAINT "user_shelf_items_shelf_id_fkey" FOREIGN KEY ("shelf_id") REFERENCES "public"."user_shelves"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_shelves"
    ADD CONSTRAINT "user_shelves_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



ALTER TABLE ONLY "public"."user_workspace_preferences"
    ADD CONSTRAINT "user_workspace_preferences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "auth"."users"("id") ON DELETE CASCADE;



CREATE POLICY "Users can delete their own list_items" ON "archive"."list_items" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can insert their own list_items" ON "archive"."list_items" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update their own list_items" ON "archive"."list_items" FOR UPDATE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can view their own list_items" ON "archive"."list_items" FOR SELECT USING (("auth"."uid"() = "user_id"));



ALTER TABLE "archive"."application_entries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "application_entries_insert_self" ON "archive"."application_entries" FOR INSERT TO "authenticated" WITH CHECK (("applicant_user_id" = "auth"."uid"()));



CREATE POLICY "application_entries_select_owner_or_self" ON "archive"."application_entries" FOR SELECT TO "authenticated" USING ((("applicant_user_id" = "auth"."uid"()) OR (EXISTS ( SELECT 1
   FROM "archive"."applications" "a"
  WHERE (("a"."id" = "application_entries"."application_id") AND ("a"."owner_user_id" = "auth"."uid"()))))));



ALTER TABLE "archive"."application_pass_books" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "archive"."applications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "applications_delete_owner_only" ON "archive"."applications" FOR DELETE TO "authenticated" USING (("owner_user_id" = "auth"."uid"()));



CREATE POLICY "applications_insert_owner_only" ON "archive"."applications" FOR INSERT TO "authenticated" WITH CHECK (("owner_user_id" = "auth"."uid"()));



CREATE POLICY "applications_select_open_or_owner" ON "archive"."applications" FOR SELECT TO "authenticated" USING ((("owner_user_id" = "auth"."uid"()) OR ("status" = 'open'::"text")));



CREATE POLICY "applications_update_owner_only" ON "archive"."applications" FOR UPDATE TO "authenticated" USING (("owner_user_id" = "auth"."uid"())) WITH CHECK (("owner_user_id" = "auth"."uid"()));



ALTER TABLE "archive"."catalog_prices" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "catalog_prices are insertable" ON "archive"."catalog_prices" FOR INSERT WITH CHECK (true);



CREATE POLICY "catalog_prices are readable" ON "archive"."catalog_prices" FOR SELECT USING (true);



CREATE POLICY "catalog_prices are updatable" ON "archive"."catalog_prices" FOR UPDATE USING (true) WITH CHECK (true);



CREATE POLICY "catalog_prices_read" ON "archive"."catalog_prices" FOR SELECT USING (true);



CREATE POLICY "cp_read" ON "archive"."catalog_prices" FOR SELECT USING (true);



ALTER TABLE "archive"."entitlements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "entitlements_owner_read" ON "archive"."entitlements" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "entitlements_select_own" ON "archive"."user_entitlements" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



ALTER TABLE "archive"."gtp_answers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "archive"."gtp_attempts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "archive"."gtp_event_cards" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "archive"."list_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "archive"."product_pages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "product_pages are insertable" ON "archive"."product_pages" FOR INSERT WITH CHECK (true);



CREATE POLICY "product_pages are readable" ON "archive"."product_pages" FOR SELECT USING (true);



CREATE POLICY "product_pages are updatable" ON "archive"."product_pages" FOR UPDATE USING (true) WITH CHECK (true);



ALTER TABLE "archive"."purchases" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "purchases_owner_read" ON "archive"."purchases" FOR SELECT USING (("auth"."uid"() = "user_id"));



ALTER TABLE "archive"."user_entitlements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "we_deny_all" ON "archive"."webhook_errors" USING (false);



ALTER TABLE "archive"."webhook_errors" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "archive"."webhook_logs" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "wl_deny_all" ON "archive"."webhook_logs" USING (false);



ALTER TABLE "cpp_private"."alumni_participation" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "cpp_private"."alumni_test_accounts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "cpp_private"."company_researcher_access" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "cpp_private"."message_blocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "cpp_private"."message_preferences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "cpp_private"."message_threads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "cpp_private"."messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "cpp_private"."mode_users" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "Public can view enabled profile links" ON "public"."profile_links" FOR SELECT TO "authenticated", "anon" USING (("is_enabled" = true));



CREATE POLICY "Users can delete their own profile links" ON "public"."profile_links" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can insert their own profile links" ON "public"."profile_links" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can read own billing" ON "public"."user_billing" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "Users can update their own profile links" ON "public"."profile_links" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "Users can view their own profile links" ON "public"."profile_links" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "active_member_select_membership_work" ON "public"."parari_books" FOR SELECT TO "authenticated" USING ((("visibility" = 'membership'::"text") AND "private"."can_access_membership_work"("id")));



ALTER TABLE "public"."application_entries" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."application_guest_verifications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."application_payments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."applications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."backup_parari_books_20260623" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."backup_profile_links_20260623" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."backup_profiles_20260623" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."backup_user_bookshelf_20260623" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "buyer_select_own_commerce_purchases" ON "public"."commerce_purchases" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "buyer_user_id"));



CREATE POLICY "buyer_select_own_commerce_refunds" ON "public"."commerce_refunds" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "buyer_user_id"));



CREATE POLICY "buyers_select_purchased_product" ON "public"."commerce_products" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."commerce_purchases" "p"
  WHERE (("p"."product_id" = "commerce_products"."id") AND ("p"."buyer_user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



ALTER TABLE "public"."calendar_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."calendar_occurrence_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."calendar_occurrences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."calendar_recurring_bookings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."calendar_schedules" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "categories_delete_own" ON "public"."parari_library_categories" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "categories_insert_own" ON "public"."parari_library_categories" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "categories_select_own" ON "public"."parari_library_categories" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "categories_update_own" ON "public"."parari_library_categories" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "category_items_delete_own" ON "public"."parari_library_category_items" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "category_items_insert_own" ON "public"."parari_library_category_items" FOR INSERT TO "authenticated" WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND ((("target_kind" = 'author'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."profiles" "p"
  WHERE ("p"."user_id" = "parari_library_category_items"."target_id")))) OR (("target_kind" = 'work'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."parari_books" "b"
  WHERE (("b"."id" = "parari_library_category_items"."target_id") AND ("b"."is_deleted" IS DISTINCT FROM true) AND (("b"."owner" = ( SELECT "auth"."uid"() AS "uid")) OR ("b"."visibility" = 'public'::"text")))))))));



CREATE POLICY "category_items_select_own" ON "public"."parari_library_category_items" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."class_b_contracts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."class_business_fronts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."class_event_pages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."class_feature_plans" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."class_onboarding_drafts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."class_schools" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."class_workshop_attendance" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "collaborator_select_assigned_work" ON "public"."parari_books" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."parari_work_collaborators" "c"
  WHERE (("c"."work_id" = "parari_books"."id") AND ("c"."user_id" = "auth"."uid"()) AND ("c"."role" = 'editor'::"text")))));



CREATE POLICY "collaborator_select_self" ON "public"."parari_work_collaborators" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "commerce_entitlement_select_work" ON "public"."parari_books" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."commerce_entitlements" "e"
  WHERE (("e"."work_id" = "parari_books"."id") AND ("e"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("e"."status" = 'active'::"text") AND ("e"."starts_at" <= "now"()) AND (("e"."expires_at" IS NULL) OR ("e"."expires_at" > "now"())) AND (("e"."remaining_uses" IS NULL) OR ("e"."remaining_uses" > 0))))));



ALTER TABLE "public"."commerce_entitlements" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."commerce_platform_fee_ledger" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."commerce_products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."commerce_purchases" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."commerce_refunds" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."commerce_subscription_checkouts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."commerce_subscriptions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."commerce_work_access" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_alumni" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_alumni_announcements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_alumni_announcements_read" ON "public"."cpp_alumni_announcements" FOR SELECT TO "authenticated" USING ((( SELECT "cpp_private"."alumni_can_read"() AS "alumni_can_read") AND (("status" = 'published'::"text") OR ( SELECT "cpp_private"."alumni_is_admin"() AS "alumni_is_admin"))));



CREATE POLICY "cpp_alumni_insert_own" ON "public"."cpp_alumni" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_alumni_participations" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_alumni_participations_delete_own" ON "public"."cpp_alumni_participations" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_alumni_participations_insert_own" ON "public"."cpp_alumni_participations" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_alumni_participations_select_members" ON "public"."cpp_alumni_participations" FOR SELECT TO "authenticated" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") OR ( SELECT "private"."is_cpp_alumni_member"(( SELECT "auth"."uid"() AS "uid")) AS "is_cpp_alumni_member")));



CREATE POLICY "cpp_alumni_participations_update_own" ON "public"."cpp_alumni_participations" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_alumni_select_members" ON "public"."cpp_alumni" FOR SELECT TO "authenticated" USING (((( SELECT "auth"."uid"() AS "uid") = "user_id") OR ( SELECT "private"."is_cpp_alumni_member"(( SELECT "auth"."uid"() AS "uid")) AS "is_cpp_alumni_member")));



CREATE POLICY "cpp_alumni_update_own" ON "public"."cpp_alumni" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_alumni_updates" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_alumni_updates_read" ON "public"."cpp_alumni_updates" FOR SELECT TO "authenticated" USING ((( SELECT "cpp_private"."alumni_can_read"() AS "alumni_can_read") AND (("hidden_at" IS NULL) OR ( SELECT "cpp_private"."alumni_is_admin"() AS "alumni_is_admin"))));



ALTER TABLE "public"."cpp_companies" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_companies_delete_owner" ON "public"."cpp_companies" FOR DELETE TO "authenticated" USING ("public"."cpp_is_company_owner"("id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_companies_select_own_or_published" ON "public"."cpp_companies" FOR SELECT TO "authenticated" USING ((("visibility" = 'published'::"text") OR "public"."cpp_can_access_company"("id", ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "cpp_companies_select_published_anon" ON "public"."cpp_companies" FOR SELECT TO "anon" USING (("visibility" = 'published'::"text"));



CREATE POLICY "cpp_companies_update_members" ON "public"."cpp_companies" FOR UPDATE TO "authenticated" USING ("public"."cpp_can_edit_company"("id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_can_edit_company"("id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_consultant_invites" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_consultant_invites_delete_owner" ON "public"."cpp_company_consultant_invites" FOR DELETE TO "authenticated" USING ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_consultant_invites_insert_owner" ON "public"."cpp_company_consultant_invites" FOR INSERT TO "authenticated" WITH CHECK ((("created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "cpp_company_consultant_invites_select_owner" ON "public"."cpp_company_consultant_invites" FOR SELECT TO "authenticated" USING ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_consultant_invites_update_owner" ON "public"."cpp_company_consultant_invites" FOR UPDATE TO "authenticated" USING ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_content_blocks" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_content_blocks_delete" ON "public"."cpp_company_content_blocks" FOR DELETE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_content_blocks_insert" ON "public"."cpp_company_content_blocks" FOR INSERT TO "authenticated" WITH CHECK ((("created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "cpp_company_content_blocks_select" ON "public"."cpp_company_content_blocks" FOR SELECT TO "authenticated" USING ("public"."cpp_can_access_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_content_blocks_update" ON "public"."cpp_company_content_blocks" FOR UPDATE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_materials" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_materials_delete" ON "public"."cpp_company_materials" FOR DELETE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_materials_insert" ON "public"."cpp_company_materials" FOR INSERT TO "authenticated" WITH CHECK ((("created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "cpp_company_materials_select" ON "public"."cpp_company_materials" FOR SELECT TO "authenticated" USING ("public"."cpp_can_access_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_materials_update" ON "public"."cpp_company_materials" FOR UPDATE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_members" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_members_delete_owner" ON "public"."cpp_company_members" FOR DELETE TO "authenticated" USING ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_members_insert_owner" ON "public"."cpp_company_members" FOR INSERT TO "authenticated" WITH CHECK ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_members_select_self_or_owner" ON "public"."cpp_company_members" FOR SELECT TO "authenticated" USING (("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid")) OR (("user_id" = ( SELECT "auth"."uid"() AS "uid")) AND (("role" <> 'consultant'::"text") OR "public"."cpp_is_active_consultant_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "cpp_company_members_update_owner" ON "public"."cpp_company_members" FOR UPDATE TO "authenticated" USING ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_is_company_owner"("company_id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_page_sections" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_page_sections_delete_edit" ON "public"."cpp_company_page_sections" FOR DELETE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_page_sections_insert_edit" ON "public"."cpp_company_page_sections" FOR INSERT TO "authenticated" WITH CHECK ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_page_sections_select_access" ON "public"."cpp_company_page_sections" FOR SELECT TO "authenticated" USING ("public"."cpp_can_access_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_page_sections_update_edit" ON "public"."cpp_company_page_sections" FOR UPDATE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_position_research_fields" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_position_research_fields_delete" ON "public"."cpp_company_position_research_fields" FOR DELETE TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."cpp_company_positions" "p"
  WHERE (("p"."id" = "cpp_company_position_research_fields"."position_id") AND "public"."cpp_can_edit_company"("p"."company_id", ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "cpp_company_position_research_fields_insert" ON "public"."cpp_company_position_research_fields" FOR INSERT TO "authenticated" WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."cpp_company_positions" "p"
  WHERE (("p"."id" = "cpp_company_position_research_fields"."position_id") AND "public"."cpp_can_edit_company"("p"."company_id", ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "cpp_company_position_research_fields_select" ON "public"."cpp_company_position_research_fields" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."cpp_company_positions" "p"
  WHERE (("p"."id" = "cpp_company_position_research_fields"."position_id") AND "public"."cpp_can_access_company"("p"."company_id", ( SELECT "auth"."uid"() AS "uid"))))));



ALTER TABLE "public"."cpp_company_positions" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_positions_delete" ON "public"."cpp_company_positions" FOR DELETE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_positions_insert" ON "public"."cpp_company_positions" FOR INSERT TO "authenticated" WITH CHECK ((("created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "cpp_company_positions_select" ON "public"."cpp_company_positions" FOR SELECT TO "authenticated" USING ("public"."cpp_can_access_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_positions_update" ON "public"."cpp_company_positions" FOR UPDATE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_recruitment_fields" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_recruitment_fields_manage_members" ON "public"."cpp_company_recruitment_fields" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."cpp_company_recruitments" "r"
     JOIN "public"."cpp_companies" "c" ON (("c"."id" = "r"."company_id")))
  WHERE (("r"."id" = "cpp_company_recruitment_fields"."recruitment_id") AND (("c"."created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
           FROM "public"."cpp_company_members" "m"
          WHERE (("m"."company_id" = "c"."id") AND ("m"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("m"."role" = ANY (ARRAY['owner'::"text", 'editor'::"text"])))))))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."cpp_company_recruitments" "r"
     JOIN "public"."cpp_companies" "c" ON (("c"."id" = "r"."company_id")))
  WHERE (("r"."id" = "cpp_company_recruitment_fields"."recruitment_id") AND (("c"."created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
           FROM "public"."cpp_company_members" "m"
          WHERE (("m"."company_id" = "c"."id") AND ("m"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("m"."role" = ANY (ARRAY['owner'::"text", 'editor'::"text"]))))))))));



CREATE POLICY "cpp_company_recruitment_fields_select_published_anon" ON "public"."cpp_company_recruitment_fields" FOR SELECT TO "anon" USING ((EXISTS ( SELECT 1
   FROM ("public"."cpp_company_recruitments" "r"
     JOIN "public"."cpp_companies" "c" ON (("c"."id" = "r"."company_id")))
  WHERE (("r"."id" = "cpp_company_recruitment_fields"."recruitment_id") AND ("r"."status" = 'published'::"text") AND ("c"."visibility" = 'published'::"text")))));



CREATE POLICY "cpp_company_recruitment_fields_select_visible" ON "public"."cpp_company_recruitment_fields" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."cpp_company_recruitments" "r"
  WHERE (("r"."id" = "cpp_company_recruitment_fields"."recruitment_id") AND ((("r"."status" = 'published'::"text") AND (EXISTS ( SELECT 1
           FROM "public"."cpp_companies" "c"
          WHERE (("c"."id" = "r"."company_id") AND ("c"."visibility" = 'published'::"text"))))) OR (EXISTS ( SELECT 1
           FROM "public"."cpp_companies" "c"
          WHERE (("c"."id" = "r"."company_id") AND (("c"."created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
                   FROM "public"."cpp_company_members" "m"
                  WHERE (("m"."company_id" = "c"."id") AND ("m"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))))))))))));



ALTER TABLE "public"."cpp_company_recruitment_keywords" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_recruitment_keywords_manage_members" ON "public"."cpp_company_recruitment_keywords" TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM ("public"."cpp_company_recruitments" "r"
     JOIN "public"."cpp_companies" "c" ON (("c"."id" = "r"."company_id")))
  WHERE (("r"."id" = "cpp_company_recruitment_keywords"."recruitment_id") AND (("c"."created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
           FROM "public"."cpp_company_members" "m"
          WHERE (("m"."company_id" = "c"."id") AND ("m"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("m"."role" = ANY (ARRAY['owner'::"text", 'editor'::"text"])))))))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM ("public"."cpp_company_recruitments" "r"
     JOIN "public"."cpp_companies" "c" ON (("c"."id" = "r"."company_id")))
  WHERE (("r"."id" = "cpp_company_recruitment_keywords"."recruitment_id") AND (("c"."created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
           FROM "public"."cpp_company_members" "m"
          WHERE (("m"."company_id" = "c"."id") AND ("m"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("m"."role" = ANY (ARRAY['owner'::"text", 'editor'::"text"]))))))))));



CREATE POLICY "cpp_company_recruitment_keywords_select_published_anon" ON "public"."cpp_company_recruitment_keywords" FOR SELECT TO "anon" USING ((EXISTS ( SELECT 1
   FROM ("public"."cpp_company_recruitments" "r"
     JOIN "public"."cpp_companies" "c" ON (("c"."id" = "r"."company_id")))
  WHERE (("r"."id" = "cpp_company_recruitment_keywords"."recruitment_id") AND ("r"."status" = 'published'::"text") AND ("c"."visibility" = 'published'::"text")))));



CREATE POLICY "cpp_company_recruitment_keywords_select_visible" ON "public"."cpp_company_recruitment_keywords" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."cpp_company_recruitments" "r"
  WHERE (("r"."id" = "cpp_company_recruitment_keywords"."recruitment_id") AND ((("r"."status" = 'published'::"text") AND (EXISTS ( SELECT 1
           FROM "public"."cpp_companies" "c"
          WHERE (("c"."id" = "r"."company_id") AND ("c"."visibility" = 'published'::"text"))))) OR (EXISTS ( SELECT 1
           FROM "public"."cpp_companies" "c"
          WHERE (("c"."id" = "r"."company_id") AND (("c"."created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
                   FROM "public"."cpp_company_members" "m"
                  WHERE (("m"."company_id" = "c"."id") AND ("m"."user_id" = ( SELECT "auth"."uid"() AS "uid"))))))))))))));



ALTER TABLE "public"."cpp_company_recruitments" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_company_recruitments_delete_members" ON "public"."cpp_company_recruitments" FOR DELETE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "cpp_company_recruitments_insert_members" ON "public"."cpp_company_recruitments" FOR INSERT TO "authenticated" WITH CHECK ((("created_by_user_id" = ( SELECT "auth"."uid"() AS "uid")) AND "public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "cpp_company_recruitments_select_own_or_published" ON "public"."cpp_company_recruitments" FOR SELECT TO "authenticated" USING (((("status" = 'published'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."cpp_companies" "c"
  WHERE (("c"."id" = "cpp_company_recruitments"."company_id") AND ("c"."visibility" = 'published'::"text"))))) OR "public"."cpp_can_access_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))));



CREATE POLICY "cpp_company_recruitments_select_published_anon" ON "public"."cpp_company_recruitments" FOR SELECT TO "anon" USING ((("status" = 'published'::"text") AND (EXISTS ( SELECT 1
   FROM "public"."cpp_companies" "c"
  WHERE (("c"."id" = "cpp_company_recruitments"."company_id") AND ("c"."visibility" = 'published'::"text"))))));



CREATE POLICY "cpp_company_recruitments_update_members" ON "public"."cpp_company_recruitments" FOR UPDATE TO "authenticated" USING ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid"))) WITH CHECK ("public"."cpp_can_edit_company"("company_id", ( SELECT "auth"."uid"() AS "uid")));



ALTER TABLE "public"."cpp_company_registration_invites" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_consultant_active_company" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_live_call_notes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_live_event_attendees" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_live_event_calls" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_live_event_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_live_events" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_matching_test_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."cpp_private_contacts" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_private_contacts_delete_own" ON "public"."cpp_private_contacts" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_private_contacts_insert_own" ON "public"."cpp_private_contacts" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_private_contacts_select_own" ON "public"."cpp_private_contacts" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_private_contacts_update_own" ON "public"."cpp_private_contacts" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_profile_history" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_profile_history_delete_own" ON "public"."cpp_profile_history" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profile_history_insert_own" ON "public"."cpp_profile_history" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profile_history_select_authorized" ON "public"."cpp_profile_history" FOR SELECT TO "authenticated" USING ("cpp_security"."can_read_researcher"("user_id"));



CREATE POLICY "cpp_profile_history_update_own" ON "public"."cpp_profile_history" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_profile_keywords" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_profile_keywords_delete_own" ON "public"."cpp_profile_keywords" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profile_keywords_insert_own" ON "public"."cpp_profile_keywords" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profile_keywords_select_authorized" ON "public"."cpp_profile_keywords" FOR SELECT TO "authenticated" USING ("cpp_security"."can_read_researcher"("user_id"));



CREATE POLICY "cpp_profile_keywords_update_own" ON "public"."cpp_profile_keywords" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_profile_research_fields" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_profile_research_fields_delete_own" ON "public"."cpp_profile_research_fields" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profile_research_fields_insert_own" ON "public"."cpp_profile_research_fields" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profile_research_fields_select_authorized" ON "public"."cpp_profile_research_fields" FOR SELECT TO "authenticated" USING ("cpp_security"."can_read_researcher"("user_id"));



CREATE POLICY "cpp_profile_research_fields_update_own" ON "public"."cpp_profile_research_fields" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_profiles_delete_own" ON "public"."cpp_profiles" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profiles_insert_own" ON "public"."cpp_profiles" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_profiles_select_authorized" ON "public"."cpp_profiles" FOR SELECT TO "authenticated" USING ("cpp_security"."can_read_researcher"("user_id"));



CREATE POLICY "cpp_profiles_update_own" ON "public"."cpp_profiles" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_publications" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_publications_delete_own" ON "public"."cpp_publications" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_publications_insert_own" ON "public"."cpp_publications" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_publications_select_authorized" ON "public"."cpp_publications" FOR SELECT TO "authenticated" USING ("cpp_security"."can_read_researcher"("user_id"));



CREATE POLICY "cpp_publications_update_own" ON "public"."cpp_publications" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_research_fields" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_research_fields_public_read" ON "public"."cpp_research_fields" FOR SELECT TO "authenticated", "anon" USING (true);



ALTER TABLE "public"."cpp_research_summaries" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_research_summaries_delete_own" ON "public"."cpp_research_summaries" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_research_summaries_insert_own" ON "public"."cpp_research_summaries" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "cpp_research_summaries_select_authorized" ON "public"."cpp_research_summaries" FOR SELECT TO "authenticated" USING ("cpp_security"."can_read_researcher"("user_id"));



CREATE POLICY "cpp_research_summaries_update_own" ON "public"."cpp_research_summaries" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."cpp_researcher_announcements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_researcher_announcements_read" ON "public"."cpp_researcher_announcements" FOR SELECT TO "authenticated" USING ((( SELECT "cpp_private"."researcher_news_can_read"() AS "researcher_news_can_read") AND (("status" = 'published'::"text") OR ( SELECT "cpp_private"."alumni_is_admin"() AS "alumni_is_admin"))));



ALTER TABLE "public"."cpp_staff_users" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "cpp_staff_users_select_self" ON "public"."cpp_staff_users" FOR SELECT TO "authenticated" USING (("user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "follows_delete_own" ON "public"."parari_author_follows" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "follower_user_id"));



CREATE POLICY "follows_insert_own" ON "public"."parari_author_follows" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "follower_user_id"));



CREATE POLICY "follows_select_own" ON "public"."parari_author_follows" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "follower_user_id"));



ALTER TABLE "public"."form_submissions" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."forms" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "hide_class_events_from_direct_access" ON "public"."applications" AS RESTRICTIVE TO "authenticated", "anon" USING (("class_event_school_id" IS NULL)) WITH CHECK (("class_event_school_id" IS NULL));



ALTER TABLE "public"."live_member_preferences" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."live_open_talk_queue" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."live_room_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."live_room_messages" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."live_rooms" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."matching_conversation_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."membership_join_requests" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."membership_members" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."membership_organizations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."membership_recruitments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."membership_works" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."memberships" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."message_thread_contexts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."message_threads" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."messages" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "owner_delete_own" ON "public"."parari_books" FOR DELETE USING (("auth"."uid"() = "owner"));



CREATE POLICY "owner_insert_own" ON "public"."parari_books" FOR INSERT WITH CHECK (("auth"."uid"() = "owner"));



CREATE POLICY "owner_read" ON "public"."commerce_work_access" FOR SELECT TO "authenticated" USING (("owner_user_id" = ( SELECT "auth"."uid"() AS "uid")));



CREATE POLICY "owner_select_commerce_entitlements" ON "public"."commerce_entitlements" FOR SELECT TO "authenticated" USING ((EXISTS ( SELECT 1
   FROM "public"."commerce_products" "p"
  WHERE (("p"."id" = "commerce_entitlements"."product_id") AND ("p"."owner_user_id" = ( SELECT "auth"."uid"() AS "uid"))))));



CREATE POLICY "owner_select_commerce_purchases" ON "public"."commerce_purchases" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "owner_user_id"));



CREATE POLICY "owner_select_commerce_refunds" ON "public"."commerce_refunds" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "owner_user_id"));



CREATE POLICY "owner_select_own" ON "public"."parari_books" FOR SELECT USING (("auth"."uid"() = "owner"));



CREATE POLICY "owner_select_own_commerce_products" ON "public"."commerce_products" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "owner_user_id"));



CREATE POLICY "owner_select_platform_fee_ledger" ON "public"."commerce_platform_fee_ledger" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "owner_user_id"));



CREATE POLICY "owner_update_own" ON "public"."parari_books" FOR UPDATE USING (("auth"."uid"() = "owner")) WITH CHECK (("auth"."uid"() = "owner"));



CREATE POLICY "paid_source_author_only" ON "public"."parari_books" AS RESTRICTIVE FOR SELECT TO "authenticated" USING (((COALESCE("content", ''::"text") !~* '\[PAYWALL'::"text") OR ("owner" = ( SELECT "auth"."uid"() AS "uid")) OR (EXISTS ( SELECT 1
   FROM "public"."parari_work_collaborators" "c"
  WHERE (("c"."work_id" = "parari_books"."id") AND ("c"."user_id" = ( SELECT "auth"."uid"() AS "uid")) AND ("c"."role" = 'editor'::"text"))))));



CREATE POLICY "paid_source_no_anonymous" ON "public"."parari_books" AS RESTRICTIVE FOR SELECT TO "anon" USING ((COALESCE("content", ''::"text") !~* '\[PAYWALL'::"text"));



ALTER TABLE "public"."parari_announcement_states" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "parari_announcement_states_delete_own" ON "public"."parari_announcement_states" FOR DELETE TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "parari_announcement_states_insert_own" ON "public"."parari_announcement_states" FOR INSERT TO "authenticated" WITH CHECK (("user_id" = "auth"."uid"()));



CREATE POLICY "parari_announcement_states_select_own" ON "public"."parari_announcement_states" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



CREATE POLICY "parari_announcement_states_update_own" ON "public"."parari_announcement_states" FOR UPDATE TO "authenticated" USING (("user_id" = "auth"."uid"())) WITH CHECK (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."parari_announcements" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "parari_announcements_delete_staff" ON "public"."parari_announcements" FOR DELETE TO "authenticated" USING ("public"."parari_is_staff"("auth"."uid"()));



CREATE POLICY "parari_announcements_insert_staff" ON "public"."parari_announcements" FOR INSERT TO "authenticated" WITH CHECK (("public"."parari_is_staff"("auth"."uid"()) AND ("created_by" = "auth"."uid"())));



CREATE POLICY "parari_announcements_select" ON "public"."parari_announcements" FOR SELECT TO "authenticated" USING (("public"."parari_is_staff"("auth"."uid"()) OR (("status" = 'published'::"text") AND ("published_at" IS NOT NULL) AND ("published_at" <= "now"()))));



CREATE POLICY "parari_announcements_update_staff" ON "public"."parari_announcements" FOR UPDATE TO "authenticated" USING ("public"."parari_is_staff"("auth"."uid"())) WITH CHECK ("public"."parari_is_staff"("auth"."uid"()));



ALTER TABLE "public"."parari_author_follows" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_books" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_english_dictionary" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_english_dictionary_history" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_library_categories" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_library_category_items" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_reading_states" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_social_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "parari_social_profiles_insert_own" ON "public"."parari_social_profiles" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "parari_social_profiles_select_authenticated" ON "public"."parari_social_profiles" FOR SELECT TO "authenticated" USING (true);



CREATE POLICY "parari_social_profiles_update_own" ON "public"."parari_social_profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."parari_staff_users" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "parari_staff_users_select_self" ON "public"."parari_staff_users" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."parari_superusers" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "parari_superusers_select_self" ON "public"."parari_superusers" FOR SELECT TO "authenticated" USING (("user_id" = "auth"."uid"()));



ALTER TABLE "public"."parari_work_categories" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "parari_work_categories_delete_own" ON "public"."parari_work_categories" FOR DELETE TO "authenticated" USING (("owner" = "auth"."uid"()));



CREATE POLICY "parari_work_categories_insert_own" ON "public"."parari_work_categories" FOR INSERT TO "authenticated" WITH CHECK (("owner" = "auth"."uid"()));



CREATE POLICY "parari_work_categories_select_own" ON "public"."parari_work_categories" FOR SELECT TO "authenticated" USING (("owner" = "auth"."uid"()));



CREATE POLICY "parari_work_categories_update_own" ON "public"."parari_work_categories" FOR UPDATE TO "authenticated" USING (("owner" = "auth"."uid"())) WITH CHECK (("owner" = "auth"."uid"()));



ALTER TABLE "public"."parari_work_category_links" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "parari_work_category_links_delete_own" ON "public"."parari_work_category_links" FOR DELETE TO "authenticated" USING (("owner" = "auth"."uid"()));



CREATE POLICY "parari_work_category_links_insert_own" ON "public"."parari_work_category_links" FOR INSERT TO "authenticated" WITH CHECK ((("owner" = "auth"."uid"()) AND (EXISTS ( SELECT 1
   FROM "public"."parari_work_categories" "c"
  WHERE (("c"."id" = "parari_work_category_links"."category_id") AND ("c"."owner" = "auth"."uid"())))) AND ((EXISTS ( SELECT 1
   FROM "public"."parari_books" "b"
  WHERE (("b"."id" = "parari_work_category_links"."work_id") AND ("b"."owner" = "auth"."uid"()) AND (COALESCE("b"."is_deleted", false) = false)))) OR (EXISTS ( SELECT 1
   FROM ("public"."user_shelf_items" "si"
     JOIN "public"."user_shelves" "s" ON (("s"."id" = "si"."shelf_id")))
  WHERE (("si"."book_id" = "parari_work_category_links"."work_id") AND ("s"."user_id" = "auth"."uid"())))) OR (EXISTS ( SELECT 1
   FROM "public"."user_bookshelf" "ub"
  WHERE (("ub"."book_id" = "parari_work_category_links"."work_id") AND ("ub"."user_id" = "auth"."uid"())))))));



CREATE POLICY "parari_work_category_links_select_own" ON "public"."parari_work_category_links" FOR SELECT TO "authenticated" USING (("owner" = "auth"."uid"()));



ALTER TABLE "public"."parari_work_collaborators" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_work_edit_locks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."parari_work_stars" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "party_select_commerce_subscription_checkouts" ON "public"."commerce_subscription_checkouts" FOR SELECT TO "authenticated" USING (((( SELECT "auth"."uid"() AS "uid") = "buyer_user_id") OR (( SELECT "auth"."uid"() AS "uid") = "owner_user_id")));



CREATE POLICY "party_select_commerce_subscriptions" ON "public"."commerce_subscriptions" FOR SELECT TO "authenticated" USING (((( SELECT "auth"."uid"() AS "uid") = "buyer_user_id") OR (( SELECT "auth"."uid"() AS "uid") = "owner_user_id")));



ALTER TABLE "public"."profile_links" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "profiles_insert_own" ON "public"."profiles" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "profiles_select_own" ON "public"."profiles" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "profiles_select_public" ON "public"."profiles" FOR SELECT TO "authenticated", "anon" USING (("username" IS NOT NULL));



CREATE POLICY "profiles_update_own" ON "public"."profiles" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "public_select_active_commerce_products" ON "public"."commerce_products" FOR SELECT TO "authenticated", "anon" USING (("active" AND (("product_type" <> 'work'::"text") OR ("listing_visibility" IS NULL) OR ("listing_visibility" = 'public'::"text"))));



CREATE POLICY "reading_delete_own" ON "public"."parari_reading_states" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "reading_insert_own" ON "public"."parari_reading_states" FOR INSERT TO "authenticated" WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (EXISTS ( SELECT 1
   FROM "public"."parari_books" "b"
  WHERE (("b"."id" = "parari_reading_states"."work_id") AND ("b"."is_deleted" IS DISTINCT FROM true) AND (("b"."owner" = ( SELECT "auth"."uid"() AS "uid")) OR ("b"."visibility" = 'public'::"text")))))));



CREATE POLICY "reading_select_own" ON "public"."parari_reading_states" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "reading_update_own" ON "public"."parari_reading_states" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (EXISTS ( SELECT 1
   FROM "public"."parari_books" "b"
  WHERE (("b"."id" = "parari_reading_states"."work_id") AND ("b"."is_deleted" IS DISTINCT FROM true) AND (("b"."owner" = ( SELECT "auth"."uid"() AS "uid")) OR ("b"."visibility" = 'public'::"text")))))));



ALTER TABLE "public"."school_admission_applications" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_admission_cases" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_admission_settings" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_attendance" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_class_assignments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_class_makeups" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_class_monthly_schedules" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_class_product_designs" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_class_products" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_class_surcharge_receipts" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_class_visit_reservations" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_classes" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_enrollments" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_recruitment" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_recruitment_blocks" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_recruitment_offers" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."school_recruitment_slots" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."seller_disclosures" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."square_connections" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."square_oauth_states" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."square_webhook_events" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "stars_delete_own" ON "public"."parari_work_stars" FOR DELETE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "stars_insert_own" ON "public"."parari_work_stars" FOR INSERT TO "authenticated" WITH CHECK (((( SELECT "auth"."uid"() AS "uid") = "user_id") AND (EXISTS ( SELECT 1
   FROM "public"."parari_books" "b"
  WHERE (("b"."id" = "parari_work_stars"."work_id") AND ("b"."is_deleted" IS DISTINCT FROM true) AND (("b"."owner" = ( SELECT "auth"."uid"() AS "uid")) OR ("b"."visibility" = 'public'::"text")))))));



CREATE POLICY "stars_select_own" ON "public"."parari_work_stars" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."user_billing" ENABLE ROW LEVEL SECURITY;


ALTER TABLE "public"."user_bookshelf" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_bookshelf_delete_own" ON "public"."user_bookshelf" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "user_bookshelf_insert_own" ON "public"."user_bookshelf" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "user_bookshelf_select_own" ON "public"."user_bookshelf" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "user_bookshelf_update_own" ON "public"."user_bookshelf" FOR UPDATE USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."user_private_profiles" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_private_profiles_insert_self" ON "public"."user_private_profiles" FOR INSERT TO "authenticated" WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "user_private_profiles_select_self" ON "public"."user_private_profiles" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "user_private_profiles_update_self" ON "public"."user_private_profiles" FOR UPDATE TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id")) WITH CHECK ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



CREATE POLICY "user_select_own_commerce_entitlements" ON "public"."commerce_entitlements" FOR SELECT TO "authenticated" USING ((( SELECT "auth"."uid"() AS "uid") = "user_id"));



ALTER TABLE "public"."user_shelf_items" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_shelf_items_delete_own" ON "public"."user_shelf_items" FOR DELETE USING ((EXISTS ( SELECT 1
   FROM "public"."user_shelves" "s"
  WHERE (("s"."id" = "user_shelf_items"."shelf_id") AND ("s"."user_id" = "auth"."uid"())))));



CREATE POLICY "user_shelf_items_insert_own" ON "public"."user_shelf_items" FOR INSERT WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_shelves" "s"
  WHERE (("s"."id" = "user_shelf_items"."shelf_id") AND ("s"."user_id" = "auth"."uid"())))));



CREATE POLICY "user_shelf_items_select_own" ON "public"."user_shelf_items" FOR SELECT USING ((EXISTS ( SELECT 1
   FROM "public"."user_shelves" "s"
  WHERE (("s"."id" = "user_shelf_items"."shelf_id") AND ("s"."user_id" = "auth"."uid"())))));



CREATE POLICY "user_shelf_items_update_own" ON "public"."user_shelf_items" FOR UPDATE USING ((EXISTS ( SELECT 1
   FROM "public"."user_shelves" "s"
  WHERE (("s"."id" = "user_shelf_items"."shelf_id") AND ("s"."user_id" = "auth"."uid"()))))) WITH CHECK ((EXISTS ( SELECT 1
   FROM "public"."user_shelves" "s"
  WHERE (("s"."id" = "user_shelf_items"."shelf_id") AND ("s"."user_id" = "auth"."uid"())))));



ALTER TABLE "public"."user_shelves" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "user_shelves_delete_own" ON "public"."user_shelves" FOR DELETE USING (("auth"."uid"() = "user_id"));



CREATE POLICY "user_shelves_insert_own" ON "public"."user_shelves" FOR INSERT WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "user_shelves_select_own" ON "public"."user_shelves" FOR SELECT USING (("auth"."uid"() = "user_id"));



CREATE POLICY "user_shelves_update_own" ON "public"."user_shelves" FOR UPDATE USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));



ALTER TABLE "public"."user_workspace_preferences" ENABLE ROW LEVEL SECURITY;


CREATE POLICY "workspace_preferences_insert_own" ON "public"."user_workspace_preferences" FOR INSERT TO "authenticated" WITH CHECK (("auth"."uid"() = "user_id"));



CREATE POLICY "workspace_preferences_select_own" ON "public"."user_workspace_preferences" FOR SELECT TO "authenticated" USING (("auth"."uid"() = "user_id"));



CREATE POLICY "workspace_preferences_update_own" ON "public"."user_workspace_preferences" FOR UPDATE TO "authenticated" USING (("auth"."uid"() = "user_id")) WITH CHECK (("auth"."uid"() = "user_id"));





ALTER PUBLICATION "supabase_realtime" OWNER TO "postgres";






GRANT USAGE ON SCHEMA "cpp_security" TO "authenticated";



GRANT USAGE ON SCHEMA "private" TO "authenticated";
GRANT USAGE ON SCHEMA "private" TO "anon";



GRANT USAGE ON SCHEMA "public" TO "postgres";
GRANT USAGE ON SCHEMA "public" TO "anon";
GRANT USAGE ON SCHEMA "public" TO "authenticated";
GRANT USAGE ON SCHEMA "public" TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey16_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey16_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey16_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey16_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey16_out"("public"."gbtreekey16") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey16_out"("public"."gbtreekey16") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey16_out"("public"."gbtreekey16") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey16_out"("public"."gbtreekey16") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey2_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey2_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey2_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey2_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey2_out"("public"."gbtreekey2") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey2_out"("public"."gbtreekey2") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey2_out"("public"."gbtreekey2") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey2_out"("public"."gbtreekey2") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey32_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey32_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey32_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey32_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey32_out"("public"."gbtreekey32") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey32_out"("public"."gbtreekey32") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey32_out"("public"."gbtreekey32") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey32_out"("public"."gbtreekey32") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey4_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey4_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey4_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey4_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey4_out"("public"."gbtreekey4") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey4_out"("public"."gbtreekey4") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey4_out"("public"."gbtreekey4") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey4_out"("public"."gbtreekey4") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey8_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey8_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey8_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey8_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey8_out"("public"."gbtreekey8") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey8_out"("public"."gbtreekey8") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey8_out"("public"."gbtreekey8") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey8_out"("public"."gbtreekey8") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey_var_in"("cstring") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey_var_in"("cstring") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey_var_in"("cstring") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey_var_in"("cstring") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbtreekey_var_out"("public"."gbtreekey_var") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbtreekey_var_out"("public"."gbtreekey_var") TO "anon";
GRANT ALL ON FUNCTION "public"."gbtreekey_var_out"("public"."gbtreekey_var") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbtreekey_var_out"("public"."gbtreekey_var") TO "service_role";



REVOKE ALL ON FUNCTION "cpp_private"."alumni_can_read"() FROM PUBLIC;
GRANT ALL ON FUNCTION "cpp_private"."alumni_can_read"() TO "authenticated";



REVOKE ALL ON FUNCTION "cpp_private"."alumni_is_admin"() FROM PUBLIC;
GRANT ALL ON FUNCTION "cpp_private"."alumni_is_admin"() TO "authenticated";



REVOKE ALL ON FUNCTION "cpp_private"."cpp_live_gate_open"("p_user_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."enforce_alumni_profile_visibility"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."initialize_alumni_participation"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."is_operator_account"("p_user_id" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."live_event_can_enter"("p_event" "uuid", "p_user" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."message_eligible"("p_user" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."message_pair_lock"("p_other" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."protect_mode_owner"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."require_admin_mode"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."require_message_user"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."researcher_missing_fields"("p_user" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."researcher_news_can_read"() FROM PUBLIC;
GRANT ALL ON FUNCTION "cpp_private"."researcher_news_can_read"() TO "authenticated";



REVOKE ALL ON FUNCTION "cpp_private"."researcher_registration_changed"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_private"."sync_researcher_membership"("p_user" "uuid") FROM PUBLIC;



REVOKE ALL ON FUNCTION "cpp_security"."can_read_researcher"("p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "cpp_security"."can_read_researcher"("p_user" "uuid") TO "authenticated";






















































































































































REVOKE ALL ON FUNCTION "parari_internal"."require_free_before_studio_pause"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "private"."add_work_to_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."add_work_to_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "private"."can_access_membership_work"("p_book_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."can_access_membership_work"("p_book_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "private"."can_access_membership_work"("p_book_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "private"."enforce_profile_collection_limit"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "private"."enforce_profile_link_limit"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "private"."enforce_web_work_limit"() FROM PUBLIC;



REVOKE ALL ON FUNCTION "private"."is_cpp_alumni_member"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."is_cpp_alumni_member"("p_user_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "private"."parari_can_upload_image"("p_name" "text", "p_metadata" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."parari_can_upload_image"("p_name" "text", "p_metadata" "jsonb") TO "authenticated";



REVOKE ALL ON FUNCTION "private"."remove_work_from_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "private"."remove_work_from_membership_internal"("p_membership_id" "uuid", "p_book_id" "uuid") TO "authenticated";



REVOKE ALL ON FUNCTION "public"."add_class_a_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."add_class_a_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."add_school_slot_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid", "p_class" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."add_school_slot_member"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_name" "text", "p_user" "uuid", "p_class" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."add_work_to_membership"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."add_work_to_membership"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."add_work_to_membership"("p_membership_id" "uuid", "p_book_id" "uuid", "p_organization_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."apply_commerce_square_refund"("p_purchase_id" "uuid", "p_refund_id" "text", "p_amount" numeric, "p_currency" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."apply_commerce_square_refund"("p_purchase_id" "uuid", "p_refund_id" "text", "p_amount" numeric, "p_currency" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."apply_school_admission"("p_application" "uuid", "p_user" "uuid", "p_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."apply_school_admission"("p_application" "uuid", "p_user" "uuid", "p_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."available_class_recruitment_slots"("p_school" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."available_class_recruitment_slots"("p_school" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."book_school_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."book_school_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."book_school_offer_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text", "p_offer" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."book_school_offer_intake"("p_public" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_agreement" "text", "p_phone" "text", "p_offer" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."bump_parari_book_revision"() TO "anon";
GRANT ALL ON FUNCTION "public"."bump_parari_book_revision"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."bump_parari_book_revision"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cancel_application_check_in_start_atomic"("p_application_id" "uuid", "p_occurrence_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cancel_application_check_in_start_atomic"("p_application_id" "uuid", "p_occurrence_id" "uuid") TO "service_role";



GRANT ALL ON TABLE "public"."application_entries" TO "anon";
GRANT ALL ON TABLE "public"."application_entries" TO "authenticated";
GRANT ALL ON TABLE "public"."application_entries" TO "service_role";



REVOKE ALL ON FUNCTION "public"."cancel_application_entry_atomic"("p_entry_id" "uuid", "p_expected_status" "text", "p_target_status" "text", "p_user_id" "uuid", "p_cancellation_token" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cancel_application_entry_atomic"("p_entry_id" "uuid", "p_expected_status" "text", "p_target_status" "text", "p_user_id" "uuid", "p_cancellation_token" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."capture_class_direct_completion"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."capture_class_direct_completion"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cash_dist"("money", "money") TO "postgres";
GRANT ALL ON FUNCTION "public"."cash_dist"("money", "money") TO "anon";
GRANT ALL ON FUNCTION "public"."cash_dist"("money", "money") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cash_dist"("money", "money") TO "service_role";



REVOKE ALL ON FUNCTION "public"."check_class_event_entry"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."check_class_event_entry"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."choose_class_from_front"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."choose_class_from_front"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."choose_class_member_from_front"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."choose_class_member_from_front"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_a_guard_active_enrollment"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_a_guard_active_enrollment"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_a_guard_new_class"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_a_guard_new_class"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_briefing_available"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer, "p_slot" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_briefing_available"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer, "p_slot" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_event_member"("p_school" "uuid", "p_classes" "jsonb", "p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_event_member"("p_school" "uuid", "p_classes" "jsonb", "p_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_fixed_seat_count"("p_school" "uuid", "p_class" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_fixed_seat_count"("p_school" "uuid", "p_class" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_fixed_seat_count_on"("p_school" "uuid", "p_class" "uuid", "p_day" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_fixed_seat_count_on"("p_school" "uuid", "p_class" "uuid", "p_day" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_member_access"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_member_access"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_participant_members"("p_actor" "uuid", "p_school" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_participant_members"("p_actor" "uuid", "p_school" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_product_for_slot"("p_school" "uuid", "p_class" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_product_for_slot"("p_school" "uuid", "p_class" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_recruitment_calendar"("p_school" "uuid", "p_start" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_recruitment_calendar"("p_school" "uuid", "p_start" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_recurrences"("p_school" "uuid", "p_day" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_recurrences"("p_school" "uuid", "p_day" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_runs_on"("p_first" "date", "p_cadence" "text", "p_day" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_runs_on"("p_first" "date", "p_cadence" "text", "p_day" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_slot_in_booking_window"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_slot_in_booking_window"("p_school" "uuid", "p_start" timestamp with time zone, "p_duration" integer, "p_weeks" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."class_visit_surcharge"("p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_makeup" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."class_visit_surcharge"("p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_makeup" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."close_archived_class_events"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."close_archived_class_events"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."complete_application_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."complete_application_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."complete_commerce_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."complete_commerce_square_payment"("p_order_id" "text", "p_payment_id" "text", "p_amount" numeric, "p_currency" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."complete_direct_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid", "p_start" "date", "p_receipt" boolean, "p_auto" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."complete_direct_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid", "p_start" "date", "p_receipt" boolean, "p_auto" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."confirm_class_registration"("p_token" "uuid", "p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_class_registration"("p_token" "uuid", "p_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."confirm_class_visit_surcharge"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."confirm_class_visit_surcharge"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."connect_and_complete_class_registration"("p_token" "uuid", "p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."connect_and_complete_class_registration"("p_token" "uuid", "p_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_accept_company_consultant_invite"("p_token" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_accept_company_consultant_invite"("p_token" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_accept_company_consultant_invite"("p_token" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_add_mode_user"("p_username" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_add_mode_user"("p_username" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_add_mode_user"("p_username" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_admin_deferred_research_evidence"("p_search" "text", "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_admin_deferred_research_evidence"("p_search" "text", "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_admin_deferred_research_evidence"("p_search" "text", "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_admin_list_matching_test_users"("p_query" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_admin_list_matching_test_users"("p_query" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_admin_list_matching_test_users"("p_query" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_admin_list_matching_test_users"("p_query" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_admin_researchers"("p_search" "text", "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_admin_researchers"("p_search" "text", "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_admin_researchers"("p_search" "text", "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_admin_set_matching_test_membership"("p_target_user_id" "uuid", "p_side" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_admin_set_matching_test_membership"("p_target_user_id" "uuid", "p_side" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_admin_set_matching_test_membership"("p_target_user_id" "uuid", "p_side" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_admin_set_matching_test_membership"("p_target_user_id" "uuid", "p_side" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_community_context"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_community_context"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_community_context"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_community_members"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_community_members"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_community_members"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_delete_update"("p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_delete_update"("p_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_delete_update"("p_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_feed"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_feed"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_feed"("p_user_id" "uuid", "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_message_activity"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_message_activity"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_message_activity"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_moderate_update"("p_id" "uuid", "p_hidden" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_moderate_update"("p_id" "uuid", "p_hidden" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_moderate_update"("p_id" "uuid", "p_hidden" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_participation_status"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_participation_status"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_participation_status"() TO "service_role";



GRANT ALL ON TABLE "public"."cpp_alumni_participations" TO "anon";
GRANT ALL ON TABLE "public"."cpp_alumni_participations" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_alumni_participations" TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_replace_participations"("p_participations" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_replace_participations"("p_participations" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_replace_participations"("p_participations" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_save_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_save_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_save_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_save_update"("p_body" "text", "p_work_url" "text", "p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_save_update"("p_body" "text", "p_work_url" "text", "p_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_save_update"("p_body" "text", "p_work_url" "text", "p_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_alumni_test_account"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_alumni_test_account"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_alumni_test_account"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_begin_researcher_registration"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_begin_researcher_registration"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_begin_researcher_registration"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_can_access_company"("p_company_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_can_access_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_can_access_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_can_access_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_can_edit_company"("p_company_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_can_edit_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_can_edit_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_can_edit_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_can_join_live_topic"("p_topic" "text", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_can_join_live_topic"("p_topic" "text", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_can_join_live_topic"("p_topic" "text", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_check_company_registration_code"("p_code" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_check_company_registration_code"("p_code" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_check_company_registration_code"("p_code" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_check_company_registration_code"("p_code" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_compact_research_summary_slots"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_compact_research_summary_slots"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_compact_research_summary_slots"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_company_page_sections_set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_company_page_sections_set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_company_page_sections_set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_create_company_consultant_invite"("p_company_id" "uuid", "p_access_days" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_create_company_consultant_invite"("p_company_id" "uuid", "p_access_days" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_create_company_consultant_invite"("p_company_id" "uuid", "p_access_days" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_create_company_registration_code"("p_company_name_hint" "text", "p_valid_days" integer, "p_note" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_create_company_registration_code"("p_company_name_hint" "text", "p_valid_days" integer, "p_note" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_create_company_registration_code"("p_company_name_hint" "text", "p_valid_days" integer, "p_note" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_create_company_registration_code"("p_company_name_hint" "text", "p_valid_days" integer, "p_note" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_guard_company_consultant_update"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_guard_company_consultant_update"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_guard_company_consultant_update"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_is_active_consultant_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_is_active_consultant_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_is_active_consultant_company"("p_company_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_is_company_creator"("p_company_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_is_company_creator"("p_company_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_is_company_creator"("p_company_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_is_company_creator"("p_company_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_is_company_owner"("p_company_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_is_company_owner"("p_company_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_is_company_owner"("p_company_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_is_company_owner"("p_company_id" "uuid", "p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_is_staff"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_is_staff"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_is_staff"("p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_list_company_consultants"("p_company_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_list_company_consultants"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_list_company_consultants"("p_company_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_list_company_registration_codes"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_list_company_registration_codes"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_list_company_registration_codes"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_list_company_registration_codes"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_list_my_consultant_companies"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_list_my_consultant_companies"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_list_my_consultant_companies"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_acknowledge_knock"("p_request_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_acknowledge_knock"("p_request_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_acknowledge_knock"("p_request_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_active_threads"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_active_threads"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_active_threads"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_active_threads"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_active_threads_timed"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_active_threads_timed"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_active_threads_timed"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_cancel_conversation_request"("p_request_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_conversation_request"("p_request_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_conversation_request"("p_request_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_conversation_request"("p_request_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_cancel_open_talk"("p_queue_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_open_talk"("p_queue_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_open_talk"("p_queue_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_cancel_person_queue"("p_queue_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_person_queue"("p_queue_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_person_queue"("p_queue_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_cancel_person_queue"("p_queue_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_conversation_map"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_conversation_map"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_conversation_map"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_conversation_map"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_create_development_event"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_create_development_event"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_create_development_event"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_create_event"("p_title" "text", "p_starts_at" timestamp with time zone, "p_ends_at" timestamp with time zone, "p_audience" "text"[], "p_timezone" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_create_event"("p_title" "text", "p_starts_at" timestamp with time zone, "p_ends_at" timestamp with time zone, "p_audience" "text"[], "p_timezone" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_create_event"("p_title" "text", "p_starts_at" timestamp with time zone, "p_ends_at" timestamp with time zone, "p_audience" "text"[], "p_timezone" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_create_group_room"("p_member_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_create_group_room"("p_member_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_create_group_room"("p_member_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_end_conversation"("p_thread_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_end_conversation"("p_thread_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_end_conversation"("p_thread_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_enter"("p_minutes" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_enter"("p_minutes" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_enter"("p_minutes" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_enter"("p_minutes" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_enter_as"("p_minutes" integer, "p_availability" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_enter_as"("p_minutes" integer, "p_availability" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_enter_as"("p_minutes" integer, "p_availability" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_enter_as"("p_minutes" integer, "p_availability" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_access"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_access"("p_event_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_access"("p_event_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_chat"("p_call_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_chat"("p_call_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_chat"("p_call_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_end_call"("p_call_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_end_call"("p_call_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_end_call"("p_call_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_join"("p_event_id" "uuid", "p_active" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_join"("p_event_id" "uuid", "p_active" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_join"("p_event_id" "uuid", "p_active" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_my_calls"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_my_calls"("p_event_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_my_calls"("p_event_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_namecard"("p_event_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_namecard"("p_event_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_namecard"("p_event_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_request"("p_event_id" "uuid", "p_target_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_request"("p_event_id" "uuid", "p_target_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_request"("p_event_id" "uuid", "p_target_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_respond"("p_call_id" "uuid", "p_accept" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_respond"("p_call_id" "uuid", "p_accept" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_respond"("p_call_id" "uuid", "p_accept" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_roster"("p_event_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_roster"("p_event_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_roster"("p_event_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_event_send"("p_call_id" "uuid", "p_body" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_event_send"("p_call_id" "uuid", "p_body" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_event_send"("p_call_id" "uuid", "p_body" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_extend_conversation"("p_thread_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_extend_conversation"("p_thread_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_extend_conversation"("p_thread_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_extend_stay"("p_minutes" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_extend_stay"("p_minutes" integer) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_extend_stay"("p_minutes" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_extend_stay"("p_minutes" integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_group_messages"("p_room_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_group_messages"("p_room_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_group_messages"("p_room_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_group_rooms"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_group_rooms"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_group_rooms"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_heartbeat"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_heartbeat"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_heartbeat"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_heartbeat"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_initialize_session_timing"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_initialize_session_timing"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_initialize_session_timing"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_is_user_busy"("p_membership_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_is_user_busy"("p_membership_id" "uuid", "p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_is_user_busy"("p_membership_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_is_user_busy"("p_membership_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_join_open_room"("p_room_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_join_open_room"("p_room_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_join_open_room"("p_room_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_join_open_room"("p_room_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_join_open_talk"("p_host_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_join_open_talk"("p_host_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_join_open_talk"("p_host_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_join_person_queue"("p_target_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_join_person_queue"("p_target_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_join_person_queue"("p_target_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_join_person_queue"("p_target_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_leave"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_leave"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_leave"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_leave"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_leave_group_room"("p_room_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_leave_group_room"("p_room_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_leave_group_room"("p_room_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_lobby_count"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_lobby_count"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_lobby_count"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_lobby_count"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_messages"("p_thread_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_messages"("p_thread_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_messages"("p_thread_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_messages"("p_thread_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_my_membership_id"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_my_membership_id"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_my_membership_id"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_my_open_talk_entries"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_my_open_talk_entries"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_my_open_talk_entries"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_my_talk_history"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_my_talk_history"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_my_talk_history"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_note_get"("p_call_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_note_get"("p_call_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_note_get"("p_call_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_note_save"("p_call_id" "uuid", "p_starred" boolean, "p_memo" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_note_save"("p_call_id" "uuid", "p_starred" boolean, "p_memo" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_note_save"("p_call_id" "uuid", "p_starred" boolean, "p_memo" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_open_direct_conversation"("p_thread_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_open_direct_conversation"("p_thread_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_open_direct_conversation"("p_thread_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_open_direct_conversation"("p_thread_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_open_talk_queue"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_open_talk_queue"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_open_talk_queue"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_operator_heartbeat"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_operator_heartbeat"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_operator_heartbeat"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_operator_presence"("p_active" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_operator_presence"("p_active" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_operator_presence"("p_active" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_operator_roster"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_operator_roster"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_operator_roster"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_pending_knocks"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_pending_knocks"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_pending_knocks"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_pending_requests"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_pending_requests"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_pending_requests"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_queue_snapshot"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_queue_snapshot"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_queue_snapshot"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_rebalance_person_queue"("p_host_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_rebalance_person_queue"("p_host_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_rebalance_person_queue"("p_host_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_rebalance_person_queue"("p_host_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_request_conversation"("p_target_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_request_conversation"("p_target_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_request_conversation"("p_target_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_request_conversation"("p_target_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_respond_conversation"("p_request_id" "uuid", "p_accept" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_respond_conversation"("p_request_id" "uuid", "p_accept" boolean) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_respond_conversation"("p_request_id" "uuid", "p_accept" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_respond_conversation"("p_request_id" "uuid", "p_accept" boolean) TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_respond_group_invite"("p_room_id" "uuid", "p_accept" boolean) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_respond_group_invite"("p_room_id" "uuid", "p_accept" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_respond_group_invite"("p_room_id" "uuid", "p_accept" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_room_for_user"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_room_for_user"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_room_for_user"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_room_for_user"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_roster"("p_target_user_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_roster"("p_target_user_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_roster"("p_target_user_ids" "uuid"[]) TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_send_group_message"("p_room_id" "uuid", "p_body" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_send_group_message"("p_room_id" "uuid", "p_body" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_send_group_message"("p_room_id" "uuid", "p_body" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_send_message"("p_thread_id" "uuid", "p_body" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_send_message"("p_thread_id" "uuid", "p_body" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_send_message"("p_thread_id" "uuid", "p_body" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_send_message"("p_thread_id" "uuid", "p_body" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_session_state"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_session_state"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_session_state"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_session_state"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_set_availability"("p_availability" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_set_availability"("p_availability" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_set_availability"("p_availability" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_set_availability"("p_availability" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_set_open_talk"("p_enabled" boolean) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_set_open_talk"("p_enabled" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_set_open_talk"("p_enabled" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_start_direct_internal"("p_membership_id" "uuid", "p_user_1" "uuid", "p_user_2" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_start_direct_internal"("p_membership_id" "uuid", "p_user_1" "uuid", "p_user_2" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_start_direct_internal"("p_membership_id" "uuid", "p_user_1" "uuid", "p_user_2" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_start_direct_internal"("p_membership_id" "uuid", "p_user_1" "uuid", "p_user_2" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_live_start_next_open_talk"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_start_next_open_talk"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_start_next_open_talk"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_start_next_waiting"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_start_next_waiting"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_start_next_waiting"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_start_next_waiting"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_live_upcoming_events"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_live_upcoming_events"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_live_upcoming_events"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_live_upcoming_events"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_matching_context"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_matching_context"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_matching_context"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_matching_live_profiles"("p_target_user_ids" "uuid"[]) TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_matching_live_profiles"("p_target_user_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_matching_live_profiles"("p_target_user_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_matching_member_social_profile"("p_target_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_matching_member_social_profile"("p_target_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_matching_member_social_profile"("p_target_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_matching_visible_members"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_matching_visible_members"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_matching_visible_members"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_block"("p_user" "uuid", "p_block" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_block"("p_user" "uuid", "p_block" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_block"("p_user" "uuid", "p_block" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_blocks"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_blocks"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_blocks"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_history"("p_thread" "uuid", "p_before" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_history"("p_thread" "uuid", "p_before" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_history"("p_thread" "uuid", "p_before" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_inbox"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_inbox"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_inbox"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_mark_read"("p_thread" "uuid", "p_last_id" bigint) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_mark_read"("p_thread" "uuid", "p_last_id" bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_mark_read"("p_thread" "uuid", "p_last_id" bigint) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_send"("p_recipient" "uuid", "p_body" "text", "p_override" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_send"("p_recipient" "uuid", "p_body" "text", "p_override" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_send"("p_recipient" "uuid", "p_body" "text", "p_override" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_set_accepting"("p_accepting" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_set_accepting"("p_accepting" boolean) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_set_accepting"("p_accepting" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_settings"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_settings"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_settings"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_targets"("p_user_ids" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_targets"("p_user_ids" "uuid"[]) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_targets"("p_user_ids" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_message_unread"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_message_unread"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_message_unread"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_mode_status"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_mode_status"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_mode_status"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_mode_users"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_mode_users"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_mode_users"() TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_move_research_summary"("p_summary_id" "uuid", "p_direction" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_move_research_summary"("p_summary_id" "uuid", "p_direction" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_move_research_summary"("p_summary_id" "uuid", "p_direction" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_prepare_alumni_test"("p_test_user" "uuid", "p_scenario" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_prepare_alumni_test"("p_test_user" "uuid", "p_scenario" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_prepare_alumni_test"("p_test_user" "uuid", "p_scenario" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_register_company_with_code"("p_code" "text", "p_company_name" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_register_company_with_code"("p_code" "text", "p_company_name" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_register_company_with_code"("p_code" "text", "p_company_name" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_register_company_with_code"("p_code" "text", "p_company_name" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_remove_mode_user"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_remove_mode_user"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_remove_mode_user"("p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_researcher_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_researcher_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_researcher_news"("p_manage" boolean, "p_limit" integer, "p_offset" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_researcher_registration_status"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_researcher_registration_status"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_researcher_registration_status"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_revoke_company_consultant"("p_company_id" "uuid", "p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_revoke_company_consultant"("p_company_id" "uuid", "p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_revoke_company_consultant"("p_company_id" "uuid", "p_user_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_revoke_company_registration_code"("p_invite_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_revoke_company_registration_code"("p_invite_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_revoke_company_registration_code"("p_invite_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_revoke_company_registration_code"("p_invite_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_save_profile_and_badge"("p_profile" "jsonb", "p_badge" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_save_profile_and_badge"("p_profile" "jsonb", "p_badge" "jsonb") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_save_profile_and_badge"("p_profile" "jsonb", "p_badge" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_save_researcher_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_save_researcher_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_save_researcher_announcement"("p_title" "text", "p_body" "text", "p_status" "text", "p_important" boolean, "p_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_set_active_consultant_company"("p_company_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_set_active_consultant_company"("p_company_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_set_active_consultant_company"("p_company_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_set_alumni_participation"("p_choice" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_set_alumni_participation"("p_choice" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_set_alumni_participation"("p_choice" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."cpp_set_history_sort_order"() TO "anon";
GRANT ALL ON FUNCTION "public"."cpp_set_history_sort_order"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_set_history_sort_order"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."cpp_set_mode"("p_mode" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."cpp_set_mode"("p_mode" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."cpp_set_mode"("p_mode" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_application_entry_atomic"("p_application_id" "uuid", "p_application_version" integer, "p_application_snapshot" "jsonb", "p_answers" "jsonb", "p_capacity_limit" integer, "p_user_id" "uuid", "p_applicant_name" "text", "p_applicant_email" "text", "p_calendar_occurrence_id" "uuid", "p_form_submission_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_application_entry_atomic"("p_application_id" "uuid", "p_application_version" integer, "p_application_snapshot" "jsonb", "p_answers" "jsonb", "p_capacity_limit" integer, "p_user_id" "uuid", "p_applicant_name" "text", "p_applicant_email" "text", "p_calendar_occurrence_id" "uuid", "p_form_submission_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."create_class_a"("p_owner" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."create_class_a"("p_owner" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."date_dist"("date", "date") TO "postgres";
GRANT ALL ON FUNCTION "public"."date_dist"("date", "date") TO "anon";
GRANT ALL ON FUNCTION "public"."date_dist"("date", "date") TO "authenticated";
GRANT ALL ON FUNCTION "public"."date_dist"("date", "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."expire_application_payment_holds"("p_application_id" "uuid", "p_calendar_occurrence_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."expire_application_payment_holds"("p_application_id" "uuid", "p_calendar_occurrence_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."finish_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."finish_class_admission"("p_owner" "uuid", "p_school" "uuid", "p_case" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."float4_dist"(real, real) TO "postgres";
GRANT ALL ON FUNCTION "public"."float4_dist"(real, real) TO "anon";
GRANT ALL ON FUNCTION "public"."float4_dist"(real, real) TO "authenticated";
GRANT ALL ON FUNCTION "public"."float4_dist"(real, real) TO "service_role";



GRANT ALL ON FUNCTION "public"."float8_dist"(double precision, double precision) TO "postgres";
GRANT ALL ON FUNCTION "public"."float8_dist"(double precision, double precision) TO "anon";
GRANT ALL ON FUNCTION "public"."float8_dist"(double precision, double precision) TO "authenticated";
GRANT ALL ON FUNCTION "public"."float8_dist"(double precision, double precision) TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bit_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bit_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bit_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bit_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bit_consistent"("internal", bit, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bit_consistent"("internal", bit, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bit_consistent"("internal", bit, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bit_consistent"("internal", bit, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bit_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bit_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bit_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bit_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bit_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bit_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bit_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bit_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bit_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bit_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bit_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bit_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bit_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bit_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bit_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bit_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bool_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bool_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bool_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bool_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bool_consistent"("internal", boolean, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bool_consistent"("internal", boolean, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bool_consistent"("internal", boolean, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bool_consistent"("internal", boolean, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bool_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bool_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bool_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bool_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bool_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bool_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bool_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bool_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bool_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bool_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bool_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bool_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bool_same"("public"."gbtreekey2", "public"."gbtreekey2", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bool_same"("public"."gbtreekey2", "public"."gbtreekey2", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bool_same"("public"."gbtreekey2", "public"."gbtreekey2", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bool_same"("public"."gbtreekey2", "public"."gbtreekey2", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bool_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bool_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bool_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bool_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bpchar_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bpchar_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bpchar_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bpchar_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bpchar_consistent"("internal", character, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bpchar_consistent"("internal", character, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bpchar_consistent"("internal", character, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bpchar_consistent"("internal", character, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bytea_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bytea_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bytea_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bytea_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bytea_consistent"("internal", "bytea", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bytea_consistent"("internal", "bytea", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bytea_consistent"("internal", "bytea", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bytea_consistent"("internal", "bytea", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bytea_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bytea_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bytea_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bytea_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bytea_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bytea_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bytea_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bytea_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bytea_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bytea_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bytea_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bytea_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_bytea_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_bytea_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_bytea_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_bytea_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_consistent"("internal", "money", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_consistent"("internal", "money", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_consistent"("internal", "money", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_consistent"("internal", "money", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_distance"("internal", "money", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_distance"("internal", "money", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_distance"("internal", "money", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_distance"("internal", "money", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_cash_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_cash_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_cash_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_cash_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_consistent"("internal", "date", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_consistent"("internal", "date", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_consistent"("internal", "date", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_consistent"("internal", "date", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_distance"("internal", "date", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_distance"("internal", "date", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_distance"("internal", "date", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_distance"("internal", "date", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_date_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_date_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_date_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_date_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_decompress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_decompress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_decompress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_decompress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_enum_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_enum_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_enum_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_enum_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_enum_consistent"("internal", "anyenum", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_enum_consistent"("internal", "anyenum", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_enum_consistent"("internal", "anyenum", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_enum_consistent"("internal", "anyenum", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_enum_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_enum_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_enum_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_enum_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_enum_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_enum_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_enum_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_enum_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_enum_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_enum_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_enum_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_enum_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_enum_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_enum_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_enum_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_enum_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_enum_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_enum_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_enum_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_enum_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_consistent"("internal", real, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_consistent"("internal", real, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_consistent"("internal", real, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_consistent"("internal", real, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_distance"("internal", real, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_distance"("internal", real, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_distance"("internal", real, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_distance"("internal", real, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float4_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float4_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float4_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float4_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_consistent"("internal", double precision, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_consistent"("internal", double precision, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_consistent"("internal", double precision, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_consistent"("internal", double precision, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_distance"("internal", double precision, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_distance"("internal", double precision, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_distance"("internal", double precision, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_distance"("internal", double precision, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_float8_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_float8_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_float8_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_float8_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_inet_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_inet_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_inet_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_inet_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_inet_consistent"("internal", "inet", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_inet_consistent"("internal", "inet", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_inet_consistent"("internal", "inet", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_inet_consistent"("internal", "inet", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_inet_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_inet_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_inet_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_inet_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_inet_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_inet_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_inet_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_inet_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_inet_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_inet_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_inet_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_inet_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_inet_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_inet_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_inet_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_inet_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_consistent"("internal", smallint, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_consistent"("internal", smallint, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_consistent"("internal", smallint, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_consistent"("internal", smallint, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_distance"("internal", smallint, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_distance"("internal", smallint, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_distance"("internal", smallint, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_distance"("internal", smallint, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_same"("public"."gbtreekey4", "public"."gbtreekey4", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_same"("public"."gbtreekey4", "public"."gbtreekey4", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_same"("public"."gbtreekey4", "public"."gbtreekey4", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_same"("public"."gbtreekey4", "public"."gbtreekey4", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int2_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int2_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int2_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int2_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_consistent"("internal", integer, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_consistent"("internal", integer, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_consistent"("internal", integer, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_consistent"("internal", integer, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_distance"("internal", integer, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_distance"("internal", integer, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_distance"("internal", integer, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_distance"("internal", integer, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int4_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int4_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int4_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int4_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_consistent"("internal", bigint, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_consistent"("internal", bigint, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_consistent"("internal", bigint, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_consistent"("internal", bigint, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_distance"("internal", bigint, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_distance"("internal", bigint, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_distance"("internal", bigint, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_distance"("internal", bigint, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_int8_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_int8_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_int8_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_int8_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_consistent"("internal", interval, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_consistent"("internal", interval, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_consistent"("internal", interval, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_consistent"("internal", interval, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_decompress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_decompress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_decompress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_decompress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_distance"("internal", interval, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_distance"("internal", interval, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_distance"("internal", interval, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_distance"("internal", interval, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_intv_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_intv_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_intv_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_intv_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad8_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad8_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad8_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad8_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad8_consistent"("internal", "macaddr8", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad8_consistent"("internal", "macaddr8", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad8_consistent"("internal", "macaddr8", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad8_consistent"("internal", "macaddr8", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad8_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad8_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad8_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad8_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad8_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad8_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad8_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad8_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad8_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad8_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad8_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad8_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad8_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad8_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad8_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad8_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad8_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad_consistent"("internal", "macaddr", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad_consistent"("internal", "macaddr", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad_consistent"("internal", "macaddr", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad_consistent"("internal", "macaddr", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_macad_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_macad_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_macad_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_macad_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_numeric_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_numeric_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_numeric_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_numeric_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_numeric_consistent"("internal", numeric, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_numeric_consistent"("internal", numeric, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_numeric_consistent"("internal", numeric, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_numeric_consistent"("internal", numeric, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_numeric_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_numeric_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_numeric_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_numeric_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_numeric_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_numeric_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_numeric_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_numeric_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_numeric_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_numeric_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_numeric_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_numeric_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_numeric_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_numeric_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_numeric_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_numeric_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_consistent"("internal", "oid", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_consistent"("internal", "oid", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_consistent"("internal", "oid", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_consistent"("internal", "oid", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_distance"("internal", "oid", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_distance"("internal", "oid", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_distance"("internal", "oid", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_distance"("internal", "oid", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_same"("public"."gbtreekey8", "public"."gbtreekey8", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_oid_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_oid_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_oid_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_oid_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_text_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_text_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_text_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_text_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_text_consistent"("internal", "text", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_text_consistent"("internal", "text", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_text_consistent"("internal", "text", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_text_consistent"("internal", "text", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_text_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_text_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_text_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_text_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_text_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_text_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_text_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_text_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_text_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_text_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_text_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_text_same"("public"."gbtreekey_var", "public"."gbtreekey_var", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_text_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_text_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_text_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_text_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_consistent"("internal", time without time zone, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_consistent"("internal", time without time zone, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_consistent"("internal", time without time zone, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_consistent"("internal", time without time zone, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_distance"("internal", time without time zone, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_distance"("internal", time without time zone, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_distance"("internal", time without time zone, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_distance"("internal", time without time zone, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_time_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_time_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_time_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_time_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_timetz_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_timetz_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_timetz_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_timetz_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_timetz_consistent"("internal", time with time zone, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_timetz_consistent"("internal", time with time zone, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_timetz_consistent"("internal", time with time zone, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_timetz_consistent"("internal", time with time zone, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_consistent"("internal", timestamp without time zone, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_consistent"("internal", timestamp without time zone, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_consistent"("internal", timestamp without time zone, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_consistent"("internal", timestamp without time zone, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_distance"("internal", timestamp without time zone, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_distance"("internal", timestamp without time zone, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_distance"("internal", timestamp without time zone, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_distance"("internal", timestamp without time zone, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_same"("public"."gbtreekey16", "public"."gbtreekey16", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_ts_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_ts_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_ts_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_ts_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_tstz_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_tstz_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_tstz_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_tstz_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_tstz_consistent"("internal", timestamp with time zone, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_tstz_consistent"("internal", timestamp with time zone, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_tstz_consistent"("internal", timestamp with time zone, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_tstz_consistent"("internal", timestamp with time zone, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_tstz_distance"("internal", timestamp with time zone, smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_tstz_distance"("internal", timestamp with time zone, smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_tstz_distance"("internal", timestamp with time zone, smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_tstz_distance"("internal", timestamp with time zone, smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_uuid_compress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_uuid_compress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_uuid_compress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_uuid_compress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_uuid_consistent"("internal", "uuid", smallint, "oid", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_uuid_consistent"("internal", "uuid", smallint, "oid", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_uuid_consistent"("internal", "uuid", smallint, "oid", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_uuid_consistent"("internal", "uuid", smallint, "oid", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_uuid_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_uuid_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_uuid_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_uuid_fetch"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_uuid_penalty"("internal", "internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_uuid_penalty"("internal", "internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_uuid_penalty"("internal", "internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_uuid_penalty"("internal", "internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_uuid_picksplit"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_uuid_picksplit"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_uuid_picksplit"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_uuid_picksplit"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_uuid_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_uuid_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_uuid_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_uuid_same"("public"."gbtreekey32", "public"."gbtreekey32", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_uuid_union"("internal", "internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_uuid_union"("internal", "internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_uuid_union"("internal", "internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_uuid_union"("internal", "internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_var_decompress"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_var_decompress"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_var_decompress"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_var_decompress"("internal") TO "service_role";



GRANT ALL ON FUNCTION "public"."gbt_var_fetch"("internal") TO "postgres";
GRANT ALL ON FUNCTION "public"."gbt_var_fetch"("internal") TO "anon";
GRANT ALL ON FUNCTION "public"."gbt_var_fetch"("internal") TO "authenticated";
GRANT ALL ON FUNCTION "public"."gbt_var_fetch"("internal") TO "service_role";



REVOKE ALL ON FUNCTION "public"."generated_class_briefings"("p_school" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."generated_class_briefings"("p_school" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_cpp_operations_summary"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_cpp_operations_summary"() TO "anon";
GRANT ALL ON FUNCTION "public"."get_cpp_operations_summary"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_cpp_operations_summary"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_operations_access"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_operations_access"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_operations_access"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."get_my_parari_experience"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."get_my_parari_experience"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."get_my_parari_experience"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."grant_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text", "p_until" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."grant_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text", "p_until" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."grant_school_class_makeup"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."grant_school_class_makeup"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date") TO "service_role";



GRANT ALL ON FUNCTION "public"."int2_dist"(smallint, smallint) TO "postgres";
GRANT ALL ON FUNCTION "public"."int2_dist"(smallint, smallint) TO "anon";
GRANT ALL ON FUNCTION "public"."int2_dist"(smallint, smallint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."int2_dist"(smallint, smallint) TO "service_role";



GRANT ALL ON FUNCTION "public"."int4_dist"(integer, integer) TO "postgres";
GRANT ALL ON FUNCTION "public"."int4_dist"(integer, integer) TO "anon";
GRANT ALL ON FUNCTION "public"."int4_dist"(integer, integer) TO "authenticated";
GRANT ALL ON FUNCTION "public"."int4_dist"(integer, integer) TO "service_role";



GRANT ALL ON FUNCTION "public"."int8_dist"(bigint, bigint) TO "postgres";
GRANT ALL ON FUNCTION "public"."int8_dist"(bigint, bigint) TO "anon";
GRANT ALL ON FUNCTION "public"."int8_dist"(bigint, bigint) TO "authenticated";
GRANT ALL ON FUNCTION "public"."int8_dist"(bigint, bigint) TO "service_role";



GRANT ALL ON FUNCTION "public"."interval_dist"(interval, interval) TO "postgres";
GRANT ALL ON FUNCTION "public"."interval_dist"(interval, interval) TO "anon";
GRANT ALL ON FUNCTION "public"."interval_dist"(interval, interval) TO "authenticated";
GRANT ALL ON FUNCTION "public"."interval_dist"(interval, interval) TO "service_role";



REVOKE ALL ON FUNCTION "public"."keep_class_product_audience"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."keep_class_product_audience"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."lock_class_recruitment_block"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."lock_class_recruitment_block"() TO "service_role";



GRANT ALL ON FUNCTION "public"."log_calendar_occurrence_change"() TO "anon";
GRANT ALL ON FUNCTION "public"."log_calendar_occurrence_change"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."log_calendar_occurrence_change"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."manage_class_member_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."manage_class_member_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."manage_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."manage_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_cancel" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."move_unassigned_school_slot"("p_owner" "uuid", "p_source" "uuid", "p_destination" "uuid", "p_class" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."move_unassigned_school_slot"("p_owner" "uuid", "p_source" "uuid", "p_destination" "uuid", "p_class" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."normalize_application_calendar_payment_amount"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."normalize_application_calendar_payment_amount"() TO "service_role";



GRANT ALL ON FUNCTION "public"."oid_dist"("oid", "oid") TO "postgres";
GRANT ALL ON FUNCTION "public"."oid_dist"("oid", "oid") TO "anon";
GRANT ALL ON FUNCTION "public"."oid_dist"("oid", "oid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."oid_dist"("oid", "oid") TO "service_role";



GRANT ALL ON FUNCTION "public"."parari_count_page_panels"("p_content" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."parari_count_page_panels"("p_content" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."parari_count_page_panels"("p_content" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."parari_enforce_plan_limits"() TO "anon";
GRANT ALL ON FUNCTION "public"."parari_enforce_plan_limits"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."parari_enforce_plan_limits"() TO "service_role";



GRANT ALL ON FUNCTION "public"."parari_is_book"("source" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."parari_is_book"("source" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."parari_is_book"("source" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."parari_is_staff"("p_user_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."parari_is_staff"("p_user_id" "uuid") TO "anon";
GRANT ALL ON FUNCTION "public"."parari_is_staff"("p_user_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."parari_is_staff"("p_user_id" "uuid") TO "service_role";



GRANT ALL ON FUNCTION "public"."parari_max_page_text_chars"("source" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."parari_max_page_text_chars"("source" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."parari_max_page_text_chars"("source" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."parari_page_ref_ids"("source" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."parari_page_ref_ids"("source" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."parari_page_ref_ids"("source" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."prepare_application_update"() TO "anon";
GRANT ALL ON FUNCTION "public"."prepare_application_update"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."prepare_application_update"() TO "service_role";



GRANT ALL ON FUNCTION "public"."prepare_form_update"() TO "anon";
GRANT ALL ON FUNCTION "public"."prepare_form_update"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."prepare_form_update"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."prevent_application_entry_confirmation_after_check_in_start"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prevent_application_entry_confirmation_after_check_in_start"() TO "service_role";



GRANT ALL ON FUNCTION "public"."prevent_owner_as_collaborator"() TO "anon";
GRANT ALL ON FUNCTION "public"."prevent_owner_as_collaborator"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."prevent_owner_as_collaborator"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."prevent_public_commerce_body"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."prevent_public_commerce_body"() TO "service_role";



GRANT ALL ON FUNCTION "public"."protect_commerce_work_body"() TO "anon";
GRANT ALL ON FUNCTION "public"."protect_commerce_work_body"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."protect_commerce_work_body"() TO "service_role";



GRANT ALL ON FUNCTION "public"."protect_profile_system_fields"() TO "anon";
GRANT ALL ON FUNCTION "public"."protect_profile_system_fields"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."protect_profile_system_fields"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."read_class_school"("p_school" "uuid", "p_user" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."read_class_school"("p_school" "uuid", "p_user" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."read_class_school_member"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."read_class_school_member"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."reconcile_class_b_contract"("p_school" "uuid", "p_attempt" "uuid", "p_owner" "uuid", "p_subscription" "text", "p_customer" "text", "p_status" "text", "p_blocks" integer, "p_paid" boolean, "p_period_end" timestamp with time zone) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reconcile_class_b_contract"("p_school" "uuid", "p_attempt" "uuid", "p_owner" "uuid", "p_subscription" "text", "p_customer" "text", "p_status" "text", "p_blocks" integer, "p_paid" boolean, "p_period_end" timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."remove_work_from_membership"("p_membership_id" "uuid", "p_book_id" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."remove_work_from_membership"("p_membership_id" "uuid", "p_book_id" "uuid") TO "authenticated";
GRANT ALL ON FUNCTION "public"."remove_work_from_membership"("p_membership_id" "uuid", "p_book_id" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."report_class_member_absence"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date", "p_absent" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."report_class_member_absence"("p_actor" "uuid", "p_school" "uuid", "p_member" "uuid", "p_class" "uuid", "p_day" "date", "p_absent" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."require_active_check_in_for_entry"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."require_active_check_in_for_entry"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_member_class_makeup"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_member_class_makeup"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_priced_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_priced_class_visit"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_priced_member_class_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_priced_member_class_visit"("p_actor" "uuid", "p_member" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid", "p_expected" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."reserve_school_class_makeup"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."reserve_school_class_makeup"("p_user" "uuid", "p_school" "uuid", "p_class" "uuid", "p_day" "date", "p_makeup" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."revoke_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."revoke_commerce_subscription_reading"("p_subscription_id" "uuid", "p_invoice_id" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_class_delivery"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_class_delivery"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_class_delivery_with_duration"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_class_delivery_with_duration"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_class_intake_settings"("p_owner" "uuid", "p_school" "uuid", "p_settings" "jsonb", "p_all" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_class_intake_settings"("p_owner" "uuid", "p_school" "uuid", "p_settings" "jsonb", "p_all" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_class_schedule_rules"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_rules" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_class_schedule_rules"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_rules" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_class_slot_rows"("p_owner" "uuid", "p_school" "uuid", "p_rows" "jsonb") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_class_slot_rows"("p_owner" "uuid", "p_school" "uuid", "p_rows" "jsonb") TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_parari_work_collaborative"("p_work_id" "uuid", "p_expected_revision" integer, "p_title" "text", "p_content" "text", "p_visibility" "text", "p_render_mode" "text", "p_physical_pagination" boolean, "p_entry_mode" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_parari_work_collaborative"("p_work_id" "uuid", "p_expected_revision" integer, "p_title" "text", "p_content" "text", "p_visibility" "text", "p_render_mode" "text", "p_physical_pagination" boolean, "p_entry_mode" "text") TO "anon";
GRANT ALL ON FUNCTION "public"."save_parari_work_collaborative"("p_work_id" "uuid", "p_expected_revision" integer, "p_title" "text", "p_content" "text", "p_visibility" "text", "p_render_mode" "text", "p_physical_pagination" boolean, "p_entry_mode" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."save_parari_work_collaborative"("p_work_id" "uuid", "p_expected_revision" integer, "p_title" "text", "p_content" "text", "p_visibility" "text", "p_render_mode" "text", "p_physical_pagination" boolean, "p_entry_mode" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_school_class"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_school_class"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_school_content_product"("p_owner" "uuid", "p_school" "uuid", "p_product" "uuid", "p_name" "text", "p_design" "jsonb", "p_classes" "uuid"[]) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_school_content_product"("p_owner" "uuid", "p_school" "uuid", "p_product" "uuid", "p_name" "text", "p_design" "jsonb", "p_classes" "uuid"[]) TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_school_content_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_school_content_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."save_school_priced_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid", "p_fee" integer) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."save_school_priced_slot"("p_owner" "uuid", "p_school" "uuid", "p_class" "uuid", "p_new" boolean, "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text", "p_delivery" "text", "p_meeting_url" "text", "p_duration" integer, "p_product" "uuid", "p_fee" integer) TO "service_role";



REVOKE ALL ON FUNCTION "public"."school_class_runs_on"("p_class" "uuid", "p_first" "date", "p_cadence" "text", "p_day" "date") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."school_class_runs_on"("p_class" "uuid", "p_first" "date", "p_cadence" "text", "p_day" "date") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_application_entry_pricing"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_application_entry_pricing"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_class_a_admission"("p_owner" "uuid", "p_school" "uuid", "p_application" "uuid") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_class_a_admission"("p_owner" "uuid", "p_school" "uuid", "p_application" "uuid") TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_class_business_archived"("p_owner" "uuid", "p_school" "uuid", "p_archived" boolean) FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_class_business_archived"("p_owner" "uuid", "p_school" "uuid", "p_archived" boolean) TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_class_visit_surcharge"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_class_visit_surcharge"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_first_published_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_first_published_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_first_published_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."set_parari_social_profile_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_parari_social_profile_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_parari_social_profile_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."set_school_member_classes"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_classes" "uuid"[], "p_mode" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."set_school_member_classes"("p_owner" "uuid", "p_school" "uuid", "p_member" "uuid", "p_classes" "uuid"[], "p_mode" "text") TO "service_role";



GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."set_updated_at"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."submit_direct_class_application"("p_public" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."submit_direct_class_application"("p_public" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."submit_school_intake_profile"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_audience" "text", "p_fields" "jsonb", "p_information" "text", "p_terms" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."submit_school_intake_profile"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_audience" "text", "p_fields" "jsonb", "p_information" "text", "p_terms" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."submit_school_offer"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text", "p_phone" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."submit_school_offer"("p_public" "uuid", "p_offer" "uuid", "p_class" "uuid", "p_slot" "uuid", "p_name" "text", "p_applicant" "text", "p_email" "text", "p_information" "text", "p_terms" "text", "p_phone" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."superuser_get_operator_user_by_email"("p_email" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."superuser_get_operator_user_by_email"("p_email" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."superuser_get_operator_user_by_email"("p_email" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."superuser_set_operator_access"("p_user_id" "uuid", "p_scope" "text", "p_enabled" boolean, "p_role" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."superuser_set_operator_access"("p_user_id" "uuid", "p_scope" "text", "p_enabled" boolean, "p_role" "text") TO "authenticated";
GRANT ALL ON FUNCTION "public"."superuser_set_operator_access"("p_user_id" "uuid", "p_scope" "text", "p_enabled" boolean, "p_role" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."sync_school_admission"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."sync_school_admission"() TO "service_role";



GRANT ALL ON FUNCTION "public"."time_dist"(time without time zone, time without time zone) TO "postgres";
GRANT ALL ON FUNCTION "public"."time_dist"(time without time zone, time without time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."time_dist"(time without time zone, time without time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."time_dist"(time without time zone, time without time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."touch_application_entry_updated_at"() TO "anon";
GRANT ALL ON FUNCTION "public"."touch_application_entry_updated_at"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."touch_application_entry_updated_at"() TO "service_role";



GRANT ALL ON FUNCTION "public"."ts_dist"(timestamp without time zone, timestamp without time zone) TO "postgres";
GRANT ALL ON FUNCTION "public"."ts_dist"(timestamp without time zone, timestamp without time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."ts_dist"(timestamp without time zone, timestamp without time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."ts_dist"(timestamp without time zone, timestamp without time zone) TO "service_role";



GRANT ALL ON FUNCTION "public"."tstz_dist"(timestamp with time zone, timestamp with time zone) TO "postgres";
GRANT ALL ON FUNCTION "public"."tstz_dist"(timestamp with time zone, timestamp with time zone) TO "anon";
GRANT ALL ON FUNCTION "public"."tstz_dist"(timestamp with time zone, timestamp with time zone) TO "authenticated";
GRANT ALL ON FUNCTION "public"."tstz_dist"(timestamp with time zone, timestamp with time zone) TO "service_role";



REVOKE ALL ON FUNCTION "public"."update_class_a_schedule"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."update_class_a_schedule"("p_owner" "uuid", "p_school" "uuid", "p_school_name" "text", "p_class_name" "text", "p_starts_on" "date", "p_starts_at" time without time zone, "p_cadence" "text", "p_location" "text") TO "service_role";



REVOKE ALL ON FUNCTION "public"."validate_commerce_work_access"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."validate_commerce_work_access"() TO "anon";
GRANT ALL ON FUNCTION "public"."validate_commerce_work_access"() TO "authenticated";
GRANT ALL ON FUNCTION "public"."validate_commerce_work_access"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."validate_school_class_monthly_schedule"() FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."validate_school_class_monthly_schedule"() TO "service_role";



REVOKE ALL ON FUNCTION "public"."verified_class_guardian"("p_user" "uuid", "p_email" "text") FROM PUBLIC;
GRANT ALL ON FUNCTION "public"."verified_class_guardian"("p_user" "uuid", "p_email" "text") TO "service_role";












GRANT ALL ON TABLE "archive"."application_entries" TO "anon";
GRANT ALL ON TABLE "archive"."application_entries" TO "authenticated";
GRANT ALL ON TABLE "archive"."application_entries" TO "service_role";



GRANT ALL ON TABLE "archive"."application_pass_books" TO "anon";
GRANT ALL ON TABLE "archive"."application_pass_books" TO "authenticated";
GRANT ALL ON TABLE "archive"."application_pass_books" TO "service_role";



GRANT ALL ON TABLE "archive"."applications" TO "anon";
GRANT ALL ON TABLE "archive"."applications" TO "authenticated";
GRANT ALL ON TABLE "archive"."applications" TO "service_role";



GRANT ALL ON TABLE "archive"."applications_legacy" TO "anon";
GRANT ALL ON TABLE "archive"."applications_legacy" TO "authenticated";
GRANT ALL ON TABLE "archive"."applications_legacy" TO "service_role";



GRANT ALL ON TABLE "archive"."catalog_prices" TO "anon";
GRANT ALL ON TABLE "archive"."catalog_prices" TO "authenticated";
GRANT ALL ON TABLE "archive"."catalog_prices" TO "service_role";



GRANT ALL ON TABLE "archive"."entitlements" TO "anon";
GRANT ALL ON TABLE "archive"."entitlements" TO "authenticated";
GRANT ALL ON TABLE "archive"."entitlements" TO "service_role";



GRANT ALL ON SEQUENCE "archive"."entitlements_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "archive"."entitlements_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "archive"."entitlements_id_seq" TO "service_role";



GRANT ALL ON TABLE "archive"."gtp_answers" TO "anon";
GRANT ALL ON TABLE "archive"."gtp_answers" TO "authenticated";
GRANT ALL ON TABLE "archive"."gtp_answers" TO "service_role";



GRANT ALL ON TABLE "archive"."gtp_attempts" TO "anon";
GRANT ALL ON TABLE "archive"."gtp_attempts" TO "authenticated";
GRANT ALL ON TABLE "archive"."gtp_attempts" TO "service_role";



GRANT ALL ON TABLE "archive"."gtp_event_cards" TO "anon";
GRANT ALL ON TABLE "archive"."gtp_event_cards" TO "authenticated";
GRANT ALL ON TABLE "archive"."gtp_event_cards" TO "service_role";



GRANT ALL ON TABLE "archive"."list_items" TO "anon";
GRANT ALL ON TABLE "archive"."list_items" TO "authenticated";
GRANT ALL ON TABLE "archive"."list_items" TO "service_role";



GRANT ALL ON TABLE "archive"."product_pages" TO "anon";
GRANT ALL ON TABLE "archive"."product_pages" TO "authenticated";
GRANT ALL ON TABLE "archive"."product_pages" TO "service_role";



GRANT ALL ON TABLE "archive"."purchases" TO "anon";
GRANT ALL ON TABLE "archive"."purchases" TO "authenticated";
GRANT ALL ON TABLE "archive"."purchases" TO "service_role";



GRANT ALL ON SEQUENCE "archive"."purchases_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "archive"."purchases_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "archive"."purchases_id_seq" TO "service_role";



GRANT ALL ON TABLE "archive"."user_entitlements" TO "anon";
GRANT ALL ON TABLE "archive"."user_entitlements" TO "authenticated";
GRANT ALL ON TABLE "archive"."user_entitlements" TO "service_role";



GRANT ALL ON SEQUENCE "archive"."user_entitlements_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "archive"."user_entitlements_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "archive"."user_entitlements_id_seq" TO "service_role";



GRANT ALL ON TABLE "archive"."webhook_errors" TO "anon";
GRANT ALL ON TABLE "archive"."webhook_errors" TO "authenticated";
GRANT ALL ON TABLE "archive"."webhook_errors" TO "service_role";



GRANT ALL ON SEQUENCE "archive"."webhook_errors_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "archive"."webhook_errors_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "archive"."webhook_errors_id_seq" TO "service_role";



GRANT ALL ON TABLE "archive"."webhook_logs" TO "anon";
GRANT ALL ON TABLE "archive"."webhook_logs" TO "authenticated";
GRANT ALL ON TABLE "archive"."webhook_logs" TO "service_role";



GRANT ALL ON SEQUENCE "archive"."webhook_logs_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "archive"."webhook_logs_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "archive"."webhook_logs_id_seq" TO "service_role";









GRANT ALL ON TABLE "public"."application_guest_verifications" TO "service_role";



GRANT ALL ON TABLE "public"."application_payments" TO "service_role";



GRANT ALL ON TABLE "public"."applications" TO "anon";
GRANT ALL ON TABLE "public"."applications" TO "authenticated";
GRANT ALL ON TABLE "public"."applications" TO "service_role";



GRANT ALL ON TABLE "public"."backup_parari_books_20260623" TO "anon";
GRANT ALL ON TABLE "public"."backup_parari_books_20260623" TO "authenticated";
GRANT ALL ON TABLE "public"."backup_parari_books_20260623" TO "service_role";



GRANT ALL ON TABLE "public"."backup_profile_links_20260623" TO "anon";
GRANT ALL ON TABLE "public"."backup_profile_links_20260623" TO "authenticated";
GRANT ALL ON TABLE "public"."backup_profile_links_20260623" TO "service_role";



GRANT ALL ON TABLE "public"."backup_profiles_20260623" TO "anon";
GRANT ALL ON TABLE "public"."backup_profiles_20260623" TO "authenticated";
GRANT ALL ON TABLE "public"."backup_profiles_20260623" TO "service_role";



GRANT ALL ON TABLE "public"."backup_user_bookshelf_20260623" TO "anon";
GRANT ALL ON TABLE "public"."backup_user_bookshelf_20260623" TO "authenticated";
GRANT ALL ON TABLE "public"."backup_user_bookshelf_20260623" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_items" TO "anon";
GRANT ALL ON TABLE "public"."calendar_items" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_items" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_occurrence_events" TO "anon";
GRANT ALL ON TABLE "public"."calendar_occurrence_events" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_occurrence_events" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_occurrences" TO "anon";
GRANT ALL ON TABLE "public"."calendar_occurrences" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_occurrences" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_recurring_bookings" TO "anon";
GRANT ALL ON TABLE "public"."calendar_recurring_bookings" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_recurring_bookings" TO "service_role";



GRANT ALL ON TABLE "public"."calendar_schedules" TO "anon";
GRANT ALL ON TABLE "public"."calendar_schedules" TO "authenticated";
GRANT ALL ON TABLE "public"."calendar_schedules" TO "service_role";



GRANT ALL ON TABLE "public"."class_b_contracts" TO "service_role";



GRANT ALL ON TABLE "public"."class_business_fronts" TO "service_role";



GRANT ALL ON TABLE "public"."class_event_pages" TO "service_role";



GRANT ALL ON TABLE "public"."class_feature_plans" TO "service_role";



GRANT ALL ON TABLE "public"."class_onboarding_drafts" TO "service_role";



GRANT ALL ON TABLE "public"."class_schools" TO "service_role";



GRANT ALL ON TABLE "public"."class_workshop_attendance" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_entitlements" TO "anon";
GRANT ALL ON TABLE "public"."commerce_entitlements" TO "authenticated";
GRANT ALL ON TABLE "public"."commerce_entitlements" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_platform_fee_ledger" TO "anon";
GRANT ALL ON TABLE "public"."commerce_platform_fee_ledger" TO "authenticated";
GRANT ALL ON TABLE "public"."commerce_platform_fee_ledger" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_products" TO "anon";
GRANT ALL ON TABLE "public"."commerce_products" TO "authenticated";
GRANT ALL ON TABLE "public"."commerce_products" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_purchases" TO "anon";
GRANT ALL ON TABLE "public"."commerce_purchases" TO "authenticated";
GRANT ALL ON TABLE "public"."commerce_purchases" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_refunds" TO "anon";
GRANT ALL ON TABLE "public"."commerce_refunds" TO "authenticated";
GRANT ALL ON TABLE "public"."commerce_refunds" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_subscription_checkouts" TO "anon";
GRANT ALL ON TABLE "public"."commerce_subscription_checkouts" TO "authenticated";
GRANT ALL ON TABLE "public"."commerce_subscription_checkouts" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_subscriptions" TO "anon";
GRANT ALL ON TABLE "public"."commerce_subscriptions" TO "authenticated";
GRANT ALL ON TABLE "public"."commerce_subscriptions" TO "service_role";



GRANT ALL ON TABLE "public"."commerce_work_access" TO "service_role";
GRANT SELECT ON TABLE "public"."commerce_work_access" TO "authenticated";



GRANT ALL ON TABLE "public"."cpp_alumni" TO "anon";
GRANT ALL ON TABLE "public"."cpp_alumni" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_alumni" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_alumni_announcements" TO "service_role";
GRANT SELECT ON TABLE "public"."cpp_alumni_announcements" TO "authenticated";



GRANT ALL ON TABLE "public"."cpp_alumni_updates" TO "service_role";
GRANT SELECT ON TABLE "public"."cpp_alumni_updates" TO "authenticated";



GRANT ALL ON TABLE "public"."cpp_companies" TO "anon";
GRANT ALL ON TABLE "public"."cpp_companies" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_companies" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_consultant_invites" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_consultant_invites" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_consultant_invites" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_content_blocks" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_content_blocks" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_content_blocks" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_materials" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_materials" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_materials" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_members" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_members" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_members" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_page_sections" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_page_sections" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_page_sections" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_position_research_fields" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_position_research_fields" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_position_research_fields" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_positions" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_positions" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_positions" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_recruitment_fields" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_recruitment_fields" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_recruitment_fields" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_recruitment_keywords" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_recruitment_keywords" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_recruitment_keywords" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_recruitments" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_recruitments" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_recruitments" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_company_registration_invites" TO "anon";
GRANT ALL ON TABLE "public"."cpp_company_registration_invites" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_company_registration_invites" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_consultant_active_company" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_live_call_notes" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_live_event_attendees" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_live_event_calls" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_live_event_messages" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_live_events" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_matching_test_assignments" TO "anon";
GRANT ALL ON TABLE "public"."cpp_matching_test_assignments" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_matching_test_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_private_contacts" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_private_contacts" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_profile_history" TO "anon";
GRANT ALL ON TABLE "public"."cpp_profile_history" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_profile_history" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_profile_keywords" TO "anon";
GRANT ALL ON TABLE "public"."cpp_profile_keywords" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_profile_keywords" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_profile_research_fields" TO "anon";
GRANT ALL ON TABLE "public"."cpp_profile_research_fields" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_profile_research_fields" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_profiles" TO "anon";
GRANT ALL ON TABLE "public"."cpp_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_publications" TO "anon";
GRANT ALL ON TABLE "public"."cpp_publications" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_publications" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_research_fields" TO "anon";
GRANT ALL ON TABLE "public"."cpp_research_fields" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_research_fields" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_research_summaries" TO "anon";
GRANT ALL ON TABLE "public"."cpp_research_summaries" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_research_summaries" TO "service_role";



GRANT ALL ON TABLE "public"."cpp_researcher_announcements" TO "service_role";
GRANT SELECT ON TABLE "public"."cpp_researcher_announcements" TO "authenticated";



GRANT ALL ON TABLE "public"."cpp_staff_users" TO "anon";
GRANT ALL ON TABLE "public"."cpp_staff_users" TO "authenticated";
GRANT ALL ON TABLE "public"."cpp_staff_users" TO "service_role";



GRANT ALL ON TABLE "public"."form_submissions" TO "anon";
GRANT ALL ON TABLE "public"."form_submissions" TO "authenticated";
GRANT ALL ON TABLE "public"."form_submissions" TO "service_role";



GRANT ALL ON TABLE "public"."forms" TO "anon";
GRANT ALL ON TABLE "public"."forms" TO "authenticated";
GRANT ALL ON TABLE "public"."forms" TO "service_role";



GRANT ALL ON TABLE "public"."live_member_preferences" TO "anon";
GRANT ALL ON TABLE "public"."live_member_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."live_member_preferences" TO "service_role";



GRANT ALL ON TABLE "public"."live_open_talk_queue" TO "anon";
GRANT ALL ON TABLE "public"."live_open_talk_queue" TO "authenticated";
GRANT ALL ON TABLE "public"."live_open_talk_queue" TO "service_role";



GRANT ALL ON TABLE "public"."live_room_members" TO "anon";
GRANT ALL ON TABLE "public"."live_room_members" TO "authenticated";
GRANT ALL ON TABLE "public"."live_room_members" TO "service_role";



GRANT ALL ON TABLE "public"."live_room_messages" TO "anon";
GRANT ALL ON TABLE "public"."live_room_messages" TO "authenticated";
GRANT ALL ON TABLE "public"."live_room_messages" TO "service_role";



GRANT ALL ON TABLE "public"."live_rooms" TO "anon";
GRANT ALL ON TABLE "public"."live_rooms" TO "authenticated";
GRANT ALL ON TABLE "public"."live_rooms" TO "service_role";



GRANT ALL ON TABLE "public"."matching_conversation_requests" TO "service_role";



GRANT ALL ON TABLE "public"."membership_join_requests" TO "anon";
GRANT ALL ON TABLE "public"."membership_join_requests" TO "authenticated";
GRANT ALL ON TABLE "public"."membership_join_requests" TO "service_role";



GRANT ALL ON TABLE "public"."membership_members" TO "anon";
GRANT ALL ON TABLE "public"."membership_members" TO "authenticated";
GRANT ALL ON TABLE "public"."membership_members" TO "service_role";



GRANT ALL ON TABLE "public"."membership_organizations" TO "anon";
GRANT ALL ON TABLE "public"."membership_organizations" TO "authenticated";
GRANT ALL ON TABLE "public"."membership_organizations" TO "service_role";



GRANT ALL ON TABLE "public"."membership_recruitments" TO "anon";
GRANT ALL ON TABLE "public"."membership_recruitments" TO "authenticated";
GRANT ALL ON TABLE "public"."membership_recruitments" TO "service_role";



GRANT ALL ON TABLE "public"."membership_works" TO "anon";
GRANT ALL ON TABLE "public"."membership_works" TO "authenticated";
GRANT ALL ON TABLE "public"."membership_works" TO "service_role";



GRANT ALL ON TABLE "public"."memberships" TO "anon";
GRANT ALL ON TABLE "public"."memberships" TO "authenticated";
GRANT ALL ON TABLE "public"."memberships" TO "service_role";



GRANT ALL ON TABLE "public"."message_thread_contexts" TO "anon";
GRANT ALL ON TABLE "public"."message_thread_contexts" TO "authenticated";
GRANT ALL ON TABLE "public"."message_thread_contexts" TO "service_role";



GRANT ALL ON TABLE "public"."message_threads" TO "anon";
GRANT ALL ON TABLE "public"."message_threads" TO "authenticated";
GRANT ALL ON TABLE "public"."message_threads" TO "service_role";



GRANT ALL ON TABLE "public"."messages" TO "anon";
GRANT ALL ON TABLE "public"."messages" TO "authenticated";
GRANT ALL ON TABLE "public"."messages" TO "service_role";



GRANT ALL ON TABLE "public"."parari_announcement_states" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_announcement_states" TO "service_role";



GRANT ALL ON TABLE "public"."parari_announcements" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_announcements" TO "service_role";



GRANT ALL ON TABLE "public"."parari_author_follows" TO "anon";
GRANT ALL ON TABLE "public"."parari_author_follows" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_author_follows" TO "service_role";



GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."parari_books" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."parari_books" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_books" TO "service_role";



GRANT ALL ON TABLE "public"."parari_english_dictionary" TO "service_role";



GRANT ALL ON TABLE "public"."parari_english_dictionary_history" TO "service_role";



GRANT ALL ON SEQUENCE "public"."parari_english_dictionary_history_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."parari_english_dictionary_history_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."parari_english_dictionary_history_id_seq" TO "service_role";



GRANT ALL ON SEQUENCE "public"."parari_english_dictionary_id_seq" TO "anon";
GRANT ALL ON SEQUENCE "public"."parari_english_dictionary_id_seq" TO "authenticated";
GRANT ALL ON SEQUENCE "public"."parari_english_dictionary_id_seq" TO "service_role";



GRANT ALL ON TABLE "public"."parari_library_categories" TO "anon";
GRANT ALL ON TABLE "public"."parari_library_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_library_categories" TO "service_role";



GRANT ALL ON TABLE "public"."parari_library_category_items" TO "anon";
GRANT ALL ON TABLE "public"."parari_library_category_items" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_library_category_items" TO "service_role";



GRANT ALL ON TABLE "public"."parari_public_work_cards" TO "service_role";
GRANT SELECT ON TABLE "public"."parari_public_work_cards" TO "anon";
GRANT SELECT ON TABLE "public"."parari_public_work_cards" TO "authenticated";



GRANT ALL ON TABLE "public"."parari_public_works" TO "service_role";



GRANT ALL ON TABLE "public"."parari_reading_states" TO "anon";
GRANT ALL ON TABLE "public"."parari_reading_states" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_reading_states" TO "service_role";



GRANT ALL ON TABLE "public"."parari_social_profiles" TO "anon";
GRANT ALL ON TABLE "public"."parari_social_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_social_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."parari_staff_users" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_staff_users" TO "service_role";



GRANT ALL ON TABLE "public"."parari_superusers" TO "service_role";
GRANT SELECT ON TABLE "public"."parari_superusers" TO "authenticated";



GRANT ALL ON TABLE "public"."parari_work_categories" TO "anon";
GRANT ALL ON TABLE "public"."parari_work_categories" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_work_categories" TO "service_role";



GRANT ALL ON TABLE "public"."parari_work_category_links" TO "anon";
GRANT ALL ON TABLE "public"."parari_work_category_links" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_work_category_links" TO "service_role";



GRANT ALL ON TABLE "public"."parari_work_collaborators" TO "anon";
GRANT ALL ON TABLE "public"."parari_work_collaborators" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_work_collaborators" TO "service_role";



GRANT ALL ON TABLE "public"."parari_work_edit_locks" TO "anon";
GRANT ALL ON TABLE "public"."parari_work_edit_locks" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_work_edit_locks" TO "service_role";



GRANT ALL ON TABLE "public"."parari_work_stars" TO "anon";
GRANT ALL ON TABLE "public"."parari_work_stars" TO "authenticated";
GRANT ALL ON TABLE "public"."parari_work_stars" TO "service_role";



GRANT SELECT,MAINTAIN ON TABLE "public"."profile_links" TO "anon";
GRANT SELECT,INSERT,DELETE,MAINTAIN,UPDATE ON TABLE "public"."profile_links" TO "authenticated";
GRANT ALL ON TABLE "public"."profile_links" TO "service_role";



GRANT ALL ON TABLE "public"."profiles" TO "anon";
GRANT ALL ON TABLE "public"."profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."profiles" TO "service_role";



GRANT ALL ON TABLE "public"."school_admission_applications" TO "service_role";



GRANT ALL ON TABLE "public"."school_admission_cases" TO "service_role";



GRANT ALL ON TABLE "public"."school_admission_settings" TO "service_role";



GRANT ALL ON TABLE "public"."school_attendance" TO "service_role";



GRANT ALL ON TABLE "public"."school_class_assignments" TO "service_role";



GRANT ALL ON TABLE "public"."school_class_makeups" TO "service_role";



GRANT ALL ON TABLE "public"."school_class_monthly_schedules" TO "service_role";



GRANT ALL ON TABLE "public"."school_class_product_designs" TO "service_role";



GRANT ALL ON TABLE "public"."school_class_products" TO "service_role";



GRANT ALL ON TABLE "public"."school_class_surcharge_receipts" TO "service_role";



GRANT ALL ON TABLE "public"."school_class_visit_reservations" TO "service_role";



GRANT UPDATE("surcharge_paid_at") ON TABLE "public"."school_class_visit_reservations" TO "service_role";



GRANT ALL ON TABLE "public"."school_classes" TO "service_role";



GRANT ALL ON TABLE "public"."school_enrollments" TO "service_role";



GRANT ALL ON TABLE "public"."school_recruitment" TO "service_role";



GRANT ALL ON TABLE "public"."school_recruitment_blocks" TO "service_role";



GRANT ALL ON TABLE "public"."school_recruitment_offers" TO "service_role";



GRANT ALL ON TABLE "public"."school_recruitment_slots" TO "service_role";



GRANT ALL ON TABLE "public"."seller_disclosures" TO "service_role";



GRANT ALL ON TABLE "public"."square_connections" TO "service_role";



GRANT ALL ON TABLE "public"."square_oauth_states" TO "service_role";



GRANT ALL ON TABLE "public"."square_webhook_events" TO "service_role";



GRANT ALL ON TABLE "public"."user_billing" TO "anon";
GRANT ALL ON TABLE "public"."user_billing" TO "authenticated";
GRANT ALL ON TABLE "public"."user_billing" TO "service_role";



GRANT ALL ON TABLE "public"."user_bookshelf" TO "anon";
GRANT ALL ON TABLE "public"."user_bookshelf" TO "authenticated";
GRANT ALL ON TABLE "public"."user_bookshelf" TO "service_role";



GRANT ALL ON TABLE "public"."user_private_profiles" TO "anon";
GRANT ALL ON TABLE "public"."user_private_profiles" TO "authenticated";
GRANT ALL ON TABLE "public"."user_private_profiles" TO "service_role";



GRANT ALL ON TABLE "public"."user_shelf_items" TO "anon";
GRANT ALL ON TABLE "public"."user_shelf_items" TO "authenticated";
GRANT ALL ON TABLE "public"."user_shelf_items" TO "service_role";



GRANT ALL ON TABLE "public"."user_shelves" TO "anon";
GRANT ALL ON TABLE "public"."user_shelves" TO "authenticated";
GRANT ALL ON TABLE "public"."user_shelves" TO "service_role";



GRANT SELECT,INSERT,MAINTAIN,UPDATE ON TABLE "public"."user_workspace_preferences" TO "authenticated";
GRANT ALL ON TABLE "public"."user_workspace_preferences" TO "service_role";









ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON SEQUENCES TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON FUNCTIONS TO "service_role";






ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "postgres";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "anon";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "authenticated";
ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT ALL ON TABLES TO "service_role";































RESET ALL;
