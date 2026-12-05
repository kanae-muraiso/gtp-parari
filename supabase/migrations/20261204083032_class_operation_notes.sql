create table public.school_class_operation_notes (
  school_id uuid not null references public.class_schools(id) on delete cascade,
  class_id uuid not null,
  session_on date not null,
  memo text not null default '' check (char_length(memo)<=5000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (school_id,class_id,session_on),
  foreign key (school_id,class_id)
    references public.school_classes(school_id,id) on delete cascade
);
alter table public.school_class_operation_notes enable row level security;
revoke all on public.school_class_operation_notes from public,anon,authenticated;
grant select,insert,update,delete on public.school_class_operation_notes to service_role;
