-- Add the Course -> Course/Class tree while preserving legacy schedule IDs.
-- This migration is additive. Existing application code remains on the legacy
-- schedule tables until the design and operation APIs are migrated separately.
begin;

create table public.school_class_course_nodes (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.class_schools(id) on delete cascade,
  parent_course_id uuid,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  design_overrides jsonb not null default '{}'::jsonb
    check (jsonb_typeof(design_overrides) = 'object'),
  generation_rule jsonb
    check (generation_rule is null or jsonb_typeof(generation_rule) = 'object'),
  legacy_product_id uuid,
  legacy_schedule_id uuid,
  legacy_event_id uuid,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, legacy_product_id),
  unique (school_id, legacy_schedule_id),
  unique (school_id, legacy_event_id),
  foreign key (school_id, parent_course_id)
    references public.school_class_course_nodes(school_id, id) on delete restrict,
  foreign key (school_id, legacy_product_id)
    references public.school_class_products(school_id, id) on delete restrict,
  foreign key (school_id, legacy_schedule_id)
    references public.school_classes(school_id, id) on delete restrict,
  foreign key (legacy_event_id) references public.applications(id) on delete restrict
);

create index school_class_course_nodes_parent_idx
  on public.school_class_course_nodes(school_id, parent_course_id, sort_order);

create table public.school_class_occurrences (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.class_schools(id) on delete cascade,
  course_id uuid not null,
  name text not null check (char_length(btrim(name)) between 1 and 120),
  session_on date not null,
  starts_at time not null,
  duration_minutes integer not null check (duration_minutes between 5 and 1440),
  timezone text not null default 'Asia/Tokyo' check (timezone = 'Asia/Tokyo'),
  location jsonb not null check (jsonb_typeof(location) = 'object'),
  capacity integer check (capacity between 1 and 10000),
  design_overrides jsonb not null default '{}'::jsonb
    check (jsonb_typeof(design_overrides) = 'object'),
  status text not null default 'scheduled'
    check (status in ('scheduled', 'cancelled', 'completed')),
  legacy_schedule_id uuid,
  legacy_event_session_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, id),
  unique (school_id, course_id, session_on, starts_at),
  unique (school_id, course_id, legacy_event_session_at),
  foreign key (school_id, course_id)
    references public.school_class_course_nodes(school_id, id) on delete restrict,
  foreign key (school_id, legacy_schedule_id)
    references public.school_classes(school_id, id) on delete restrict,
  check (location ? 'kind')
);

create index school_class_occurrences_date_idx
  on public.school_class_occurrences(school_id, session_on, starts_at);

alter table public.school_class_visit_reservations
  add column occurrence_id uuid;
alter table public.school_class_visit_reservations
  add constraint school_class_visit_occurrence_fk
  foreign key (school_id, occurrence_id)
  references public.school_class_occurrences(school_id, id) on delete restrict;
create index school_class_visit_occurrence_idx
  on public.school_class_visit_reservations(school_id, occurrence_id)
  where occurrence_id is not null;

alter table public.school_class_surcharge_receipts
  add column occurrence_id uuid;
alter table public.school_class_surcharge_receipts
  add constraint school_class_surcharge_occurrence_fk
  foreign key (school_id, occurrence_id)
  references public.school_class_occurrences(school_id, id) on delete restrict;
create index school_class_surcharge_occurrence_idx
  on public.school_class_surcharge_receipts(school_id, occurrence_id)
  where occurrence_id is not null;

alter table public.school_class_course_nodes enable row level security;
alter table public.school_class_occurrences enable row level security;
revoke all on public.school_class_course_nodes, public.school_class_occurrences
  from public, anon, authenticated;
grant select, insert, update, delete on public.school_class_course_nodes,
  public.school_class_occurrences to service_role;
grant update(occurrence_id) on public.school_class_visit_reservations,
  public.school_class_surcharge_receipts to service_role;

-- Preserve each existing product ID as a root Course. Its existing design JSON
-- remains the source for legacy billing and enrollment code during transition.
insert into public.school_class_course_nodes
  (id, school_id, name, legacy_product_id, sort_order)
select p.id, p.school_id, p.name, p.id,
  row_number() over (partition by p.school_id order by p.name, p.id)::integer
from public.school_class_products p
on conflict (school_id, id) do nothing;

-- A repeating school_classes row becomes a child Course with a generation rule.
-- A row without a product remains a root Course. Neither is treated as a dated
-- Class occurrence. Existing IDs remain available through legacy_schedule_id.
insert into public.school_class_course_nodes
  (id, school_id, parent_course_id, name, generation_rule, legacy_schedule_id, sort_order)
