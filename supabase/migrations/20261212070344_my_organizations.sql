-- Profiles are private, separate from published works and membership groups.
create table public.parari_organizations (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (length(btrim(name)) between 1 and 160),
  kind text not null check (kind in ('company','sole','group','person','business')),
  parent_id uuid,
  archived boolean not null default false,
  revision integer not null default 1,
  created_at timestamptz not null default now(),
  fields jsonb not null default '{}' check (jsonb_typeof(fields) = 'object' and octet_length(fields::text) <= 12582912),
  check ((kind = 'business') = (parent_id is not null)),
  -- Only first-level rows can be parents. Composite FKs also enforce ownership
  -- and prevent archiving a parent with active children, even under races.
  is_root boolean generated always as (parent_id is null) stored,
  needs_root boolean generated always as (true) stored,
  active_parent_state boolean generated always as (case when not archived then false end) stored,
  unique(owner_id,id,is_root),
  unique(owner_id,id,archived),
  foreign key(owner_id,parent_id,needs_root) references public.parari_organizations(owner_id,id,is_root),
  foreign key(owner_id,parent_id,active_parent_state) references public.parari_organizations(owner_id,id,archived)
);
create index parari_org_children on public.parari_organizations(owner_id,parent_id);
alter table public.parari_organizations enable row level security;
revoke all on public.parari_organizations from public, anon, authenticated;
grant select, delete, insert(name,kind,parent_id,fields),
  update(name,kind,parent_id,fields,archived,revision) on public.parari_organizations to authenticated;
create policy own_profiles on public.parari_organizations for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
