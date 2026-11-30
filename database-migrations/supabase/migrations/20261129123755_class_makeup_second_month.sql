do $migration$
declare
  target regprocedure;
  definition text;
  old_clause constant text := 'case when plan->>''makeupExpiry''=''same_month'' then interval ''1 month'' else interval ''2 months'' end';
  new_clause constant text := 'case plan->>''makeupExpiry'' when ''same_month'' then interval ''1 month'' when ''second_month'' then interval ''3 months'' else interval ''2 months'' end';
begin
  foreach target in array array[
    'public.grant_school_class_makeup(uuid,uuid,uuid,uuid,date)'::regprocedure,
    'public.report_class_member_absence(uuid,uuid,uuid,uuid,date,boolean)'::regprocedure
  ] loop
    definition := pg_get_functiondef(target);
    if strpos(definition, new_clause) > 0 then continue; end if;
    if strpos(definition, old_clause) = 0 then
      raise exception 'Unexpected makeup expiry calculation in %', target;
    end if;
    execute replace(definition, old_clause, new_clause);
  end loop;
end
$migration$;
