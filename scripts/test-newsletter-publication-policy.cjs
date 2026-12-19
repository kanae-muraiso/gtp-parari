// Exercise real SSOT helpers, API and scheduled execution, without any live DB,
// publication, or notification. Render the existing reservation panel as well.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const root=path.resolve(__dirname,"..");
const owner="11111111-1111-4111-8111-111111111111", bookId="22222222-2222-4222-8222-222222222222", issueId="33333333-3333-4333-8333-333333333333";
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
let rows=[],operation=null,rpcCalls=[],events=[];
const db={auth:{getUser:async token=>({data:{user:token==="owner"?{id:owner}:token==="other"?{id:"other"}:null},error:null})},
 from(table){
  let data=table==="parari_books"?rows:table==="profiles"?[{user_id:owner,is_monitor:true}]:operation?[operation]:[];
  let patch=null;
  const result=()=>{if(patch)for(const r of data)Object.assign(r,patch);return {data,error:null}};
  const q={select(){return q},eq(k,v){data=data.filter(r=>r[k]===v);return q},in(k,v){data=data.filter(r=>v.includes(r[k]));return q},update(p){patch=p;return q},maybeSingle:async()=>({data:data[0]??null,error:null}),then(a,b){return Promise.resolve(result()).then(a,b)}};
  return q;
 },
 async rpc(name,args){
  rpcCalls.push({name,args});events.push(name);
  if(name==="parari_set_newsletter_operation"){
   assert.equal(args.p_issue_revision,rows[1].revision);
   operation={book_id:bookId,issue_id:issueId,owner_id:owner,test_recipients:[],test_revision:null,test_sent_at:null,schedule_error:null,
    scheduled_at:args.p_due,scheduled_book_revision:args.p_due?args.p_book_revision:null,scheduled_issue_revision:args.p_due?args.p_issue_revision:null,schedule_token:args.p_due?"token":null};
  }
  return {data:true,error:null};
 }
};
const load=Module._load;
Module._load=function(name,...args){
 if(name==="server-only")return {};
 if(name==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:db};
 if(name==="@/lib/billing/supabaseBilling")return {getUserBillingByUserId:async()=>null};
 if(name==="@/lib/parari/sales/server")return {protectedSaleWorkIds:async()=>new Set()};
 if(name==="@/lib/supabaseClient")return {supabase:{auth:{getSession:async()=>({data:{session:{access_token:"owner"}}})}}};
 if(name==="next/server")return {NextResponse:{json:(data,{status=200,headers}={})=>new Response(JSON.stringify(data),{status,headers})}};
 return load.call(this,name,...args);
};
const policy=require("../src/lib/parari/newsletter/issues.ts");
const {makeNewsletterBookTemplate}=require("../src/lib/parari/templates/newsletterTemplate.ts");
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts"),{serializeBlocks}=require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const {runScheduled}=require("../src/lib/parari/newsletter/issueOperationsServer.ts");
const route=require("../src/app/api/newsletter/issues/route.ts");
const {readNewsletterBookSchedule:readBook,writeNewsletterBookSchedule:writeBook,nextNewsletterWeeklyDue:next,readNewsletterIssueSchedule:readPage,writeNewsletterIssueSchedule:writePage,parseNewsletterJstMinute:parseDate,newsletterJstMinute:jst,makeNewsletterDraft:makeDraft,stampNewsletterIssue:stamp}=policy;
const book=makeNewsletterBookTemplate("ja").ssot;
const ordinary="[BOOK]\ntitle: Ordinary\ncover: true\n\n[PAGE_REF id=some-page]";
const legacy="[PAGE]\ntitle: Original\n\n[T]\n本文";
const draft=makeDraft(legacy,bookId,1,undefined,book);
const future=jst(Date.now()+86400000),past=jst(Date.now()-86400000);
const scheduled=writePage(draft,"scheduled",future);
const work=(id,content,rev)=>({id,content,revision:rev,owner,title:"Test",visibility:"private",is_deleted:false,expires_at:null,created_at:"2026-12-01T00:00:00Z"});
const reset=source=>{rows=[work(bookId,book,5),work(issueId,source,7)];operation=null;rpcCalls=[];events=[]};
const req=(body,token="owner")=>({nextUrl:new URL("https://test.invalid/api/newsletter/issues?bookId="+bookId),headers:new Headers(token?{Authorization:"Bearer "+token}:{}),json:async()=>body});
const post=(body={},token)=>route.POST(req({bookId,issueId,bookRevision:5,issueRevision:rows[1].revision,action:"schedule",...body},token));
function pending(at){
 operation={book_id:bookId,issue_id:issueId,owner_id:owner,test_recipients:[],test_revision:null,test_sent_at:null,schedule_error:null,scheduled_at:new Date(parseDate(at)).toISOString(),scheduled_book_revision:5,scheduled_issue_revision:7,schedule_token:"token"};
 return {...operation};
}
(async()=>{
 assert.deepEqual(readBook(book),{frequency:"weekly",day:"sunday",time:"08:00",valid:true});
 assert.equal(next(book,Date.parse("2026-12-20T07:59:59+09:00")),"2026-12-20T08:00");
 assert.equal(next(book,Date.parse("2026-12-20T08:00:00+09:00")),"2026-12-27T08:00");
 assert.equal(next(writeBook(book,"weekly","friday","00:05"),Date.parse("2026-12-31T23:59:00+09:00")),"2027-01-01T00:05");
 assert.equal(next(writeBook(book,"manual","sunday","08:00")),"");
 assert.equal(next(book.replace("publishDay: sunday","publishDay: invalid")),"");
 assert.equal(next(ordinary),"");assert.throws(()=>writeBook(ordinary,"weekly","sunday","08:00"));
 assert.equal(readBook(book.replace(/^(frequency|publishDay|publishTime|timezone):.*\n/gm,"")).frequency,"manual");
 assert.equal(parseDate("2028-02-29T08:00"),Date.parse("2028-02-28T23:00:00Z"));
 for(const invalid of ["2026-02-29T08:00","2026-02-30T08:00","2026-12-01T24:00","2026-13-01T08:00","2026-12-01T08:00Z"])assert.equal(parseDate(invalid),null);
 assert.equal(readPage(draft).mode,"inherit");assert.equal(readPage(scheduled).dueJst,future);assert.match(scheduled,/publishAt: .*:00\+09:00/);
 assert.equal(readPage(serializeBlocks(parseBlocks(scheduled))).dueJst,future);
 assert.equal(readPage(writePage(scheduled,"manual")).due,null);
 const copy=makeDraft(scheduled.replaceAll("第1号","特集タイトル"),bookId,2,issueId,book);
 assert.match(copy,/^title: 特集タイトル$/m);assert.match(copy,/^issue: 第2号$/m);assert.equal(readPage(copy).mode,"inherit");assert.doesNotMatch(copy,/^publishAt:/m);
 assert.match(makeDraft(scheduled,bookId,2,issueId,book),/^title: 第2号$/m);
 assert.match(stamp(copy,3,"2026-12-17"),/^title: 特集タイトル$/m);
 reset(scheduled);
 assert.equal((await post({dueJst:future},"")).status,401);
 assert.equal((await post({dueJst:future},"other")).status,409);
 assert.equal((await post({issueRevision:6,dueJst:future})).status,409);
 assert.equal((await post({bookRevision:4,dueJst:future})).status,409);
 assert.equal((await post({dueJst:past})).status,409);
 assert.equal(rpcCalls.length,0);
 for(const bad of [draft,writePage(draft,"manual"),writePage(draft,"scheduled",past),scheduled.replace("Asia/Tokyo","UTC"),scheduled.replace("publishMode: scheduled","publishMode: scheduled\npublishMode: scheduled"),scheduled.replace("publishMode: scheduled\n",""),scheduled.replace(/publishAt: .*/, "publishAt: 2026-02-30T08:00:00+09:00")]){
  reset(bad);assert.equal((await post()).status,409);assert.equal(rpcCalls.length,0);
 }
 reset(scheduled);let res=await post({dueJst:future});assert.equal(res.status,200);
 assert.equal(rpcCalls[0].args.p_due,new Date(parseDate(future)).toISOString());
 assert.equal((await res.json()).scheduledIssueRevision,7);
 assert.equal((await post({action:"cancel"})).status,200);assert.equal(operation.scheduled_at,null);assert.equal(rows[1].content,scheduled);
 reset(writePage(draft,"scheduled",past));
 assert.equal(await runScheduled(pending(past)),true);
 assert.equal(rpcCalls[0].name,"parari_publish_scheduled_newsletter");
 assert.equal(readPage(rpcCalls[0].args.p_issue_ssot).dueJst,past);
 assert.match(rpcCalls[0].args.p_book_ssot,new RegExp("\\[PAGE_REF id="+issueId+"\\]"));
 assert.equal(readBook(rpcCalls[0].args.p_book_ssot).frequency,"weekly");
 reset(scheduled);assert.equal(await runScheduled(pending(past)),false);assert.equal(rpcCalls.length,0);assert.match(operation.schedule_error,/SSOT/);
 reset(writePage(draft,"scheduled",past));const stale=pending(past);rows[1].revision++;
 assert.equal(await runScheduled(stale),false);assert.equal(rpcCalls.length,0);
 reset(scheduled);assert.equal(await runScheduled(pending(future)),false);assert.equal(rpcCalls.length,0);
 reset(draft.replace(/^publishMode:.*\n|^timezone:.*\n/gm,""));assert.equal(readPage(rows[1].content).legacy,true);assert.equal(await runScheduled(pending(past)),true);
 console.log("PASS: SSOT policy, JST boundaries, draft copy, API authorization/revisions, saved date, cancellation, scheduled execution guard.");
 // Actual reservation component: simulated normal save callback and real route
 // with isolated DB/RPC. No live test messages or publication.
 reset(draft);
 const React=require("react"),{createRoot}=require("react-dom/client"),{JSDOM}=require("jsdom");
 const dom=new JSDOM('<div id="root"></div>',{url:"https://preview.parari.app/editor/book/"+bookId});
 for(const key of ["window","document","HTMLElement","localStorage"])global[key]=dom.window[key];
 global.IS_REACT_ACT_ENVIRONMENT=true;window.confirm=()=>true;
 const originalFetch=global.fetch;
 global.fetch=async(_url,init)=>init?.method==="POST"?route.POST(req(JSON.parse(init.body))):route.GET(req({}));
 const {NewsletterIssueOperations}=require("../src/components/parari/newsletter/NewsletterIssueOperations.tsx");
 function Fixture(){
  const [page,setPage]=React.useState({...rows[1]});
  return React.createElement(NewsletterIssueOperations,{bookId,bookRevision:5,issueId,issueRevision:page.revision,bookSource:book,issueSource:page.content,disabled:false,compact:true,
    onSavePolicy:async(mode,date)=>{events.push("normal PAGE save");rows[1].content=writePage(rows[1].content,mode,date);rows[1].revision++;setPage({...rows[1]});return rows[1].revision;}});
 }
 const app=createRoot(document.getElementById("root"));
 const button=label=>[...document.querySelectorAll("button")].find(b=>b.textContent.trim()===label);
 try{
  await React.act(async()=>app.render(React.createElement(Fixture)));
  assert.equal(document.querySelector("[data-issue-operations-popover]"),null);
  await React.act(async()=>document.querySelector('button[aria-label="テスト発行・予約発行"]').click());
  assert.match(document.querySelector("[data-issue-operations-popover]").className,/fixed/);
  assert.equal(document.querySelector("[data-issue-operations-popover]").parentElement,document.body);
  assert.equal(document.querySelector("select").value,"inherit");assert.match(document.body.textContent,/次の候補日時/);
  assert.equal(button("予約する").disabled,false);
  await React.act(async()=>button("予約する").click());
  assert.deepEqual(events,["normal PAGE save","parari_set_newsletter_operation"]);
  assert.equal(readPage(rows[1].content).mode,"scheduled");assert.equal(operation.scheduled_issue_revision,8);
  assert.match(document.body.textContent,/予約中/);assert.ok(button("予約を解除"));
  const saved=rows[1].content;
  await React.act(async()=>button("予約を解除").click());
  assert.equal(operation.scheduled_at,null);assert.equal(rows[1].content,saved);assert.match(document.body.textContent,/希望日時は保持/);
  await React.act(async()=>document.body.click());
  assert.equal(document.querySelector("[data-issue-operations-popover]"),null,"outside click closes popup without altering schedule");
 }finally{await React.act(async()=>app.unmount());global.fetch=originalFetch;dom.window.close();}
 console.log("PASS: real issue controls, normal save before reservation, updated revision, cancellation keeps saved date.");
})().catch(e=>{console.error(e);process.exitCode=1});