select c.id, c.school_id, c.product_id, c.name,
  jsonb_build_object(
    'startsOn', c.starts_on,
    'startsAt', c.starts_at,
    'durationMinutes', c.duration_minutes,
    'cadence', c.cadence,
    'scheduleRules', coalesce(c.schedule_rules, '{}'::jsonb),
    'delivery', c.delivery,
    'location', c.location,
    'meetingUrl', c.meeting_url
  ),
  c.id,
  row_number() over (partition by c.school_id, c.product_id order by c.starts_at, c.name, c.id)::integer
from public.school_classes c
on conflict (school_id, id) do nothing;

-- Events and workshops are Courses too: each event session becomes one Class.
-- The original application remains the source for its public listing and entries.
insert into public.school_class_course_nodes
  (id, school_id, name, legacy_event_id, sort_order)
select a.id, a.class_event_school_id, a.title, a.id,
  row_number() over (partition by a.class_event_school_id order by a.title, a.id)::integer
from public.applications a
where a.class_event_school_id is not null and a.class_event is not null
on conflict (school_id, id) do nothing;

-- Materialize dated Class records for confirmed dates and dates already used by
-- reservations or receipts. Future dates can then be generated from the saved
-- rule and persisted by the new design API. Existing service records are kept.
with used_dates as (
  select c.school_id, s.class_id as legacy_schedule_id, day as session_on
  from public.school_class_monthly_schedules s
  join public.school_classes c on c.id = s.class_id
  cross join lateral unnest(s.days) as dates(day)
  where s.confirmed
  union
  select r.school_id, r.class_id, r.visit_on
  from public.school_class_visit_reservations r
  union
  select receipt.school_id, receipt.class_id, receipt.visit_on
  from public.school_class_surcharge_receipts receipt
), source_rows as (
  select distinct c.school_id, c.id as legacy_schedule_id, d.session_on,
    c.name, c.starts_at, c.duration_minutes, c.delivery, c.location, c.meeting_url
  from used_dates d
  join public.school_classes c on c.school_id=d.school_id and c.id=d.legacy_schedule_id
  left join public.school_class_products product
    on product.school_id=c.school_id and product.id=c.product_id
)
insert into public.school_class_occurrences
  (school_id, course_id, name, session_on, starts_at, duration_minutes, location, legacy_schedule_id)
select s.school_id, s.legacy_schedule_id, s.name, s.session_on, s.starts_at, s.duration_minutes,
  jsonb_strip_nulls(jsonb_build_object(
    'kind', s.delivery,
    'name', s.location,
    'meetingUrl', s.meeting_url
  )), s.legacy_schedule_id
from source_rows s
on conflict (school_id, course_id, session_on, starts_at) do nothing;

with event_sessions as (
  select a.class_event_school_id as school_id, a.id as event_id, a.title,
    coalesce(session.value->>'startsAt', a.class_event->>'startsAt')::timestamptz as starts_at,
    coalesce(session.value->>'location', a.class_event->>'location') as location,
    coalesce((session.value->>'durationMinutes')::integer,
      (a.class_event->>'durationMinutes')::integer, 60) as duration_minutes,
    session.ordinality
  from public.applications a
  cross join lateral (
    select value, ordinality
    from jsonb_array_elements(
      case when jsonb_typeof(a.class_event->'sessions')='array'
        then a.class_event->'sessions' else jsonb_build_array(a.class_event) end
    ) with ordinality
  ) session
  where a.class_event_school_id is not null and a.class_event is not null
), event_rows as (
  select e.*,
    (e.starts_at at time zone 'Asia/Tokyo')::date as session_on,
    (e.starts_at at time zone 'Asia/Tokyo')::time as starts_at_local
  from event_sessions e
  where e.starts_at is not null and e.duration_minutes between 5 and 1440
)
insert into public.school_class_occurrences
  (school_id, course_id, name, session_on, starts_at, duration_minutes, location, legacy_event_session_at)
select e.school_id, e.event_id, e.title, e.session_on, e.starts_at_local, e.duration_minutes,
  jsonb_build_object('kind', 'other', 'description', coalesce(e.location, '場所未設定')),
  e.starts_at
from event_rows e
on conflict (school_id, course_id, session_on, starts_at) do nothing;

update public.school_class_visit_reservations r
set occurrence_id=o.id
from public.school_class_occurrences o
where o.school_id=r.school_id and o.legacy_schedule_id=r.class_id
  and o.session_on=r.visit_on and r.occurrence_id is null;

update public.school_class_surcharge_receipts receipt
set occurrence_id=o.id
from public.school_class_occurrences o
where o.school_id=receipt.school_id and o.legacy_schedule_id=receipt.class_id
  and o.session_on=receipt.visit_on and receipt.occurrence_id is null;

commit;
