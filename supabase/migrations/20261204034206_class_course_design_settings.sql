-- Keep course recruitment settings on the Course node as the authoritative
-- design record. The legacy product JSON remains an atomic compatibility copy
-- for existing operation code.
begin;

create or replace function public.save_school_content_product(
  p_owner uuid,
  p_school uuid,
  p_product uuid,
  p_name text,
  p_design jsonb,
  p_classes uuid[]
)
returns void
language plpgsql
set search_path to ''
as $function$
declare
  v_price jsonb;
  v_settings jsonb;
begin
  perform 1 from public.class_schools where id=p_school and owner_user_id=p_owner for update;
  if not found then raise no_data_found; end if;
  if exists(
    select 1 from unnest(coalesce(p_classes, array[]::uuid[])) c(id)
    where not exists(select 1 from public.school_classes s
      where s.id=c.id and s.school_id=p_school and (s.product_id is null or s.product_id=p_product))
  ) then raise invalid_parameter_value; end if;
  if exists(
    select 1 from public.school_class_assignments a
    join public.school_class_assignments b on a.enrollment_id=b.enrollment_id
    where a.school_id=p_school and a.class_id=any(coalesce(p_classes, array[]::uuid[]))
      and not(b.class_id=any(coalesce(p_classes, array[]::uuid[])))
  ) or exists (
    select 1 from public.school_classes c where c.school_id=p_school and c.product_id=p_product
      and not(c.id=any(coalesce(p_classes, array[]::uuid[])))
      and (exists(select 1 from public.school_class_assignments a where a.class_id=c.id)
        or exists(select 1 from public.school_class_visit_reservations r where r.class_id=c.id))
  ) then raise invalid_parameter_value; end if;
  if exists(select 1 from public.school_class_products where id=p_product and school_id<>p_school) then
    raise no_data_found;
  end if;

  if nullif(p_design->>'walkInFee', '') is not null and p_design->>'walkInFee' <> 'null' then
    v_price := jsonb_build_object('kind', 'per_class', 'amountYen', (p_design->>'walkInFee')::integer);
  elsif coalesce((p_design->>'monthlyFee')::integer, 0) > 0 then
    v_price := jsonb_build_object('kind', 'monthly', 'amountYen', (p_design->>'monthlyFee')::integer,
      'includedVisits', coalesce((p_design->>'monthlyVisits')::integer, 1));
  else
    v_price := jsonb_build_object('kind', 'free');
  end if;

  v_settings := jsonb_strip_nulls(jsonb_build_object(
    'audience', case p_design->>'audience' when 'adult' then 'adult' when 'minor' then 'minor' end,
    'applicationRoute', p_design->'applicationRoute',
    'review', p_design->'reviewPolicy',
    'test', p_design->'testPolicy',
    'termsRequired', p_design->'termsRequired',
    'termsText', p_design->'termsText',
    'price', v_price,
    'paymentMethods', coalesce(p_design->'paymentMethods', '[]'::jsonb)
  ));

  insert into public.school_class_products(id,school_id,name,design)
  values(p_product,p_school,p_name,p_design)
  on conflict(id) do update set name=excluded.name,design=excluded.design;

  update public.school_classes set product_id=null
  where school_id=p_school and product_id=p_product
    and not(id=any(coalesce(p_classes, array[]::uuid[])));
  update public.school_classes set product_id=p_product
  where school_id=p_school and id=any(coalesce(p_classes, array[]::uuid[]));

  insert into public.school_class_course_nodes(id,school_id,name,legacy_product_id,design_overrides)
  values(p_product,p_school,p_name,p_product,v_settings)
  on conflict(school_id,id) do update
    set name=excluded.name, design_overrides=excluded.design_overrides, updated_at=now();
end;
$function$;

revoke all on function public.save_school_content_product(uuid,uuid,uuid,text,jsonb,uuid[])
  from public, anon, authenticated;
grant execute on function public.save_school_content_product(uuid,uuid,uuid,text,jsonb,uuid[])
  to service_role;

commit;
