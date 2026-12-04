-- Record participant withdrawal requests separately from enrollment history.
alter table public.school_enrollments
  add column if not exists ends_on date;

create table if not exists public.school_class_withdrawal_requests (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.class_schools(id) on delete cascade,
  enrollment_id uuid not null,
  requested_by uuid not null references auth.users(id) on delete restrict,
  requested_at timestamptz not null default now(),
  status text not null default 'pending'
    check (status in ('pending','accepted','rejected','canceled')),
  decided_by uuid references auth.users(id) on delete set null,
  decided_at timestamptz,
  ends_on date,
  foreign key (school_id,enrollment_id)
    references public.school_enrollments(school_id,id) on delete cascade,
  check ((status = 'accepted') = (ends_on is not null))
);
create index if not exists school_class_withdrawal_requests_owner_idx
  on public.school_class_withdrawal_requests(school_id,status,requested_at);
create unique index if not exists school_class_withdrawal_one_pending_idx
  on public.school_class_withdrawal_requests(school_id,enrollment_id)
  where status = 'pending';

alter table public.school_class_withdrawal_requests enable row level security;
revoke all on public.school_class_withdrawal_requests from public,anon,authenticated;
grant select,insert,update on public.school_class_withdrawal_requests to service_role;
grant update on public.school_enrollments to service_role;

create or replace function public.staff_class_withdrawal_decision(
  p_owner uuid,p_school uuid,p_request uuid,p_accept boolean,p_decided_on date
) returns jsonb
language plpgsql
set search_path=''
as $$
declare
  v_request public.school_class_withdrawal_requests%rowtype;
  v_end date;
  v_waived integer := 0;
begin
  perform 1 from public.class_schools
    where id=p_school and owner_user_id=p_owner and archived_at is null
    for update;
  if not found then raise no_data_found; end if;
  select * into strict v_request from public.school_class_withdrawal_requests
    where id=p_request and school_id=p_school and status='pending'
    for update;
  if p_accept then
    if p_decided_on is null then raise invalid_parameter_value; end if;
    -- Monthly cutoff: approval by the 9th ends this month; approval from the
    -- 10th ends next month. The final service month remains chargeable.
    v_end := (date_trunc('month',p_decided_on)::date
      + case when extract(day from p_decided_on) <= 9
        then interval '1 month - 1 day'
        else interval '2 months - 1 day' end)::date;
    update public.school_class_withdrawal_requests
      set status='accepted',decided_by=p_owner,decided_at=now(),ends_on=v_end
      where id=p_request;
    update public.school_enrollments set ends_on=v_end
      where school_id=p_school and id=v_request.enrollment_id and status='active';
    update public.school_class_monthly_dues set status='waived'
      where school_id=p_school and enrollment_id=v_request.enrollment_id
        and service_month > date_trunc('month',v_end)::date and status='open';
    get diagnostics v_waived = row_count;
    return jsonb_build_object('status','accepted','endsOn',v_end,'waivedDues',v_waived);
  end if;
  update public.school_class_withdrawal_requests
    set status='rejected',decided_by=p_owner,decided_at=now()
    where id=p_request;
  return jsonb_build_object('status','rejected');
end;
$$;
revoke all on function public.staff_class_withdrawal_decision(uuid,uuid,uuid,boolean,date)
  from public,anon,authenticated;
grant execute on function public.staff_class_withdrawal_decision(uuid,uuid,uuid,boolean,date)
  to service_role;

create or replace function public.create_class_monthly_dues(
  p_owner uuid,p_school uuid,p_service_month date
) returns jsonb language plpgsql set search_path='' as $$
declare
  inserted_count integer;
  unconfigured_count integer;
  card_count integer;
  deadline date;
begin
  perform 1 from public.class_schools
    where id=p_school and owner_user_id=p_owner and archived_at is null for update;
  if not found then raise no_data_found; end if;
  if p_service_month is null or extract(day from p_service_month)<>1 then
    raise invalid_parameter_value;
  end if;
  deadline := (p_service_month - interval '1 month')::date + 9;
  insert into public.school_class_monthly_dues
    (school_id,enrollment_id,service_month,amount_yen,payment_method,status,due_on)
  select e.school_id,e.id,p_service_month,e.contract_fee_yen,e.contract_payment_method,
    case when e.contract_payment_method='credit_card' then 'unavailable' else 'open' end,
    deadline
  from public.school_enrollments e
  where e.school_id=p_school and e.status='active'
    and (e.ends_on is null or e.ends_on >= p_service_month)
    and coalesce(e.contract_fee_yen,0)>0
    and e.contract_payment_method in ('onsite','bank_transfer','credit_card')
  on conflict (school_id,enrollment_id,service_month) do nothing;
  get diagnostics inserted_count = row_count;
  select count(*) into unconfigured_count from public.school_enrollments e
    where e.school_id=p_school and e.status='active'
      and (e.ends_on is null or e.ends_on >= p_service_month)
      and coalesce(e.contract_fee_yen,0)>0 and e.contract_payment_method is null;
  select count(*) into card_count from public.school_class_monthly_dues d
    where d.school_id=p_school and d.service_month=p_service_month
      and d.payment_method='credit_card' and d.status='unavailable';
  return jsonb_build_object('created',inserted_count,
    'unconfigured',unconfigured_count,'cardUnavailable',card_count,'dueOn',deadline);
end;
$$;
revoke all on function public.create_class_monthly_dues(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.create_class_monthly_dues(uuid,uuid,date) to service_role;
