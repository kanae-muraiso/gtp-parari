-- One database rule set drives both the visible readiness check and the
-- operation that finalizes enrollment.
create or replace function public.set_class_admission_payment_method()
returns trigger language plpgsql set search_path='' as $$
declare
  design jsonb;
  methods jsonb;
  fee integer;
begin
  if new.requested_class_id is null then
    new.payment_method := null;
    return new;
  end if;
  select product.design into design
  from public.school_classes lesson
  join public.school_class_products product on product.id=lesson.product_id and product.school_id=lesson.school_id
  where lesson.school_id=new.school_id and lesson.id=new.requested_class_id;
  methods := design->'paymentMethods';
  new.payment_method := case
    when jsonb_typeof(methods)='array' and jsonb_array_length(methods)>0 then methods->>0
    else null end;
  fee := coalesce(nullif(design->>'walkInFee','')::integer,nullif(design->>'monthlyFee','')::integer,0);
  if new.payment_method='onsite' then
    new.payment := 'onsite';
  elsif new.payment_method in ('bank_transfer','credit_card') then
    new.payment := 'advance';
  elsif fee=0 then
    new.payment := 'free';
  end if;
  return new;
end;
$$;
revoke all on function public.set_class_admission_payment_method() from public,anon,authenticated;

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
  if (candidate.payment_method in ('onsite','bank_transfer','credit_card') and candidate.received_at is null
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

create or replace function public.class_admission_eligibility_for_school(p_school uuid)
returns table(case_id uuid,eligible boolean,blockers text[],current_terms text)
language sql stable set search_path='' as $$
  select c.id,(result.value->>'eligible')::boolean,
    array(select jsonb_array_elements_text(result.value->'blockers')),
    public.class_terms_for_admission(c.school_id,c.requested_class_id)
  from public.school_admission_cases c
  cross join lateral (select public.class_admission_eligibility(p_school,c.id) as value) result
  where c.school_id=p_school and c.enrollment_id is null
$$;
revoke all on function public.class_admission_eligibility_for_school(uuid) from public,anon,authenticated;
grant execute on function public.class_admission_eligibility_for_school(uuid) to service_role;

create or replace function public.finish_class_admission(p_owner uuid,p_school uuid,p_case uuid)
returns void language plpgsql set search_path='' as $$
declare
  candidate public.school_admission_cases%rowtype;
  member_user uuid;
  member_id uuid;
  existed boolean;
  product jsonb;
  eligible uuid[];
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner for update;
  if not found then raise no_data_found; end if;
  select c.* into strict candidate from public.school_admission_cases c
    join public.class_schools s on s.id=c.school_id
    where c.id=p_case and c.school_id=p_school and s.owner_user_id=p_owner for update of c;
  if candidate.enrollment_id is not null then return; end if;
  if candidate.applicant_audience in ('adult','minor') and (candidate.applicant_user_id is null or
    not public.verified_class_guardian(candidate.applicant_user_id,candidate.applicant_email)) then
    raise exception 'verified applicant account required' using errcode='P0006';
  end if;
  if not coalesce((public.class_admission_eligibility(p_school,p_case)->>'eligible')::boolean,false) then
    raise exception 'admission requirements incomplete' using errcode='22023';
  end if;
  if candidate.applicant_audience='adult' or candidate.briefing_followup #>> '{design,audience}'='adult' then
    member_user := candidate.applicant_user_id;
  elsif candidate.applicant_audience='minor' then
    member_user := candidate.learner_user_id;
  end if;
  select exists(select 1 from public.school_enrollments where school_id=p_school and
    (id=candidate.id or (member_user is not null and user_id=member_user))) into existed;
  perform public.add_class_a_member(p_owner,p_school,candidate.id,candidate.name,member_user);
  if member_user is null then
    member_id := candidate.id;
  else
    select id into strict member_id from public.school_enrollments where school_id=p_school and user_id=member_user;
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
  update public.school_admission_cases set enrollment_id=member_id,revision=revision+1 where id=candidate.id;
end;
$$;
revoke all on function public.finish_class_admission(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.finish_class_admission(uuid,uuid,uuid) to service_role;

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
    received_at=case when p_receipt and not p_auto and (c.payment='advance' or c.payment_method='onsite') then now() else received_at end
    where id=p_case;
  perform public.finish_class_admission(p_owner,p_school,p_case);
end;
$$;
revoke all on function public.complete_direct_class_admission(uuid,uuid,uuid,date,boolean,boolean) from public,anon,authenticated;
grant execute on function public.complete_direct_class_admission(uuid,uuid,uuid,date,boolean,boolean) to service_role;
