-- A course is the canonical source for its intake route and terms. Older
-- recruitment offers can still contain route overrides and shared terms, so
-- resolve those values from the course whenever an offer targets one course.
create or replace function public.class_course_design_for_offer(p_school uuid, p_offer uuid)
returns jsonb language sql stable set search_path='' as $$
  select product.design
  from public.school_recruitment_offers offer
  join unnest(offer.class_ids) as offered(class_id) on true
  join public.school_classes lesson on lesson.id=offered.class_id and lesson.school_id=offer.school_id
  join public.school_class_products product on product.id=lesson.product_id and product.school_id=lesson.school_id
  where offer.id=p_offer and offer.school_id=p_school
  group by product.id,product.design,offer.class_ids
  having count(*)=cardinality(offer.class_ids)
  limit 1
$$;
revoke all on function public.class_course_design_for_offer(uuid,uuid) from public,anon,authenticated;
grant execute on function public.class_course_design_for_offer(uuid,uuid) to service_role;

create or replace function public.submit_school_offer(
  p_public uuid,p_offer uuid,p_class uuid,p_slot uuid,p_name text,p_applicant text,p_email text,
  p_information text,p_terms text,p_phone text
) returns table(case_id uuid,starts_at timestamptz,school_name text,kind text)
language plpgsql set search_path='' as $$
declare
  offer public.school_recruitment_offers%rowtype;
  recruitment public.school_recruitment%rowtype;
  candidate public.school_admission_cases%rowtype;
  booked record;
  terms text;
  design jsonb;
  route text;
  payment text;
begin
  select * into strict recruitment from public.school_recruitment where public_id=p_public and enabled for update;
  select * into strict offer from public.school_recruitment_offers
    where id=p_offer and school_id=recruitment.school_id and enabled for share;
  if offer.information is distinct from p_information or p_class is null or not(p_class=any(offer.class_ids)) or
    not exists(select 1 from public.school_classes where school_id=offer.school_id and id=p_class)
  then raise invalid_parameter_value; end if;
  design := public.class_course_design_for_offer(offer.school_id,p_offer);
  route := case design->>'applicationRoute'
    when 'briefing_then_apply' then 'briefing'
    when 'direct' then 'direct'
    else coalesce(offer.route_override,recruitment.route) end;
  if route='briefing' then
    select * into strict booked from public.book_school_intake(p_public,p_slot,p_name,p_applicant,p_email,recruitment.information,p_phone);
    update public.school_admission_cases c set recruitment_offer_id=p_offer, requested_class_id=p_class, intake_agreement=p_information
      where id=booked.case_id and (recruitment_offer_id is null or recruitment_offer_id=p_offer and requested_class_id=p_class);
    if not found then raise invalid_parameter_value; end if;
    return query select booked.case_id, booked.starts_at, booked.school_name, booked.kind;
  else
    if not exists(select 1 from public.class_schools s join public.profiles p on p.user_id=s.owner_user_id
      where s.id=offer.school_id and p.is_monitor) then raise no_data_found; end if;
    if design ? 'termsRequired' then
      terms := case when (design->>'termsRequired')::boolean then coalesce(design->>'termsText','') else '' end;
    else
      select settings.terms into terms from public.school_admission_settings settings where school_id=offer.school_id;
    end if;
    if coalesce(terms,'') is distinct from p_terms then raise invalid_parameter_value; end if;
    payment := recruitment.payment_mode;
    if jsonb_typeof(design->'paymentMethods')='array' and jsonb_array_length(design->'paymentMethods')>0 then
      payment := case design->'paymentMethods'->>0 when 'onsite' then 'onsite' else 'advance' end;
    end if;
    select * into candidate from public.school_admission_cases
      where recruitment_offer_id=p_offer and requested_class_id=p_class and applicant_email=p_email and name=p_name
        and source='public' and intake_slot_id is null and decision <> 'withdrawn';
    if not found then
      insert into public.school_admission_cases(id,school_id,name,contact,source,briefing,test,decision,payment,applicant_email,
        applicant_name,intake_agreement,consent_at,agreed_terms,recruitment_offer_id,requested_class_id)
      values(gen_random_uuid(),offer.school_id,p_name,p_email,'public','skip','skip','pending',payment,p_email,
        p_applicant,p_information,now(),p_terms,p_offer,p_class) returning * into candidate;
    elsif candidate.payment is distinct from payment or coalesce(candidate.agreed_terms,'') is distinct from coalesce(p_terms,'') then
      raise invalid_parameter_value;
    end if;
    return query select candidate.id,null::timestamptz,s.name,recruitment.kind from public.class_schools s where s.id=offer.school_id;
  end if;
