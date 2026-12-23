// scripts/test-instagram-schema.cjs
// 2026-12-24 JST — PART: isolated Postgres migration/permission/deletion test.
// PGlite in-memory only. Minimal Auth/Storage/Vault stubs; no remote DB access,
// real Vault secrets, cron, external calls, or work mutations.
const assert=require('node:assert/strict'),fs=require('node:fs');
const {PGlite}=require('@electric-sql/pglite');
const owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',work='33333333-3333-4333-8333-333333333333',generation='44444444-4444-4444-8444-444444444444';
const id1='55555555-5555-4555-8555-555555555555',id2='66666666-6666-4666-8666-666666666666';
async function test(){const db=new PGlite();try{
 await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;
 create schema auth;create table auth.users(id uuid primary key);
 create schema storage;create table storage.buckets(id text primary key,name text,public boolean,file_size_limit bigint,allowed_mime_types text[]);
 create schema vault;create table vault.secrets(name text primary key,decrypted_secret text);
 create view vault.decrypted_secrets as select name,decrypted_secret from vault.secrets;
 create function vault.create_secret(s text,n text,d text) returns uuid language plpgsql as $$begin insert into vault.secrets values(n,s);return gen_random_uuid();end$$;
 create schema extensions;
 create function extensions.gen_random_bytes(n integer) returns bytea language sql as $$select decode(repeat('a1',n),'hex')$$;
 create function extensions.digest(s text,algorithm text) returns bytea language sql as $$select decode(repeat('b2',32),'hex')$$;
 create table public.parari_books(id uuid primary key,content text);
 insert into auth.users values ('${owner}'),('${other}');insert into public.parari_books values ('${work}','[PAGE] Original SSOT');`);
 for(const file of ['connection','reel-jobs','unified-login','publish','render','data-deletion'])await db.exec(fs.readFileSync('docs/parari/instagram-preview-'+file+'.sql','utf8'));
 const {rows:tables}=await db.query(`select c.relname,c.relrowsecurity as rls,has_table_privilege('anon',c.oid,'SELECT,INSERT,UPDATE,DELETE') as a,has_table_privilege('authenticated',c.oid,'SELECT,INSERT,UPDATE,DELETE') as b from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='r' and (c.relname like 'parari_instagram_%' or c.relname='parari_reel_cleanup_auth')`);
 assert.equal(tables.length,5);assert.ok(tables.every(x=>x.rls&&!x.a&&!x.b));
 const {rows:buckets}=await db.query(`select public,file_size_limit,allowed_mime_types from storage.buckets where id='parari-reel-temporary'`);assert.equal(buckets[0].public,false);assert.equal(Number(buckets[0].file_size_limit),25*1024*1024);assert.deepEqual(buckets[0].allowed_mime_types,['video/mp4']);
 for(const role of ['anon','authenticated']){await db.exec('set role '+role);await assert.rejects(db.query('select * from public.parari_instagram_connections'),/permission denied/);await assert.rejects(db.query('select public.parari_begin_instagram_deletion($1)',[owner]),/permission denied/);await db.exec('reset role');}
 await db.exec('set role service_role');
 const connection=id=>db.query(`insert into public.parari_instagram_connections(owner_user_id,generation,ig_user_id,username,account_type,granted_scopes,token_ciphertext,issued_at,expires_at,client_business_id,config_id) values ($1,$2,'123','synthetic','PROFESSIONAL',array['instagram_basic','instagram_content_publish'],'v1.synthetic',now(),now()+interval '1 hour','123','345')`,[id,generation]);
 await connection(owner);await connection(other);
 const job=(id,j,status='awaiting_upload')=>db.query(`insert into public.parari_instagram_reel_jobs(id,owner_user_id,work_id,account_generation,ig_user_id,idempotency_key,video_sha256,video_bytes,caption,status,destination_username,container_id) values ($1,$2,$3,$4,'123',$1,repeat('a',64),256,'synthetic',$5,'synthetic',case when $5='publishing' then '456' else null end)`,[j,id,work,generation,status]);
 await job(owner,id1,'publishing');await job(other,id2);
 await assert.rejects(job(owner,'77777777-7777-4777-8777-777777777777'),/duplicate key/);
 const render=id=>db.query('select public.parari_claim_reel_render($1) as ok',[id]);assert.equal((await render(owner)).rows[0].ok,true);assert.equal((await render(owner)).rows[0].ok,false);assert.equal((await render(other)).rows[0].ok,true);
 const begin=id=>db.query('select public.parari_begin_instagram_deletion($1) as status',[id]);assert.equal((await begin(owner)).rows[0].status,'busy');
 await db.query(`update public.parari_instagram_reel_jobs set status='published',media_id='789' where id=$1`,[id1]);
 assert.equal((await begin(owner)).rows[0].status,'queued');assert.equal((await begin(owner)).rows[0].status,'pending');
 for(const table of ['parari_instagram_connections','parari_instagram_reel_jobs','parari_instagram_reel_render_limits']){const {rows}=await db.query('select owner_user_id from public.'+table);assert.deepEqual(rows,[{owner_user_id:other}]);}
 await assert.rejects(connection(owner),/instagram_deletion_pending/);await assert.rejects(job(owner,id1),/instagram_deletion_pending/);await assert.rejects(render(owner),/instagram_deletion_pending/);
 await assert.rejects(db.query('update public.parari_instagram_connections set owner_user_id=$1 where owner_user_id=$2',[owner,other]),/instagram_owner_immutable/);
 const marker=await db.query(`select finish_after>=requested_at+interval '4 hours' as ok from public.parari_instagram_deletions where owner_user_id=$1`,[owner]);assert.equal(marker.rows[0].ok,true);
 await db.exec('reset role');assert.deepEqual((await db.query('select content from public.parari_books')).rows,[{content:'[PAGE] Original SSOT'}]);assert.equal((await db.query('select count(*)::int as n from auth.users')).rows[0].n,2);
 console.log('PASS: actual six SQL files in isolated Postgres — permissions, bucket, unique active job, render limits, busy/pending deletion, cross-owner and SSOT protection. Vault/Storage schemas mocked; no live writes.');
 }finally{await db.close();}}
test().catch(e=>{console.error(e);process.exitCode=1;});
