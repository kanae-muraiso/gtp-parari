const {PGlite}=require(process.cwd()+"/node_modules/@electric-sql/pglite");
const assert=require("node:assert/strict");
const fs=require("node:fs");
(async()=>{
const db=new PGlite();
await db.exec(`
create role anon; create role authenticated;
create schema auth;
create function auth.uid() returns uuid language sql stable as 'select nullif(current_setting(''request.jwt.claim.sub'', true), '''')::uuid';
grant usage on schema auth to anon,authenticated;
create table parari_books(id uuid primary key,owner uuid,title text,content text,visibility text,is_public bool, created_at timestamptz,updated_at timestamptz,published_at timestamptz,stable_slug text,custom_slug text,slug text,entry_mode text,show_in_profile_works bool,profile_works_order int,is_deleted bool,expires_at timestamptz);
create table commerce_products(work_id uuid, product_type text, active bool);
create table parari_work_collaborators(work_id uuid,user_id uuid,role text);
alter table parari_books enable row level security;
grant select on parari_books,parari_work_collaborators to anon,authenticated;
create policy existing_access on parari_books for select to anon,authenticated using (true);
insert into parari_books(id,owner,title,content,visibility) values
('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','title','[T audience=paid]'||chr(10)||'SECRET','public'),
('cccccccc-cccc-4ccc-cccc-cccccccccccc','bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb','ordinary','[T]'||chr(10)||'PUBLIC','public');
`);
await db.exec(fs.readFileSync("supabase/migrations/20261216032359_panel_audience_source_guard.sql","utf8"));
await db.exec("grant select on parari_public_work_cards to anon,authenticated; set role authenticated;");
assert.deepEqual((await db.query("select title from parari_books")).rows,[{title:"ordinary"}]);
assert.equal((await db.query("select cover_image from parari_public_work_cards where title='title'")).rows[0].cover_image,"");
await db.exec("set request.jwt.claim.sub='bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb'");
assert.equal((await db.query("select title from parari_books")).rows.length,2);
await db.exec("reset role; insert into parari_work_collaborators values ('aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa','dddddddd-dddd-4ddd-dddd-dddddddddddd','editor'); set role authenticated; set request.jwt.claim.sub='dddddddd-dddd-4ddd-dddd-dddddddddddd'");
assert.equal((await db.query("select title from parari_books")).rows.length,2);
await db.exec("reset role; set role anon; set request.jwt.claim.sub=''");
assert.deepEqual((await db.query("select title from parari_books")).rows,[{title:"ordinary"}]);
console.log("RLS: existing reader denied marked source, owner+editor allowed, ordinary unchanged, metadata fallback safe.");
await db.close();
})().catch(e=>{console.error(e);process.exit(1)});
