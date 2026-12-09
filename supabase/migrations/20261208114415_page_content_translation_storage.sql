-- PAGE localization editions: service-only storage, separate from SSOT.
-- Never expose this table as an independent reader/public endpoint.
create table public.parari_page_translations (
  page_id uuid not null references public.parari_books(id) on delete cascade,
  locale text not null check (locale in ('ja','en','ko','zh-CN','zh-TW','es','pt-BR','de','fr','it')),
  source_locale text not null check (source_locale in ('ja','en','ko','zh-CN','zh-TW','es','pt-BR','de','fr','it')),
  grammar_version text not null check (length(grammar_version) between 1 and 64),
  source_revision text not null check (source_revision ~ '^[a-f0-9]{64}$'),
  status text not null check (status in ('draft','published')),
  translated_values jsonb not null check (jsonb_typeof(translated_values) = 'object' and translated_values <> '{}'::jsonb and octet_length(translated_values::text) <= 1048576),
  row_version integer not null default 1 check (row_version > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (page_id, locale, status),
  check (locale <> source_locale)
);
alter table public.parari_page_translations enable row level security;
revoke all on table public.parari_page_translations from public, anon, authenticated;
grant select, insert, update, delete on table public.parari_page_translations to service_role;
comment on table public.parari_page_translations is 'Server-only PAGE translation editions; all access must follow parent work authorization, PAGEINFO opt-in, grammar and source revision validation. Draft and published versions are separate.';
