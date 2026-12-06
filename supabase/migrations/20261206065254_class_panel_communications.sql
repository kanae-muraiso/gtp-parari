create table public.school_class_panel_communications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.class_schools(id) on delete cascade,
  enrollment_id uuid not null references public.school_enrollments(id) on delete cascade,
  panel_key text not null check (length(panel_key) between 8 and 80),
  requested_by uuid not null,
  request_text text not null default '',
  response_text text not null default '',
  status text not null check (status in ('pending', 'approved', 'denied')) default 'pending',
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  decided_by uuid,
  revision integer not null default 1
);

create index school_class_panel_communications_owner_idx
  on public.school_class_panel_communications (school_id, status, requested_at desc);
create index school_class_panel_communications_member_idx
  on public.school_class_panel_communications (school_id, enrollment_id, panel_key, requested_at desc);
create unique index school_class_panel_communications_pending_idx
  on public.school_class_panel_communications (school_id, enrollment_id, panel_key)
  where status = 'pending';

alter table public.school_class_panel_communications enable row level security;
revoke all on public.school_class_panel_communications from public, anon, authenticated;
grant select, insert, update on public.school_class_panel_communications to service_role;

create table public.school_class_panel_choices (
  school_id uuid not null references public.class_schools(id) on delete cascade,
  enrollment_id uuid not null references public.school_enrollments(id) on delete cascade,
  panel_key text not null check (length(panel_key) between 8 and 80),
  choice_key text not null check (length(choice_key) between 8 and 80),
  selected_by uuid not null,
  selected_at timestamptz not null default now(),
  primary key (school_id, enrollment_id, panel_key)
);

alter table public.school_class_panel_choices enable row level security;
revoke all on public.school_class_panel_choices from public, anon, authenticated;
grant select, insert, update on public.school_class_panel_choices to service_role;
