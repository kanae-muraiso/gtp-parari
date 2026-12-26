// Integration test: synthetic works and real Auth, ONLY on the isolated dev branch.
// No email is sent; no production credentials, data, or routes are modified.
const {randomUUID, randomBytes} = require("node:crypto");
const {spawn} = require("node:child_process");
const net = require("node:net");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const {setTimeout:delay} = require("node:timers/promises");

const BRANCH="feat/work-subscriptions-step5-20261226";
if(process.env.VERCEL_GIT_COMMIT_REF!==BRANCH){
 console.log("STEP5 dev integration skipped (not the isolated test branch)");
 return;
}
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
if(process.env.VERCEL_ENV!=="preview"||url!=="https://nthvimbghnxiqrilwgkp.supabase.co"&&url!=="https://nthvimbghnxiqrilwgkp.supabase.co/"||!process.env.SUPABASE_SERVICE_ROLE_KEY||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY){
 console.error("STEP5 FAILED: isolated preview/dev credentials not configured");
 process.exitCode=1;
 return;
}
const {createClient}=require("@supabase/supabase-js");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,options);
const anon=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,options);
const run=randomUUID();
const prefix="parari-step5-"+run;
const ids={simple:randomUUID(),detail:randomUUID(),other:randomUUID()};
const created=[];
let author, server, base, stage="initialization", failed=false;
const assert=(condition,message)=>{if(!condition)throw Error(message)};
const db=(result,label)=>{if(result.error)throw Error(label+" ("+(result.error.code||result.error.status||"error")+")");return result.data};
function pass(message){console.log("STEP5 PASS: "+message)}
async function account(role){
 const email=prefix+"-"+role+"@example.com";
 const result=db(await admin.auth.admin.generateLink({type:"signup",email,password:randomBytes(32).toString("hex")+"Aa1!"}),"generate signup link");
 assert(result?.user?.id&&result?.properties?.hashed_token,"signup link missing");
 created.push(result.user.id);
 const client=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,options);
 const signed=db(await client.auth.verifyOtp({token_hash:result.properties.hashed_token,type:"email"}),"verify signup link");
 assert(signed?.session?.access_token&&signed.user?.id===result.user.id&&signed.user.email_confirmed_at,"verified session missing");
 return {id:signed.user.id,token:signed.session.access_token,client,email};
}
async function api(path,actor,body){
 const response=await fetch(base+path,{method:body===undefined?"GET":"POST",headers:{...(actor?{authorization:"Bearer "+actor.token}:{}),...(body===undefined?{}:{"content-type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000),redirect:"manual"});
 const bytes=Buffer.from(await response.arrayBuffer());
 const raw=bytes.toString("utf8").replace(/^\uFEFF/,"");let json=null;try{json=JSON.parse(raw)}catch{}
 return {status:response.status,json,raw,bytes,headers:response.headers};
}
function status(response,expected,label){assert(response.status===expected,label+": expected "+expected+", received "+response.status);return response.json}
const read=(id,actor)=>api("/api/works/share-read?id="+encodeURIComponent(id),actor);
const resolve=(id,actor)=>api("/api/works/book-resolve?workId="+id,actor);
const policy=(actor,body)=>api("/api/works/subscription-policy",actor,body);
const subs=(actor,body)=>api("/api/works/subscription",actor,body);
const list=(actor,csv=false)=>api("/api/works/subscribers?workId="+ids.detail+(csv?"&format=csv":""),actor);
const prefs=(actor,body)=>api("/api/works/subscription-preferences",actor,body);
const enable={workId:ids.detail,mode:"subscriber_only",enabled:true,expectedMode:null,expectedEnabled:false,confirmed:true};
const register=(marketing,share=true)=>({action:"register",workId:ids.detail,expectedAuthorId:author.id,noticeVersion:"work-subscription-v1",shareEmail:share,marketingOptIn:marketing});
const mark=(kind,i)=>"STEP5_"+kind.toUpperCase()+"_PAGE_"+String(i).padStart(2,"0")+"_"+run;
const pathFor=(action)=>action==="register"?"/join/parari-registration":"/join/work/"+ids.detail+"?action="+action;
const buttons=["register","subscribe","continue"].map((a,i)=>"[BUTTON:primary:w100:btarget-same:center]"+["PARARI登録","購読登録","登録して続きを読む"][i]+" | "+pathFor(a)).join("\n");
function book(kind,n){
 const pages=Array.from({length:n},(_,i)=>"[PAGE]\ntitle: Test "+kind+" "+(i+1)+"\nshowTitle: true\n\n[T]\n"+mark(kind,i+1)+(i===0?"\n\n[LIST]\n[ITEM]\nTest list entry\n\n[TABLE]\ncaption: Test table\nheader: true\n| A | B |\n| --- | --- |\n| 1 | 2 |\n[/TABLE]":"")+(kind==="simple"&&i===n-1?"\n\n"+buttons:""));
 return "[BOOK]\ntitle: STEP5 synthetic "+kind+"\ncover: true\ntoc: true\ndefaultReadingMode: scroll\nrenderMode: scroll\nphysicalPagination: false\n\n"+pages.join("\n\n");
}
const source={simple:book("simple",5),detail:book("detail",12),other:book("other",1)};
function checkBook(response,kind,n,label){
 const j=status(response,200,label);assert(j?.reader?.document?.format==="book",label+" reader format");
 assert(j.reader.document.book.pageSheets.length===n,label+" page count");
 assert(!j.book||j.book.content===null,label+" exposed raw SSOT");
 for(let i=1;i<=n;i++)assert(response.raw.includes(mark(kind,i)),label+" missing page "+i);
 return j;
}
// Persist the actual HTTP attachment bytes and independently verify the file.
// Only synthetic example.com fixture addresses are used; do not publish the file.
function checkCsvFile(response,expected,label){
 status(response,200,label);
 assert(/^text\/csv;\s*charset=utf-8$/i.test(response.headers.get("content-type")||""),label+" content type");
 const filename="parari-marketing-"+ids.detail+".csv";
 assert(response.headers.get("content-disposition")==='attachment; filename="'+filename+'"',label+" attachment name");
 assert(/private/i.test(response.headers.get("cache-control")||"")&&/no-store/i.test(response.headers.get("cache-control")||""),label+" private no-store");
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"parari-csv-"));
 try{
  const file=path.join(dir,filename);
  fs.writeFileSync(file,response.bytes,{flag:"wx",mode:0o600});
  const saved=fs.readFileSync(file);
  assert(saved.equals(response.bytes)&&saved.length===fs.statSync(file).size,label+" saved file bytes");
  assert(saved.subarray(0,3).equals(Buffer.from([0xef,0xbb,0xbf])),label+" UTF-8 BOM");
  const csv=new TextDecoder("utf-8",{fatal:true}).decode(saved);
  const records=csv.split("\r\n");
  assert(records.pop()===""&&records.length===expected.length+1,label+" CRLF and record count");
  assert(records[0]==='"email","registered_at","marketing_consented_at"',label+" column header");
  for(let i=0;i<expected.length;i++){
   const row=expected[i];
   const cells=/^"([^"]*)","([^"]*)","([^"]*)"$/.exec(records[i+1]);
   assert(cells&&cells[1]===row.email&&cells[2]===row.registeredAt&&cells[3]===row.marketingConsentedAt,label+" exact email and consent timestamps");
   assert(Number.isFinite(Date.parse(cells[2]))&&Number.isFinite(Date.parse(cells[3])),label+" timestamp format");
  }
  pass(label+" real CSV attachment saved and reread; "+expected.length+" data records, UTF-8 BOM, headers, exact dates");
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
}
function locked(response,label){
 const j=status(response,403,label);
 assert(j?.subscriptionRequired===true&&!response.raw.includes(mark("detail",1)),label+" protection");
}
async function rawHidden(client,label){
 const result=await client.from("parari_books").select("content").eq("id",ids.detail);
 assert(result.error||!result.data?.some(x=>String(x.content).includes(mark("detail",1))),label+" exposed protected raw SSOT");
}
async function start(){
 const sock=net.createServer();await new Promise((ok,fail)=>{sock.once("error",fail);sock.listen(0,"127.0.0.1",ok)});
 const port=sock.address().port;await new Promise(ok=>sock.close(ok));
 base="http://127.0.0.1:"+port;
 server=spawn(process.execPath,[require.resolve("next/dist/bin/next"),"start","-H","127.0.0.1","-p",String(port)],{stdio:"ignore",env:{...process.env,PORT:String(port)}});
 for(let i=0;i<90;i++){
  assert(server.exitCode===null,"built Next server exited");
  try{const r=await fetch(base+"/api/works/subscribers",{signal:AbortSignal.timeout(2000)});if(r.status===401)return}catch{}
  await delay(500);
 }
 throw Error("built Next server did not respond");
}
async function main(){
 try{
  stage="start isolated built application";await start();pass("built Next HTTP server");
  stage="author Auth and fixture";author=await account("author");
  db(await admin.from("profiles").upsert({user_id:author.id,display_name:"STEP5 synthetic author"},{onConflict:"user_id"}),"author profile");
  db(await admin.from("parari_books").insert(Object.keys(ids).map(kind=>({id:ids[kind],owner:author.id,title:"STEP5 synthetic "+kind,stable_slug:prefix+"-"+kind,content:source[kind],visibility:kind==="simple"?"unlisted":"private",is_public:false,show_in_profile_works:false}))),"insert books");
  pass("verified Auth author, 5/12/1-page embedded SSOT fixtures");
  stage="author-only settings";
  const setting=status(await api("/api/works/subscription-policy?workId="+ids.detail,author),200,"settings");
  assert(setting.settings.eligible&&setting.settings.enabled===false,"default policy");
  status(await policy(null,enable),401,"anonymous settings denied");
  status(await policy(author,enable),200,"enable detailed");
  pass("default off; author-only protected policy");
  stage="anonymous reading and three links";
  const simple=await read(ids.simple);
  checkBook(simple,"simple",5,"anonymous simplified");
  for(const action of ["register","subscribe","continue"])assert(simple.raw.includes(pathFor(action)),action+" URL missing");
  locked(await read(ids.detail),"anonymous detail");
  locked(await read(prefix+"-detail"),"anonymous slug");
  locked(await resolve(ids.detail),"anonymous book resolve");
  await rawHidden(anon,"anonymous raw");
  const offer=status(await api("/api/works/subscription?workId="+ids.detail),200,"anonymous offer");
  assert(offer.offer.authenticated===false&&offer.offer.email===null,"anonymous offer leaked identity");
  pass("5-page reader; three link destinations; direct, slug, resolve and raw access protected");
  stage="real readers and explicit registration";
  const r1=await account("reader1"),r2=await account("reader2");
  locked(await read(ids.detail,r1),"PARARI registration alone");
  status(await policy(r1,enable),404,"reader policy denied");
  const initial=status(await list(author),200,"initial owner list");assert(initial.total===0,"account created subscription");
  const ownOffer=status(await api("/api/works/subscription?workId="+ids.detail,r1),200,"reader offer");
  assert(ownOffer.offer.authenticated&&ownOffer.offer.email===r1.email,"verified reader email missing");
  status(await subs(r1,register(false,false)),400,"no email sharing confirmation");
  status(await subs(r1,register(false)),200,"subscribe without marketing");
  status(await subs(r1,register(false)),200,"repeat subscribe");
  status(await subs(r2,register(true)),200,"subscribe with marketing");
  pass("two real Auth readers; no auto subscription; explicit consent; idempotency");
  stage="authenticated reader access";
  checkBook(await read(ids.detail,r1),"detail",12,"reader1 detail");
  checkBook(await resolve(ids.detail,r2),"detail",12,"reader2 resolve");
  checkBook(await read(ids.detail,author),"detail",12,"author detail");
  status(await read(ids.other,r1),404,"unrelated private work");
  await rawHidden(r1.client,"subscribed raw");
  pass("authorized 12-page full reader; unrelated private work and raw SSOT protected");
  stage="owner list and marketing-only CSV";
  const rows=status(await list(author),200,"owner list");
  assert(rows.total===2&&rows.rows.length===2,"idempotent owner count");
  assert(rows.rows.some(r=>r.email===r1.email&&r.marketing==="not_allowed")&&rows.rows.some(r=>r.email===r2.email&&r.marketing==="allowed"),"consent projection");
  assert(!rows.rows.some(r=>"reader_id" in r||"email_fingerprint" in r),"internal metadata leaked");
  status(await list(r1),404,"reader cannot list");status(await list(null),401,"anon cannot list");
  status(await list(r1,true),404,"reader cannot export");status(await list(null,true),401,"anon cannot export");
  const csv=await list(author,true);checkCsvFile(csv,rows.rows.filter(r=>r.marketing==="allowed"),"marketing CSV");assert(csv.raw.includes(r2.email)&&!csv.raw.includes(r1.email),"CSV consent");
  pass("owner-only list, separate marketing permission, opt-in-only CSV");
  stage="withdrawal and cancellation";
  status(await prefs(r2,{action:"revoke_marketing",authorId:author.id,confirmed:true}),200,"withdraw marketing");
  const csvAfter=await list(author,true);checkCsvFile(csvAfter,[],"CSV after withdrawal");assert(!csvAfter.raw.includes(r2.email),"revoked email exported");
  checkBook(await read(ids.detail,r2),"detail",12,"withdrawal preserves reading");
  status(await prefs(r1,{action:"cancel_work",workId:ids.detail,confirmed:true}),200,"cancel work");
  locked(await read(ids.detail,r1),"cancelled reader");
  checkBook(await read(ids.detail,r2),"detail",12,"other reader unaffected");
  const after=status(await list(author),200,"after cancellation");assert(after.total===1,"cancellation list");
  pass("marketing withdrawal preserves reading; cancellation relocks only that reader");
  stage="disabled policy";
  status(await policy(author,{...enable,enabled:false,expectedMode:"subscriber_only",expectedEnabled:true}),200,"disable policy");
  const disabled=await read(ids.detail,r2);assert([403,404].includes(disabled.status)&&!disabled.raw.includes(mark("detail",1)),"disabled policy exposed body");
  checkBook(await read(ids.detail,author),"detail",12,"author after disable");
  pass("disabled policy fails closed; author retains access");
 }catch(err){
  failed=true;
  // Only our own assertions/labels may be logged: no API payload or secrets.
  console.error("STEP5 FAILED at "+stage+": "+(err instanceof Error&&/^[A-Za-z0-9 _;:()\-.,/]+$/.test(err.message)?err.message:"request failed"));
 }finally{
  stage="cleanup";
  try{
   let cleanupErrors=0;
   if(author){try{db(await admin.from("parari_books").delete().in("id",Object.values(ids)).eq("owner",author.id),"delete fixture books")}catch{cleanupErrors++}}
   for(const id of created.reverse()){try{db(await admin.auth.admin.deleteUser(id),"delete synthetic Auth user")}catch{cleanupErrors++}}
   assert(cleanupErrors===0,"cleanup requests failed");
   if(author){const left=db(await admin.from("parari_books").select("id").in("id",Object.values(ids)),"verify fixture cleanup");assert(left.length===0,"fixture cleanup incomplete")}
   for(const id of created){const check=await admin.auth.admin.getUserById(id);assert(!check.data?.user&&(check.error?.status===404||check.error?.code==="user_not_found"),"auth cleanup incomplete")}
   pass("synthetic books and "+created.length+" Auth accounts removed");
  }catch{failed=true;console.error("STEP5 FAILED cleanup; run="+run+"; inspect isolated dev only")}
  if(server){server.kill("SIGTERM");await delay(300);if(server.exitCode===null)server.kill("SIGKILL")}
 }
 if(failed)process.exitCode=1;
 else console.log("STEP5 REAL AUTH + HTTP + DEV DB E2E PASSED");
}
main();
