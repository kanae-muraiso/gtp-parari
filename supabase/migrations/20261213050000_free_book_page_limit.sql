-- Only change growth checks. Keep the historical 70-row storage pool so
-- previously written 11–20 PAGE books do not consume new standalone slots.
do $patch$
declare
  definition text := pg_get_functiondef('public.parari_enforce_plan_limits()'::regprocedure);
begin
  if position('page_cap int := 20;' in definition)=0 or
     position('count_pages>=book_cap*page_cap+work_cap' in definition)=0 then
    raise exception 'Unexpected BOOK quota function. Review before migrating.';
  end if;
  definition := replace(definition,'page_cap int := 20;', 'page_cap int := 10;');
  execute replace(definition, 'count_pages>=book_cap*page_cap+work_cap',
    'count_pages>=greatest(70,book_cap*page_cap+work_cap)');
end;
$patch$;
