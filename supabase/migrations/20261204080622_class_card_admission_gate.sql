-- Card payment is not connected yet. Do not allow a manual receipt flag to
-- turn an unverified card payment into an active enrollment.
create or replace function public.class_admission_eligibility(p_school uuid,p_case uuid)
returns jsonb language plpgsql stable set search_path='' as $$
declare
  candidate public.school_admission_cases%rowtype;
  current_terms text;
  blockers text[] := array[]::text[];
begin
  select * into candidate from public.school_admission_cases
    where school_id=p_school and id=p_case;
  if not found then
    return jsonb_build_object('eligible',false,'blockers',jsonb_build_array('case_missing'));
  end if;
  if candidate.enrollment_id is not null then
    return jsonb_build_object('eligible',true,'blockers','[]'::jsonb);
  end if;
  current_terms := public.class_terms_for_admission(p_school,candidate.requested_class_id);
  if candidate.decision <> 'approved' then blockers := array_append(blockers,'approval_pending'); end if;
  if candidate.briefing not in ('skip','done') then blockers := array_append(blockers,'briefing_pending'); end if;
  if candidate.test not in ('skip','graded') then blockers := array_append(blockers,'test_pending'); end if;
  if candidate.starts_on is null then blockers := array_append(blockers,'start_date_missing'); end if;
  if candidate.consent_at is null or candidate.agreed_terms is distinct from current_terms then
    blockers := array_append(blockers,'terms_not_confirmed');
  end if;
  if candidate.deadline is not null and candidate.deadline < (now() at time zone 'Asia/Tokyo')::date then
    blockers := array_append(blockers,'deadline_expired');
  end if;
  if candidate.payment_method='credit_card' then
    blockers := array_append(blockers,'card_payment_unavailable');
  elsif (candidate.payment_method in ('onsite','bank_transfer') and candidate.received_at is null
    or candidate.payment_method is null and candidate.payment='advance' and candidate.received_at is null) then
    blockers := array_append(blockers,'payment_unconfirmed');
  end if;
  if candidate.applicant_audience in ('adult','minor') and (candidate.applicant_user_id is null or
    not public.verified_class_guardian(candidate.applicant_user_id,candidate.applicant_email)) then
    blockers := array_append(blockers,'applicant_account_unverified');
  end if;
  if candidate.briefing_followup is not null and
    (candidate.applicant_user_id is null or candidate.application_fields is null) then
    blockers := array_append(blockers,'application_incomplete');
  end if;
  return jsonb_build_object('eligible',cardinality(blockers)=0,'blockers',to_jsonb(blockers));
end;
$$;
revoke all on function public.class_admission_eligibility(uuid,uuid) from public,anon,authenticated;
grant execute on function public.class_admission_eligibility(uuid,uuid) to service_role;

create or replace function public.complete_direct_class_admission(p_owner uuid,p_school uuid,p_case uuid,p_start date,p_receipt boolean,p_auto boolean)
returns void language plpgsql set search_path='' as $$
declare
  c public.school_admission_cases%rowtype;
  plan jsonb;
  seats integer;
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner and archived_at is null for update;
  if not found then raise no_data_found; end if;
  select * into strict c from public.school_admission_cases where id=p_case and school_id=p_school for update;
  if c.enrollment_id is not null then return; end if;
  if c.source <> 'public' or c.applicant_audience is null or c.briefing <> 'skip'
    or c.test <> 'skip' or c.invite_token is not null or c.briefing_followup is not null
    or c.decision not in ('pending','approved') or (p_auto and c.direct_completion is distinct from 'automatic')
    then raise invalid_parameter_value; end if;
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
    received_at=case when p_receipt and not p_auto and
      (c.payment_method in ('onsite','bank_transfer') or (c.payment_method is null and c.payment='advance'))
      then now() else received_at end
    where id=p_case;
  perform public.finish_class_admission(p_owner,p_school,p_case);
end;
$$;
revoke all on function public.complete_direct_class_admission(uuid,uuid,uuid,date,boolean,boolean) from public,anon,authenticated;
grant execute on function public.complete_direct_class_admission(uuid,uuid,uuid,date,boolean,boolean) to service_role;
