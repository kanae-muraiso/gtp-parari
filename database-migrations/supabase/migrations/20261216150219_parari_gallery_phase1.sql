-- PARARI GALLERY: separate operator-owned asset catalog, no changes to work SSOT.
-- All catalog and API-key access is server-side only. Published objects use immutable UUID paths.
begin;
create table public.parari_gallery_categories (
  slug text primary key check (length(slug) <= 64 and slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  labels jsonb not null check (jsonb_typeof(labels) = 'object' and coalesce(length(labels->>'ja'),0) between 1 and 100 and coalesce(length(labels->>'en'),0) between 1 and 100),
  sort_order integer not null default 0 check (sort_order between 0 and 100000),
  created_at timestamptz not null default now()
);
create table public.parari_gallery_assets (
  id uuid primary key,
  category_slug text not null references public.parari_gallery_categories(slug) on delete restrict,
  title text not null check (length(title) between 1 and 150),
  tags text[] not null default '{}' check (cardinality(tags) <= 20),
  source text not null check (length(source) between 1 and 500),
  license text not null check (length(license) between 1 and 1000),
  sha256 text not null unique check (sha256 ~ '^[a-f0-9]{64}$'),
  width integer not null check (width between 1 and 2560),
  height integer not null check (height between 1 and 2560),
  status text not null default 'draft' check (status in ('draft','published','hidden')),
  created_by text not null,
  created_at timestamptz not null default now(),
  published_at timestamptz,
  check ((status = 'draft' and published_at is null) or (status in ('published','hidden') and published_at is not null))
);
create index parari_gallery_assets_category_status_idx on public.parari_gallery_assets (category_slug,status,created_at desc);
create index parari_gallery_assets_created_idx on public.parari_gallery_assets (created_at desc,id);
create table public.parari_gallery_import_keys (
  id uuid primary key default gen_random_uuid(),
  label text not null check (length(label) between 1 and 100),
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid not null,
  created_at timestamptz not null default now(),
  revoked_at timestamptz
);
alter table public.parari_gallery_categories enable row level security;
alter table public.parari_gallery_assets enable row level security;
alter table public.parari_gallery_import_keys enable row level security;
revoke all on public.parari_gallery_categories, public.parari_gallery_assets, public.parari_gallery_import_keys from public, anon, authenticated, service_role;
grant select,insert,update on public.parari_gallery_categories, public.parari_gallery_assets, public.parari_gallery_import_keys to service_role;
-- No DELETE grant: catalog removal is a state transition, not destruction.
insert into public.parari_gallery_categories (slug,labels,sort_order) values
('retro-poster','{"ja":"レトロポスター","en":"Retro posters","ko":"레트로 포스터","zh-CN":"复古海报","zh-TW":"復古海報","es":"Carteles retro","pt-BR":"Pôsteres retrô","de":"Retro-Poster","fr":"Affiches rétro","it":"Poster retrò"}',10),
('blue-line-art','{"ja":"青い線画","en":"Blue line art","ko":"파란 선화","zh-CN":"蓝色线稿","zh-TW":"藍色線稿","es":"Dibujo lineal azul","pt-BR":"Traço azul","de":"Blaue Linienkunst","fr":"Dessin au trait bleu","it":"Disegni al tratto blu"}',20),
('editorial','{"ja":"エディトリアル","en":"Editorial","ko":"에디토리얼","zh-CN":"编辑插画","zh-TW":"編輯插畫","es":"Editorial","pt-BR":"Editorial","de":"Editorial","fr":"Éditorial","it":"Editoriale"}',30),
('flat-pop','{"ja":"フラット＆ポップ","en":"Flat & pop","ko":"플랫 & 팝","zh-CN":"扁平与波普","zh-TW":"扁平與普普","es":"Plano y pop","pt-BR":"Flat e pop","de":"Flat & Pop","fr":"Flat et pop","it":"Flat e pop"}',40),
('world-travel','{"ja":"世界の旅","en":"World travel","ko":"세계 여행","zh-CN":"世界旅行","zh-TW":"世界旅行","es":"Viajes por el mundo","pt-BR":"Viagens pelo mundo","de":"Weltreisen","fr":"Voyages dans le monde","it":"Viaggi nel mondo"}',50);

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types) values
('parari-gallery-drafts','parari-gallery-drafts',false,8388608,array['image/webp']::text[]),
('parari-gallery-public','parari-gallery-public',true,8388608,array['image/webp']::text[]);
-- Existing storage policies are scoped to their own buckets. No ordinary client receives
-- a write policy for either gallery bucket, or a read policy for drafts. Public GETs
-- of approved images do not give permission to list, change or remove objects.
commit;
