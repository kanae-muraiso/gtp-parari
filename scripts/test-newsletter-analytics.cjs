// Actual author route and aggregation; synthetic accounts and PostgREST adapter only.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const root=process.cwd(),bookId="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",owner="owner",other="other";
const ids=Array.from({length:15},(_,i)=>"bbbbbbbb-bbbb-4bbb-bbbb-"+String(i+1).padStart(12,"0"));
const draft="cccccccc-cccc-4ccc-cccc-cccccccccccc",foreign="ffffffff-ffff-4fff-ffff-ffffffffffff";
const book={id:bookId,owner,revision:3,content:"[BOOK] test\nauthoringSet: newsletter\n\n"+ids.map(id=>"[PAGE_REF id="+id+"]").join("\n"),is_deleted:false};
const tables={
 parari_books:[book,...ids.map((id,i)=>({id,owner,title:"第"+(i+1)+"号",is_deleted:false})),{id:draft,owner,title:"TEST draft"},{id:foreign,owner:other,title:"Another author's title"}],
 parari_newsletter_subscriptions:[{book_id:bookId,user_id:"current-reader"},{book_id:"foreign",user_id:"anonymous"}],
 parari_newsletter_issue_publications:[{book_id:bookId,issue_id:ids[0],published_at:"2026-12-16T00:00:00Z",recipient_count:3},{book_id:bookId,issue_id:ids[1],published_at:"2026-12-16T01:00:00Z",recipient_count:0},{book_id:bookId,issue_id:draft,published_at:"2026-12-16T01:00:00Z",recipient_count:20}],
 parari_newsletter_issue_receipts:[
   {book_id:bookId,issue_id:ids[0],user_id:"historical-unsubscribed",counted_at_publication:true,opened_at:"2026-12-16",confirmed_at:"2026-12-16"},
   {book_id:bookId,issue_id:ids[0],user_id:"current-reader",counted_at_publication:true,opened_at:"2026-12-16",confirmed_at:null},
   {book_id:bookId,issue_id:ids[0],user_id:"unopened",counted_at_publication:true,opened_at:null,confirmed_at:null},
   {book_id:bookId,issue_id:ids[0],user_id:"later-reader",counted_at_publication:false,opened_at:"2026-12-16",confirmed_at:"2026-12-16"},
   {book_id:"foreign",issue_id:ids[0],user_id:"some-reader",counted_at_publication:true,opened_at:"2026-12-16",confirmed_at:"2026-12-16"},
 ],
};
let accesses=[],down=false;
class Query{
 constructor(name){this.name=name;this.filters=[];this.orders=[];this.lo=0;this.hi=Infinity;}
 select(fields,opts){this.fields=fields;this.opts=opts;return this;}
 eq(k,v){this.filters.push(r=>r[k]===v);return this;}
 in(k,v){this.filters.push(r=>v.includes(r[k]));return this;}
 order(k){this.orders.push(k);return this;}
 range(lo,hi){this.lo=lo;this.hi=hi;return this;}
 run(single=false){
  if(down&&this.name==="parari_newsletter_issue_receipts")return {data:null,error:new Error("db unavailable")};
  const rows=(tables[this.name]??[]).filter(r=>this.filters.every(f=>f(r))).sort((a,b)=>{for(const k of this.orders){const n=String(a[k]).localeCompare(String(b[k]));if(n)return n;}return 0;});
  const data=rows.slice(this.lo,this.hi+1).map(r=>Object.fromEntries(this.fields.split(",").map(k=>[k,r[k]])));
  return {data:this.opts?.head?null:single?data[0]??null:data,count:this.opts?.count?rows.length:null,error:null};
 }
 maybeSingle(){return Promise.resolve(this.run(true));}
 then(resolve,reject){return Promise.resolve(this.run()).then(resolve,reject);}
}
const db={from(name){accesses.push(name);return new Query(name)},auth:{getUser:async token=>({data:{user:[owner,other].includes(token)?{id:token}:null},error:null})}};
const originalResolve=Module._resolveFilename;Module._resolveFilename=function(name,...args){return originalResolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
const originalLoad=Module._load;Module._load=function(name,...args){
 if(name==="server-only")return {};
 if(name==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:db};
 if(name==="@/lib/billing/supabaseBilling")return {};
 if(name==="@/lib/parari/sales/server")return {protectedSaleWorkIds:async()=>new Set()};
 if(name==="next/server")return {NextResponse:{json:(data,{status=200,headers}={})=>new Response(JSON.stringify(data),{status,headers})}};
 return originalLoad.call(this,name,...args);
};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {GET}=require("../src/app/api/newsletter/analytics/route.ts");
const {percent}=require("../src/lib/parari/newsletter/analytics.ts");
const request=(token,params="bookId="+bookId)=>({nextUrl:new URL("https://test.invalid/api/newsletter/analytics?"+params),headers:new Headers(token?{Authorization:"Bearer "+token}:{})});
(async()=>{
  assert.equal((await GET(request())).status,401);assert.equal(accesses.length,0);
  assert.equal((await GET(request(other))).status,404);assert.deepEqual(accesses,["parari_books"]);accesses=[];
  assert.equal((await GET(request(owner,"bookId=invalid"))).status,400);assert.equal(accesses.length,0);
  const original=book.content;
  const response=await GET(request(owner));assert.equal(response.status,200);assert.match(response.headers.get("cache-control"),/no-store/);
  const result=await response.json();
  assert.equal(result.subscribers,1);assert.equal(result.totalIssues,15);assert.equal(result.rows.length,12);
  assert.deepEqual(result.rows[0].metrics,{publishedAt:"2026-12-16T00:00:00Z",recipients:3,opened:2,confirmed:1});
  assert.equal(percent(2,3),66.7);assert.equal(percent(1,3),33.3);assert.equal(percent(0,0),null);
  assert.deepEqual(result.rows[1].metrics,{publishedAt:"2026-12-16T01:00:00Z",recipients:0,opened:0,confirmed:0});
  assert.equal(result.rows[2].metrics,null); // historical unknown, not zero
  assert.doesNotMatch(JSON.stringify(result),/current-reader|later-reader|historical-unsubscribed|TEST draft|PAGE_REF|authoringSet/);
  assert.equal(book.content,original);
  const page=await (await GET(request(owner,"bookId="+bookId+"&page=1"))).json();assert.equal(page.rows.length,3);assert.equal(page.rows[0].issueId,ids[12]);
  const clamped=await(await GET(request(owner,"bookId="+bookId+"&page=999"))).json();assert.equal(clamped.page,1);
  down=true;assert.equal((await GET(request(owner))).status,503);down=false;
  book.content=original.replace("authoringSet: newsletter","authoringSet: standard");
  accesses=[];assert.equal((await GET(request(owner))).status,404);assert.deepEqual(accesses,["parari_books"]);
  console.log("PASS: owner-only analytics, current subscribers, fixed historical cohort, no draft/late readers, known zero vs unknown, pagination, private response, normal BOOK denied and database failure.");
})().catch(e=>{console.error(e);process.exitCode=1});
