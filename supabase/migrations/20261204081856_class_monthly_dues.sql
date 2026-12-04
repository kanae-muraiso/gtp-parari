-- Keep the enrolled course's payment method as a contract snapshot. Existing
-- enrollments remain null until their original method is known; do not infer it
-- from today's design.
alter table public.school_enrollments
  add column if not exists contract_payment_method text
  check (contract_payment_method is null or contract_payment_method in
    ('free','onsite','bank_transfer','credit_card'));

-- Migrate only an exact method already captured on the admission record.
with first_recorded_method as (
  select distinct on (c.school_id,c.enrollment_id)
    c.school_id,c.enrollment_id,c.payment_method
  from public.school_admission_cases c
  where c.enrollment_id is not null and c.payment_method is not null
  order by c.school_id,c.enrollment_id,c.created_at,c.id
)
update public.school_enrollments e set contract_payment_method=m.payment_method
from first_recorded_method m
where e.school_id=m.school_id and e.id=m.enrollment_id
  and e.contract_payment_method is null;

create table public.school_class_monthly_dues (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.class_schools(id) on delete cascade,
  enrollment_id uuid not null,
  service_month date not null check (extract(day from service_month)=1),
  amount_yen integer not null check (amount_yen > 0),
  payment_method text not null check (payment_method in ('onsite','bank_transfer','credit_card')),
  status text not null default 'open' check (status in ('open','paid','waived','unavailable')),
  due_on date not null,
  paid_at timestamptz,
  recorded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (school_id,enrollment_id,service_month),
  foreign key (school_id,enrollment_id)
    references public.school_enrollments(school_id,id) on delete cascade,
  check ((status='paid') = (paid_at is not null))
);
create index school_class_monthly_dues_month_idx
  on public.school_class_monthly_dues(school_id,service_month,status,due_on);
alter table public.school_class_monthly_dues enable row level security;
revoke all on public.school_class_monthly_dues from public,anon,authenticated;
grant select,insert,update on public.school_class_monthly_dues to service_role;

create or replace function public.snapshot_class_contract_payment_method()
returns trigger language plpgsql set search_path='' as $$
declare
  selected_method text;
begin
  if new.enrollment_id is null or new.enrollment_id is not distinct from old.enrollment_id
    or new.requested_class_id is null then return new; end if;
  selected_method := new.payment_method;
  if selected_method is null and new.payment='free' then selected_method := 'free'; end if;
  if selected_method in ('free','onsite','bank_transfer','credit_card') then
    update public.school_enrollments
      set contract_payment_method=selected_method
      where school_id=new.school_id and id=new.enrollment_id
        and contract_payment_method is null;
  end if;
  return new;
end;
$$;
revoke all on function public.snapshot_class_contract_payment_method() from public,anon,authenticated;
drop trigger if exists snapshot_class_contract_payment_method on public.school_admission_cases;
create trigger snapshot_class_contract_payment_method
after update of enrollment_id on public.school_admission_cases
for each row when (old.enrollment_id is distinct from new.enrollment_id)
execute function public.snapshot_class_contract_payment_method();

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
    and coalesce(e.contract_fee_yen,0)>0
    and e.contract_payment_method in ('onsite','bank_transfer','credit_card')
  on conflict (school_id,enrollment_id,service_month) do nothing;
  get diagnostics inserted_count = row_count;
  select count(*) into unconfigured_count from public.school_enrollments e
    where e.school_id=p_school and e.status='active' and coalesce(e.contract_fee_yen,0)>0
      and e.contract_payment_method is null;
  select count(*) into card_count from public.school_class_monthly_dues d
    where d.school_id=p_school and d.service_month=p_service_month
      and d.payment_method='credit_card' and d.status='unavailable';
  return jsonb_build_object('created',inserted_count,
    'unconfigured',unconfigured_count,'cardUnavailable',card_count,'dueOn',deadline);
end;
$$;
revoke all on function public.create_class_monthly_dues(uuid,uuid,date) from public,anon,authenticated;
grant execute on function public.create_class_monthly_dues(uuid,uuid,date) to service_role;

create or replace function public.record_class_monthly_due_payment(
  p_owner uuid,p_school uuid,p_due uuid
) returns void language plpgsql set search_path='' as $$
declare v_due public.school_class_monthly_dues%rowtype;
begin
  perform 1 from public.class_schools
    where id=p_school and owner_user_id=p_owner and archived_at is null for update;
  if not found then raise no_data_found; end if;
  select * into strict v_due from public.school_class_monthly_dues
    where id=p_due and school_id=p_school for update;
  if v_due.payment_method='credit_card' or v_due.status='unavailable' then
    raise invalid_parameter_value;
  end if;
  if v_due.status='paid' then return; end if;
  if v_due.status<>'open' then raise invalid_parameter_value; end if;
  update public.school_class_monthly_dues
    set status='paid',paid_at=now(),recorded_by=p_owner
    where id=p_due and school_id=p_school;
end;
$$;
revoke all on function public.record_class_monthly_due_payment(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.record_class_monthly_due_payment(uuid,uuid,uuid) to service_role;
