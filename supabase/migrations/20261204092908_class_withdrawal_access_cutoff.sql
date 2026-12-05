-- Apply the accepted final date consistently to participant access and booking.
create or replace function public.class_member_access(p_actor uuid,p_school uuid,p_member uuid)
returns boolean language sql stable set search_path='' as $$
  select exists(
    select 1 from public.school_enrollments e join public.class_schools s on s.id=e.school_id
    where e.id=p_member and e.school_id=p_school and e.status='active'
      and (e.ends_on is null or e.ends_on >= (now() at time zone 'Asia/Tokyo')::date)
      and s.archived_at is null and
      (e.user_id=p_actor or exists(select 1 from public.school_admission_cases c
        where c.school_id=e.school_id and c.enrollment_id=e.id and c.applicant_user_id=p_actor
          and c.consent_at is not null and c.application_fields->>'guardianEmail' is not null))
  );
$$;

create or replace function public.class_participant_members(p_actor uuid,p_school uuid)
returns jsonb language sql stable set search_path='' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id',e.id,'name',e.name,
    'role',case when e.user_id=p_actor then 'learner' when exists(select 1 from public.school_admission_cases c
      where c.school_id=e.school_id and c.enrollment_id=e.id and c.applicant_user_id=p_actor
      and (c.applicant_audience='minor' or c.application_fields ? 'guardianEmail' or c.briefing_followup #>> '{design,audience}'='minor')) then 'guardian' else 'learner' end,
    'startsOn',(select min(c.starts_on) from public.school_admission_cases c where c.enrollment_id=e.id and c.school_id=e.school_id))
    order by e.name,e.id),'[]'::jsonb)
  from public.school_enrollments e
  where e.school_id=p_school and public.class_member_access(p_actor,p_school,e.id);
$$;

create or replace function public.guard_class_visit_before_withdrawal()
returns trigger language plpgsql set search_path='' as $$
declare member_end date;
begin
  select ends_on into member_end from public.school_enrollments
    where school_id=new.school_id and id=new.enrollment_id and status='active';
  if not found or (member_end is not null and new.visit_on > member_end) then
    raise invalid_parameter_value;
  end if;
  return new;
end;
$$;
revoke all on function public.guard_class_visit_before_withdrawal() from public,anon,authenticated;
drop trigger if exists guard_class_visit_before_withdrawal on public.school_class_visit_reservations;
create trigger guard_class_visit_before_withdrawal
before insert or update of visit_on,enrollment_id on public.school_class_visit_reservations
for each row execute function public.guard_class_visit_before_withdrawal();

revoke all on function public.class_member_access(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.class_member_access(uuid,uuid,uuid) to service_role;
revoke all on function public.class_participant_members(uuid,uuid) from public,anon,authenticated;
grant execute on function public.class_participant_members(uuid,uuid) to service_role;
