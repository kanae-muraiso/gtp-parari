// Real HTTP/Auth/DB integration, guarded by exact preview branch & dev project.
// No email is sent; only unique synthetic records are written and cleaned up.
const {randomUUID,randomBytes}=require("node:crypto");
const {spawn}=require("node:child_process");
const net=require("node:net");
const {setTimeout:delay}=require("node:timers/promises");
const branch="fix/library-subscription-covers-20270101";
if(process.env.VERCEL_GIT_COMMIT_REF!==branch){console.log("LIBRARY dev integration skipped (not isolated test branch)");return;}
const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
if(process.env.VERCEL_ENV!=="preview"||!/^https:\/\/nthvimbghnxiqrilwgkp\.supabase\.co\/?$/.test(url||"")||!process.env.SUPABASE_SERVICE_ROLE_KEY||!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY){
 console.error("LIBRARY dev integration: isolated preview credentials required");process.exitCode=1;return;
}
const {createClient}=require("@supabase/supabase-js");
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,options);
const run=randomUUID(),prefix="library-qa-"+run,ids=Object.fromEntries(["brief","full","subpage","public","private","other","deleted","expired"].map(k=>[k,randomUUID()]));
let server,base,author,stage="initialization",failed=false;
const users=[];
const assert=(x,label)=>{if(!x)throw Error(label)};
const db=(r,label)=>{if(r.error)throw Error(label+" ("+(r.error.code||r.error.status||"error")+")");return r.data};
async function account(role){
 const email=prefix+"-"+role+"@example.com",password=randomBytes(32).toString("hex")+"Aa1!";
 // Match the existing isolated STEP5 test: an administrator-generated
 // one-time signup token verifies the synthetic user without sending mail.
 const created=db(await admin.auth.admin.generateLink({type:"signup",email,password}),"generate synthetic signup link");
 assert(created?.user?.id&&created?.properties?.hashed_token,"signup link missing");
 users.push(created.user.id);
 const client=createClient(url,process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,options);
 const signed=db(await client.auth.verifyOtp({token_hash:created.properties.hashed_token,type:"email"}),"verify synthetic signup link");
 assert(signed.session?.access_token&&signed.user.id===created.user.id,"session");
 return {id:signed.user.id,token:signed.session.access_token,client};
}
async function request(path,actor,body,method=body===undefined?"GET":"POST"){
 const r=await fetch(base+path,{method,headers:{...(actor?{authorization:"Bearer "+actor.token}:{}),...(body===undefined?{}:{"content-type":"application/json"})},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(30000)});
 const raw=await r.text();let json=null;try{json=JSON.parse(raw)}catch{}
 return {status:r.status,json,raw,headers:r.headers};
}
function expect(r,status,label){assert(r.status===status,label+" expected "+status+" got "+r.status);return r.json}
const cards=(actor,workIds,scope)=>request("/api/library-v2/cards",actor,{workIds,...(scope?{scope}:{})});
const mutate=(actor,action,workId,extra={},method="POST")=>request("/api/library-v2",actor,{action,workId,...extra},method);
const read=(id,actor)=>request("/api/works/share-read?id="+id,actor);
function checkCards(r,wanted,label){
 const j=expect(r,200,label);assert(j.ok&&Array.isArray(j.cards),label+" shape");
 assert(j.cards.map(x=>x.id).sort().join()===wanted.map(k=>ids[k]).sort().join(),label+" exact authorization");
 for(const x of j.cards)assert(Object.keys(x).sort().join()==="cover_image,id,owner,title"&&x.title.startsWith(prefix),label+" metadata only");
 assert(!r.raw.includes("SECRET_BODY_"+run)&&!r.raw.includes("[BOOK]")&&!r.raw.includes("[PAGE]"),label+" no raw SSOT");
 assert(/private/.test(r.headers.get("cache-control")||"")&&/no-store/.test(r.headers.get("cache-control")||""),label+" private cache");
 return j.cards;
}
async function start(){
 const s=net.createServer();await new Promise((ok,fail)=>{s.once("error",fail);s.listen(0,"127.0.0.1",ok)});const port=s.address().port;await new Promise(ok=>s.close(ok));base="http://127.0.0.1:"+port;
 server=spawn(process.execPath,[require.resolve("next/dist/bin/next"),"start","-H","127.0.0.1","-p",String(port)],{stdio:"ignore",env:{...process.env,PORT:String(port)}});
 for(let i=0;i<100;i++){assert(server.exitCode===null,"built server exited");try{if((await request("/api/library-v2",null)).status===401)return;}catch{}await delay(400);}
 throw Error("built server not responding");
}
(async()=>{
 try{
  stage="start";await start();
  stage="fixture";author=await account("author");const reader=await account("reader"),outsider=await account("outsider");
  db(await admin.from("profiles").upsert({user_id:author.id,display_name:"LIBRARY synthetic author"},{onConflict:"user_id"}),"author profile");
  // Respect the existing free-plan BOOK quota: only the two whitepaper-like
  // fixtures are BOOKs. The rest are standalone PAGEs, as in normal use.
  const source=k=>k==="brief"||k==="full"?
    "[BOOK]\ntitle: "+prefix+" "+k+"\ncover: true\ncoverImage: https://example.com/"+k+".jpg\n\n[PAGE]\ntitle: "+k+"\n\n[T]\nSECRET_BODY_"+run:
    "[PAGE]\ntitle: "+prefix+" "+k+"\nmainImage: https://example.com/"+k+".jpg\n\n[T]\nSECRET_BODY_"+run;
  const fixture=Object.entries(ids).map(([k,id])=>({id,owner:author.id,title:prefix+" "+k,content:source(k),visibility:k==="brief"||k==="other"?"unlisted":k==="public"||k==="deleted"||k==="expired"?"public":"private",is_public:k==="public"||k==="deleted"||k==="expired",is_deleted:k==="deleted",expires_at:k==="expired"?"2020-01-01T00:00:00Z":null,stable_slug:prefix+"-"+k,show_in_profile_works:false}));
  db(await admin.from("parari_books").insert(fixture),"insert test works");
  stage="public and subscriber access";
  expect(await request("/api/works/subscription-policy",author,{workId:ids.full,mode:"subscriber_only",enabled:true,expectedMode:null,expectedEnabled:false,confirmed:true}),200,"enable subscriber-only");
  expect(await request("/api/works/subscription",reader,{action:"register",workId:ids.full,expectedAuthorId:author.id,noticeVersion:"work-subscription-v1",shareEmail:true,marketingOptIn:false}),200,"register");
  expect(await read(ids.brief,reader),200,"brief readable");expect(await read(ids.full,reader),200,"full readable");expect(await read(ids.full,outsider),403,"outsider locked");
  expect(await cards(null,[ids.brief]),401,"signed out denied");checkCards(await cards(reader,[ids.brief,ids.full]),[],"no activity no cards");
  stage="subscription-only cover before history";
  expect(await request("/api/works/subscription-policy",author,{workId:ids.subpage,mode:"subscriber_only",enabled:true,expectedMode:null,expectedEnabled:false,confirmed:true}),200,"enable PAGE subscription");
  expect(await request("/api/works/subscription",reader,{action:"register",workId:ids.subpage,expectedAuthorId:author.id,noticeVersion:"work-subscription-v1",shareEmail:true,marketingOptIn:false}),200,"register PAGE subscription");
  const sub=checkCards(await cards(reader,Object.values(ids),"subscriptions"),["full","subpage"],"active subscriptions before reading");
  assert(sub.find(x=>x.id===ids.full)?.cover_image==="https://example.com/full.jpg","subscribed BOOK cover");
  assert(sub.find(x=>x.id===ids.subpage)?.cover_image==="https://example.com/subpage.jpg","subscribed PAGE cover");
  checkCards(await cards(outsider,Object.values(ids),"subscriptions"),[],"no other account subscription cards");
  expect(await cards(null,[ids.full],"subscriptions"),401,"unauthenticated subscription cards denied");
  expect(await cards(reader,[ids.full],"invalid"),400,"invalid scope rejected");
  expect(await request("/api/works/subscription-preferences",reader,{action:"cancel_work",workId:ids.subpage,confirmed:true}),200,"cancel PAGE subscription");
  checkCards(await cards(reader,Object.values(ids),"subscriptions"),["full"],"cancelled PAGE cover hidden");
  console.log("LIBRARY PASS: subscriber PAGE and BOOK covers without history; unauthenticated/other account/cancelled denied");
  stage="history and read-later";
  const insert=async(actor,recs)=>db(await actor.client.from("user_bookshelf").upsert(recs.map(([k,type])=>({user_id:actor.id,book_id:ids[k],type})),{onConflict:"user_id,book_id,type"}),"shelf record");
  await insert(reader,[["brief","viewed"],["full","viewed"],["public","read_later"],["private","viewed"],["deleted","viewed"],["expired","viewed"]]);
  let result=checkCards(await cards(reader,Object.values(ids)),["brief","full","public"],"history and read-later");
  assert(result.find(x=>x.id===ids.brief).cover_image==="https://example.com/brief.jpg"&&result.find(x=>x.id===ids.full).cover_image==="https://example.com/full.jpg","cover image projection");
  console.log("LIBRARY PASS: real read history and read-later; unlisted/subscriber/public visible, unrelated private/deleted/expired denied");
  stage="favorite and reading state";
  expect(await mutate(reader,"star",ids.brief),200,"star unlisted");expect(await mutate(reader,"star",ids.full),200,"star subscriber");expect(await mutate(reader,"star",ids.public),200,"star public");
  expect(await mutate(reader,"reading",ids.full,{state:"read"}),200,"reading status");expect(await mutate(outsider,"star",ids.full),403,"unauthorized star");
  expect(await mutate(reader,"star",ids.private),403,"unrelated private star");
  const shelf=expect(await request("/api/library-v2",reader),200,"relationships");
  assert(shelf.stars.length===3&&shelf.reading.some(x=>x.work_id===ids.full&&x.state==="read"),"favorites and read state saved");
  // Remove viewed and read-later rows; stars/reading alone still resolve.
  db(await reader.client.from("user_bookshelf").delete().eq("user_id",reader.id).in("book_id",[ids.brief,ids.full,ids.public]),"remove own fixture activity");
  checkCards(await cards(reader,Object.values(ids)),["brief","full","public"],"stars and reading only");
  console.log("LIBRARY PASS: favorite and reading-state create/display; unauthorized mutation blocked");
  stage="personal shelf";
  const personal=db(await reader.client.from("user_shelves").insert({user_id:reader.id,name:prefix,sort_order:0}).select("id").single(),"new personal shelf");
  db(await reader.client.from("user_shelf_items").insert([{shelf_id:personal.id,book_id:ids.other,sort_order:0},{shelf_id:personal.id,book_id:ids.full,sort_order:1}]),"personal shelf items");
  expect(await mutate(reader,"star",ids.brief,{},"DELETE"),200,"unstar");expect(await mutate(reader,"star",ids.full,{},"DELETE"),200,"unstar subscription");expect(await mutate(reader,"star",ids.public,{},"DELETE"),200,"unstar public");expect(await mutate(reader,"reading",ids.full,{},"DELETE"),200,"delete reading state");
  checkCards(await cards(reader,Object.values(ids)),["full","other"],"personal-only records");
  checkCards(await cards(outsider,Object.values(ids)),[],"another account cannot see shelf records");
  await insert(outsider,[["full","viewed"],["private","read_later"]]);
  checkCards(await cards(outsider,Object.values(ids)),[],"self-inserted record is not private access");
  console.log("LIBRARY PASS: personal shelf-only cards, isolation, forged private history rejected");
  stage="cancellation";
  expect(await request("/api/works/subscription-preferences",reader,{action:"cancel_work",workId:ids.full,confirmed:true}),200,"cancel");
  checkCards(await cards(reader,Object.values(ids)),["other"],"cancelled grant hides metadata");
  checkCards(await cards(reader,Object.values(ids),"subscriptions"),[],"cancelled subscription cover hidden");
  expect(await read(ids.full,reader),403,"cancelled reader locked");
  expect(await mutate(reader,"star",ids.full),403,"cancelled star denied");
  const raw=db(await reader.client.from("parari_books").select("id").eq("id",ids.full),"raw source RLS");assert(raw.length===0,"raw source unavailable");
  console.log("LIBRARY PASS: cancellation re-locks reader, hides card, raw source RLS unchanged");
 }catch(e){failed=true;console.error("LIBRARY FAILED at "+stage+": "+(e instanceof Error&&/^[A-Za-z0-9 _;:()\-.,/]+$/.test(e.message)?e.message:"request failed"));}
 finally{
  try{
   if(author)db(await admin.from("parari_books").delete().eq("owner",author.id).in("id",Object.values(ids)),"remove fixture works");
   for(const id of users.reverse())db(await admin.auth.admin.deleteUser(id),"remove synthetic account");
   if(author)assert(db(await admin.from("parari_books").select("id").in("id",Object.values(ids)),"cleanup check").length===0,"works remain");
   for(const id of users){const r=await admin.auth.admin.getUserById(id);assert(!r.data?.user&&(r.error?.status===404||r.error?.code==="user_not_found"),"user remains");}
   console.log("LIBRARY PASS: synthetic works/accounts removed");
  }catch{failed=true;console.error("LIBRARY FAILED cleanup; run="+run);}
  if(server){server.kill("SIGTERM");await delay(300);if(server.exitCode===null)server.kill("SIGKILL");}
 }
 if(failed)process.exitCode=1;else console.log("LIBRARY REAL AUTH + HTTP + DEV DB E2E PASSED");
})();