end;
$$;
revoke all on function public.submit_school_offer(uuid,uuid,uuid,uuid,text,text,text,text,text,text) from public,anon,authenticated;
grant execute on function public.submit_school_offer(uuid,uuid,uuid,uuid,text,text,text,text,text,text) to service_role;

create or replace function public.submit_school_intake_profile(
  p_public uuid,p_offer uuid,p_class uuid,p_slot uuid,p_audience text,p_fields jsonb,p_information text,p_terms text
) returns table(case_id uuid,starts_at timestamptz,school_name text,kind text)
language plpgsql set search_path='' as $$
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
  design jsonb;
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
    design := public.class_course_design_for_offer(r.school_id,p_offer);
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
  if design->>'applicationRoute'='briefing_then_apply' then effective_route := 'briefing';
  elsif design->>'applicationRoute'='direct' then effective_route := 'direct';
  elsif p_offer is not null then
    select coalesce(o.route_override,r.route) into strict effective_route from public.school_recruitment_offers o
      where o.id=p_offer and o.school_id=r.school_id and o.enabled;
  end if;
  if p_offer is not null then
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
$$;
revoke all on function public.submit_school_intake_profile(uuid,uuid,uuid,uuid,text,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.submit_school_intake_profile(uuid,uuid,uuid,uuid,text,jsonb,text,text) to service_role;

create or replace function public.class_terms_for_admission(p_school uuid,p_class uuid)
returns text language plpgsql stable set search_path='' as $$
declare
  course_design jsonb;
  shared_terms text;
begin
  if p_class is not null then
    select product.design into course_design from public.school_classes lesson
      join public.school_class_products product on product.id=lesson.product_id and product.school_id=lesson.school_id
      where lesson.school_id=p_school and lesson.id=p_class;
  end if;
  if course_design ? 'termsRequired' then
    return case when (course_design->>'termsRequired')::boolean then coalesce(course_design->>'termsText','') else '' end;
  end if;
  select terms into shared_terms from public.school_admission_settings where school_id=p_school;
  return coalesce(shared_terms,'');
end;
$$;
revoke all on function public.class_terms_for_admission(uuid,uuid) from public,anon,authenticated;
grant execute on function public.class_terms_for_admission(uuid,uuid) to service_role;

create or replace function public.finish_class_admission(p_owner uuid,p_school uuid,p_case uuid)
returns void language plpgsql set search_path = '' as $$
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
    join public.class_schools s on s.id=c.school_id
    where c.id=p_case and c.school_id=p_school and s.owner_user_id=p_owner for update of c;
  if candidate.enrollment_id is not null then return; end if;
  if candidate.applicant_audience in ('adult','minor') and (candidate.applicant_user_id is null or
    not public.verified_class_guardian(candidate.applicant_user_id,candidate.applicant_email)) then
    raise exception 'verified applicant account required' using errcode='P0006';
  end if;
  current_terms := public.class_terms_for_admission(p_school,candidate.requested_class_id);
  if candidate.decision <> 'approved' or candidate.briefing not in ('skip','done') or candidate.test not in ('skip','graded')
     or candidate.starts_on is null or candidate.consent_at is null or candidate.agreed_terms is distinct from current_terms
     or (candidate.deadline is not null and candidate.deadline < (now() at time zone 'Asia/Tokyo')::date)
     or (candidate.payment='advance' and candidate.received_at is null)
     or (candidate.briefing_followup is not null and
       (candidate.applicant_user_id is null or candidate.application_fields is null)) then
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
