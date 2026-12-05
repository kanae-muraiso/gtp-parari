create table public.school_event_operation_notes (
  school_id uuid not null references public.class_schools(id) on delete cascade,
  event_id uuid not null references public.applications(id) on delete cascade,
  session_at timestamptz not null,
  memo text not null default '' check (char_length(memo) <= 5000),
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (school_id, event_id, session_at)
);
alter table public.school_event_operation_notes enable row level security;
revoke all on public.school_event_operation_notes from public, anon, authenticated;
grant select, insert, update, delete on public.school_event_operation_notes to service_role;
