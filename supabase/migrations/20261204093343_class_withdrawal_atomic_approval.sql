-- Require a current active enrollment while holding its row lock. Stop open
-- and not-yet-integrated card entries after the final service month, but retain
-- completed payments for reconciliation rather than silently refunding them.
create or replace function public.staff_class_withdrawal_decision(
  p_owner uuid,p_school uuid,p_request uuid,p_accept boolean,p_decided_on date
) returns jsonb language plpgsql set search_path='' as $$
declare
  v_request public.school_class_withdrawal_requests%rowtype;
  v_end date;
  v_waived integer := 0;
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner
    and archived_at is null for update;
  if not found then raise no_data_found; end if;
  select * into strict v_request from public.school_class_withdrawal_requests
    where id=p_request and school_id=p_school and status='pending' for update;
  if p_accept then
    if p_decided_on is null then raise invalid_parameter_value; end if;
    perform 1 from public.school_enrollments where school_id=p_school
      and id=v_request.enrollment_id and status='active' and ends_on is null for update;
    if not found then raise no_data_found; end if;
    v_end := (date_trunc('month',p_decided_on)::date
      + case when extract(day from p_decided_on)<=9
        then interval '1 month - 1 day' else interval '2 months - 1 day' end)::date;
    update public.school_enrollments set ends_on=v_end
      where school_id=p_school and id=v_request.enrollment_id;
    update public.school_class_withdrawal_requests
      set status='accepted',decided_by=p_owner,decided_at=now(),ends_on=v_end
      where id=p_request;
    update public.school_class_monthly_dues set status='waived'
      where school_id=p_school and enrollment_id=v_request.enrollment_id
        and service_month > date_trunc('month',v_end)::date and status in ('open','unavailable');
    get diagnostics v_waived = row_count;
    return jsonb_build_object('status','accepted','endsOn',v_end,'waivedDues',v_waived);
  end if;
  update public.school_class_withdrawal_requests
    set status='rejected',decided_by=p_owner,decided_at=now() where id=p_request;
  return jsonb_build_object('status','rejected');
end;
$$;
revoke all on function public.staff_class_withdrawal_decision(uuid,uuid,uuid,boolean,date)
  from public,anon,authenticated;
grant execute on function public.staff_class_withdrawal_decision(uuid,uuid,uuid,boolean,date)
  to service_role;
