-- Keep the selected payment method separate from the existing payment
-- requirement/receipt fields used by admission completion.
alter table public.school_admission_cases
  add column if not exists payment_method text
  check (payment_method is null or payment_method in ('onsite','bank_transfer','credit_card'));

create or replace function public.set_class_admission_payment_method()
returns trigger language plpgsql set search_path='' as $$
declare
  design jsonb;
  methods jsonb;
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
  return new;
end;
$$;
revoke all on function public.set_class_admission_payment_method() from public,anon,authenticated;

drop trigger if exists school_admission_payment_method on public.school_admission_cases;
create trigger school_admission_payment_method
before insert or update of requested_class_id on public.school_admission_cases
for each row execute function public.set_class_admission_payment_method();

