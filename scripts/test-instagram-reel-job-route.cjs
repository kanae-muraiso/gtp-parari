// scripts/test-instagram-reel-job-route.cjs
// 2026-12-24 JST — PART: production-gated Reel endpoint integration regression.
// No real DB, Storage, Meta requests, credentials, or publication. Execute actual
// route and policies against isolated in-memory CAS/storage/provider doubles.
const assert=require('node:assert/strict'),fs=require('node:fs'),ts=require('typescript');
const {createHash,randomUUID}=require('node:crypto');
function load(file,mocks={}){
 const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}}).outputText;
 const module={exports:{}};new Function('require','module','exports',code)(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),module,module.exports);return module.exports;
}
const origin='https://parari.app',owner='11111111-1111-4111-8111-111111111111',other='22222222-2222-4222-8222-222222222222',work='33333333-3333-4333-8333-333333333333';
const enc=Buffer.alloc(32,9).toString('base64url');
Object.assign(process.env,{VERCEL_ENV:'production',NEXT_PUBLIC_SUPABASE_URL:'https://gqlwepkldjxqvlfxsoel.supabase.co',NEXT_PUBLIC_PARARI_REELS_ENABLED:'1',PARARI_INSTAGRAM_PRODUCTION_ENABLED:'1',PARARI_INSTAGRAM_PRODUCTION_DATA_ENABLED:'1',PARARI_INSTAGRAM_CONNECT_ENABLED:'1',PARARI_INSTAGRAM_PUBLISH_ENABLED:'1',PARARI_INSTAGRAM_APP_ID:'1234',PARARI_INSTAGRAM_CONFIG_ID:'5678',PARARI_INSTAGRAM_APP_SECRET:'synthetic',PARARI_INSTAGRAM_API_VERSION:'v25.0',PARARI_INSTAGRAM_REDIRECT_URI:origin+'/api/instagram/oauth/callback',PARARI_INSTAGRAM_TOKEN_ENCRYPTION_KEY:enc});
const api=load('src/lib/parari/instagram/api.ts',{'server-only':{}});
const release=load('src/lib/parari/instagram/releasePolicy.ts',{'server-only':{}});
const connectionPolicy=load('src/lib/parari/instagram/connectionPolicy.ts',{'server-only':{},'./api':api,'./releasePolicy':release});
const policy=load('src/lib/parari/instagram/reelJobPolicy.ts');
const source=load('src/lib/parari/reels/sourcePolicy.ts');
function box(kind,...data){const b=Buffer.concat(data),h=Buffer.alloc(8);h.writeUInt32BE(8+b.length);h.write(kind,4);return Buffer.concat([h,b]);}
const mvhd=Buffer.alloc(20);mvhd.writeUInt32BE(1000,12);mvhd.writeUInt32BE(6000,16);
const avc=Buffer.alloc(28);avc.writeUInt16BE(720,24);avc.writeUInt16BE(1280,26);
function track(k,d){const desc=Buffer.alloc(8);desc.writeUInt32BE(1,4);return box('trak',box('mdia',box('minf',box('stbl',box('stsd',desc,box(k,d))))));}
const video=Buffer.concat([box('ftyp',Buffer.from('isom')),box('moov',box('mvhd',mvhd),track('avc1',avc),track('mp4a',Buffer.alloc(28))),box('mdat',Buffer.alloc(60))]);
assert.ok(policy.validGeneratedMp4(video));
const intent=()=>({action:'create',workId:work,idempotencyKey:randomUUID(),sha256:createHash('sha256').update(video).digest('hex'),bytes:video.length,caption:'Synthetic Reel',shareToFeed:false,username:'test_creator',confirmed:true});
let row,connection,visibility,sale,photos,bytes,removed,changed,created,published,externalStatus,providerFails,limit,uploads,storageFail;
const timestamp=()=>new Date(Date.now()-(changed++%1000)).toISOString();
const copy=r=>r?{...r}:null;
function reset(){row=null;changed=0;visibility='public';sale=false;photos=true;bytes=video;removed=created=published=uploads=limit=0;externalStatus='FINISHED';providerFails=false;storageFail=false;connection={generation:randomUUID(),ig_user_id:'123',username:'test_creator',token_ciphertext:api.encryptInstagramToken('synthetic_token',owner,'123',enc),expires_at:new Date(Date.now()+600000).toISOString(),config_id:'5678',granted_scopes:[...api.INSTAGRAM_SCOPES]};}
const own=(id,j)=>row&&row.owner_user_id===id&&(!j||row.id===j);
const store={
 loadJob:async(id,j)=>copy(own(id,j)?row:null),latestJob:async(id,w)=>copy(own(id)&&row.work_id===w?row:null),
 activeJob:async id=>copy(own(id)&&policy.isActive(row.status)?row:null),findIntent:async(id,k)=>copy(own(id)&&row.idempotency_key===k?row:null),countRecent:async()=>limit,
 createJob:async fields=>{if(row&&policy.isActive(row.status))return null;row={...fields,status:'awaiting_upload',confirmed_at:timestamp(),updated_at:timestamp(),expires_at:new Date(Date.now()+600000).toISOString(),container_id:null,media_id:null,permalink:null,error_code:null,media_removed_at:null};return copy(row);},
 transition:async(r,status,fields={})=>{if(!own(r.owner_user_id,r.id)||row.status!==r.status||row.updated_at!==r.updated_at)return null;row={...row,...fields,status,updated_at:timestamp()};return copy(row);},
 signedUpload:async r=>{assert.equal(r.owner_user_id,owner);uploads++;if(storageFail)throw Error('temporary');return {path:policy.jobPath(owner,r.id),token:'synthetic_upload'};},
 readVideo:async r=>{assert.equal(r.owner_user_id,owner);return bytes;},signVideo:async r=>'https://storage.example.test/'+policy.jobPath(owner,r.id),
 removeVideo:async r=>{assert.equal(r.owner_user_id,owner);removed++;row.media_removed_at=timestamp();return true;}
};
const admin={auth:{getUser:async token=>({data:{user:token==='owner'?{id:owner}:token==='other'?{id:other}:null},error:null})},from:table=>{assert.ok(['parari_books','commerce_products'].includes(table));const filters={};const q={select:()=>q,eq:(k,v)=>{filters[k]=v;return q;},limit:()=>q,maybeSingle:async()=>({error:null,data:table==='parari_books'?(filters.owner===owner&&filters.id===work?{id:work,owner,visibility,is_deleted:false,content:'synthetic SSOT',title:'Test'}:null):(sale?{id:'synthetic-product'}:null)})};return q;}};
const route=load('src/app/api/instagram/reel-jobs/route.ts',{
 'next/server':{NextResponse:{json:(body,init)=>Response.json(body,init)}},'@/lib/billing/supabaseAdmin':{supabaseAdmin:admin},
 '@/lib/parari/reader/compileAuthorizedWork':{compileAuthorizedWork:async(w,reader)=>{assert.equal(reader,null);return {reader:{},error:null};}},
 '@/lib/parari/reels/sourcePolicy':{...source,selectPublicReelSources:()=>({photos:photos?[{id:'synthetic'}]:[]})},
 '@/lib/parari/instagram/connectionPolicy':connectionPolicy,'@/lib/parari/instagram/connectionStore':{getConnection:async id=>id===owner?copy(connection):null},
 '@/lib/parari/instagram/api':{...api,getInstagramAccount:async()=>({userId:'123',username:'test_creator'}),createInstagramReelContainer:async()=>{created++;return '987';},getInstagramContainerStatus:async()=>externalStatus,publishInstagramReel:async()=>{published++;if(providerFails)throw new api.InstagramApiError('providerUnavailable');return '654';},getInstagramReelPermalink:async()=> 'https://www.instagram.com/reel/synthetic/'},
 '@/lib/parari/instagram/reelJobPolicy':policy,'@/lib/parari/instagram/reelJobStore':store
});
// Fail loudly if an indirect provider request ever escapes a stub.
global.fetch=async()=>{throw Error('Unexpected network call in test');};
async function call(body,{token='owner',host=origin,sourceOrigin=origin}={}){
 const r=new Request(host+'/api/instagram/reel-jobs?workId='+work,{method:body?'POST':'GET',headers:{Authorization:'Bearer '+token,Origin:sourceOrigin,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});r.nextUrl=new URL(r.url);
 const res=await (body?route.POST(r):route.GET(r));assert.equal(res.headers.get('cache-control'),'private, no-store');return {status:res.status,...await res.json()};
}
const advance=()=>call({action:'advance',jobId:row.id});
const age=ms=>{row.updated_at=new Date(Date.now()-ms).toISOString();};
async function ready(){const made=await call(intent());assert.equal(made.job.status,'awaiting_upload');assert.equal((await advance()).job.status,'processing');age(16000);assert.equal((await advance()).job.status,'ready');}
async function test(){
 reset();
 assert.equal((await call(intent(),{token:'bad'})).status,401);
 assert.equal((await call(intent(),{token:'other'})).status,403);
 assert.equal((await call(intent(),{sourceOrigin:'https://other.test'})).status,403);
 assert.equal((await call(intent(),{host:'https://other.test'})).status,404);
 process.env.PARARI_INSTAGRAM_PRODUCTION_ENABLED='0';assert.equal((await call(intent())).status,404);process.env.PARARI_INSTAGRAM_PRODUCTION_ENABLED='1';
 process.env.PARARI_INSTAGRAM_PUBLISH_ENABLED='0';assert.equal((await call(intent())).status,404);process.env.PARARI_INSTAGRAM_PUBLISH_ENABLED='1';
 process.env.NEXT_PUBLIC_SUPABASE_URL='https://nthvimbghnxiqrilwgkp.supabase.co';assert.equal((await call(intent())).status,404);process.env.NEXT_PUBLIC_SUPABASE_URL='https://gqlwepkldjxqvlfxsoel.supabase.co';
 assert.equal((await call({...intent(),confirmed:false})).status,400);
 visibility='private';assert.equal((await call(intent())).code,'notPublic');visibility='public';
 sale=true;assert.equal((await call(intent())).code,'paid');sale=false;
 photos=false;assert.equal((await call(intent())).code,'noPhotos');photos=true;
 const goodConnection=copy(connection);connection.expires_at=new Date(0).toISOString();assert.equal((await call(intent())).code,'tokenExpired');connection=goodConnection;
 limit=20;assert.equal((await call(intent())).status,429);limit=0;
 assert.equal(published,0);assert.equal(uploads,0);assert.equal(row,null);
 // Idempotent uploads and account isolation, then concurrent advance.
 const i=intent();storageFail=true;const a=await call(i);assert.equal(a.job.status,'awaiting_upload');assert.equal(a.upload,undefined);storageFail=false;
 const again=await call(i);assert.equal(a.job.id,again.job.id);assert.equal((await call({...i,caption:'different'})).status,409);
 assert.equal((await call(intent())).code,'activeJob');assert.equal((await call({action:'advance',jobId:row.id},{token:'other'})).status,404);
 await Promise.all([advance(),advance()]);assert.equal(row.status,'processing');assert.equal(created,1);
 await advance();assert.equal(row.status,'processing');age(16000);await advance();assert.equal(row.status,'ready');
 await Promise.all([advance(),advance()]);assert.equal(row.status,'published');assert.equal(published,1);assert.equal(removed,1);
 const result=await call();assert.equal(result.job.status,'published');assert.equal(result.job.mediaRemoved,true);assert.ok(result.job.permalink);
 for(const k of ['owner_user_id','ig_user_id','account_generation','video_sha256','token_ciphertext','container_id'])assert.ok(!(k in result.job));
 await advance();assert.equal(published,1);
 // Changes in visibility, product type, token/account and file after intent.
 for(const mode of ['private','sale','account','hash']){reset();await call(intent());if(mode==='private')visibility='private';if(mode==='sale')sale=true;if(mode==='account')connection.generation=randomUUID();if(mode==='hash')bytes=Buffer.alloc(video.length);await advance();assert.equal(row.status,'failed');assert.equal(created,0);assert.equal(published,0);assert.equal(removed,1);}
 reset();await ready();visibility='private';await advance();assert.equal(published,0);assert.notEqual(row.status,'published');
 reset();await ready();providerFails=true;await advance();assert.equal(row.status,'uncertain');assert.equal(published,1);await advance();assert.equal(published,1);assert.equal((await call(intent())).code,'activeJob');
 reset();await ready();row.status='publishing';age(100000);await advance();assert.equal(row.status,'uncertain');assert.equal(published,0);
 reset();await call(intent());await call({action:'cancel',jobId:row.id});assert.equal(row.status,'cancelled');await advance();assert.equal(created,0);
 reset();await call(intent());row.expires_at=new Date(0).toISOString();await advance();assert.equal(row.status,'expired');assert.equal(created,0);
 console.log('PASS: actual Reel job routes — explicit production gates, owner/origin/confirmation, paid/private/expired/changed account, retry/upload/limit, CAS, one publication, ambiguous-result lock, cancel, expiry, cleanup and safe projection (mock DB/Meta).');
}
test().catch(e=>{console.error(e);process.exitCode=1;});
