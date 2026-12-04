-- Only snapshot a payment method onto the newly created enrollment from its
-- exact admission record. Never fill a missing legacy contract from a later
-- design change or an unrelated enrollment.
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
        and contract_payment_method is null and joined_at>=new.created_at;
  end if;
  return new;
end;
$$;
revoke all on function public.snapshot_class_contract_payment_method() from public,anon,authenticated;
