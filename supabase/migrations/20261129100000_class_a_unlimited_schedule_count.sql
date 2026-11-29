-- CLASS A does not cap the number of class schedules. Free-tier pricing is based on actual usage,
-- not the number of schedules the owner makes available. Keep the active-enrollment limit in place.
drop trigger if exists class_a_limit_new_class on public.school_classes;
drop function if exists public.class_a_guard_new_class();
