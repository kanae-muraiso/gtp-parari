// Regression test for BOOK reference resolution with an isolated fake database.
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Module=require("node:module");
const ts=require("typescript");
const root=path.resolve(__dirname,"..");
const bookId="11111111-1111-4111-8111-111111111111";
const firstId="22222222-2222-4222-8222-222222222222";
const paidPageId="33333333-3333-4333-8333-333333333333";
const owner="author";
let rows,activeIds,tokenUser,grant,brokenSale,contributionSnapshot,contributionActors,subscriptionPolicies,subscriptionGrants;
const bookSource="[BOOK]\ntitle: Example\n[PAGE_REF id="+firstId+"]\n[PAGE_REF id="+paidPageId+"]";
function reset(){
 rows=[
  {id:bookId,owner,content:bookSource,visibility:"unlisted",is_public:false,is_deleted:false},
  {id:firstId,owner,title:"Public page",content:"[PAGE pstyle.width=75]\ntitle: Public\n\n[T]\nPUBLIC TEXT",visibility:"private",is_public:false,is_deleted:false},
  {id:paidPageId,owner,title:"Sold page",content:"[PAGE]\ntitle: Paid\n\nPAID SECRET",visibility:"private",is_public:false,is_deleted:false}
 ];
 activeIds=new Set([paidPageId]);tokenUser=null;grant=false;brokenSale=false;contributionSnapshot=null;contributionActors=new Set();subscriptionPolicies=[];subscriptionGrants=new Set();
}
const admin={
 rpc:async(name,args)=>{
  if(name==="parari_work_subscription_reader_grant")return {data:subscriptionGrants.has(args.p_work_id+":"+args.p_reader_id),error:null};
  const {p_book,p_actor}=args;
  assert.equal(name,"parari_contribution_snapshot");
  return contributionSnapshot&&p_book===bookId&&contributionActors.has(p_actor)?{data:contributionSnapshot,error:null}:{data:null,error:{message:"denied"}};
 },
 auth:{getUser:async t=>({data:{user:t?{id:tokenUser}:null}})},
 from(table){
  let data=table==="parari_work_subscription_policies"?subscriptionPolicies:table==="parari_books"?rows:
    table==="commerce_products"?[...activeIds].map(id=>({id:"sale-"+id,work_id:id,product_type:"work",active:true,listing_visibility:"unlisted"})):
    table==="commerce_entitlements"?(grant?[{id:"entitlement",user_id:tokenUser,work_id:bookId,status:"active",remaining_uses:null,starts_at:"2020-01-01"}]:[]):
    table==="parari_work_collaborators"?(contributionActors.has(tokenUser)?[{work_id:bookId,user_id:tokenUser,role:"editor"}]:[]):
    table==="profiles"?[{user_id:"aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",display_name:"Writer A"},{user_id:"bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",display_name:"Writer B"}]:[];
  const q={
   select(){return q},
   eq(k,v){data=data.filter(x=>x[k]===v);return q},
   in(k,values){data=data.filter(x=>values.includes(x[k]));return q},
   lte(){return q},
   or(f){
    if(table==="commerce_products"&&f==="active.eq.true,listing_visibility.not.is.null")data=data.filter(x=>x.active===true||x.listing_visibility!=null);
    return q;
   },
   limit(n){data=data.slice(0,n);return q},
   maybeSingle:async()=>({data:data[0]??null,error:brokenSale&&table==="commerce_products"?{message:"failed"}:null}),
   then(resolve,reject){return Promise.resolve({data,error:brokenSale&&table==="commerce_products"?{message:"failed"}:null}).then(resolve,reject)}
  };return q;
 }
};
const cache=new Map();
function load(relative){
 const filename=path.resolve(root,relative);if(cache.has(filename))return cache.get(filename).exports;
 const mod=new Module(filename,module);cache.set(filename,mod);mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
 const old=mod.require.bind(mod);mod.require=name=>{
  if(name==="server-only")return {};
  if(name==="next/server")return {NextResponse:{json:(body,{status=200}={})=>new Response(JSON.stringify(body),{status})}};
  if(name==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:admin};
  if(name==="@/lib/parari/sales/server")return {protectedSaleWorkIds:async ids=>new Set(ids.filter(id=>activeIds.has(id)))};
  if(name==="@/lib/parari/reader/compileAuthorizedWork")return load("src/lib/parari/reader/compileAuthorizedWork.ts");
  // Real PAGE_REF resolver and compiler; only external DB/auth/sales are mocked.
  if(name.startsWith("@/")||name.startsWith(".")){
   const base=name.startsWith("@/")?path.join(root,"src",name.slice(2)):path.resolve(path.dirname(filename),name);
   for(const p of [base,base+".ts",base+".tsx",path.join(base,"index.ts"),path.join(base,"index.tsx")]){
    if(fs.existsSync(p)&&fs.statSync(p).isFile()&&/\.tsx?$/.test(p))return load(path.relative(root,p));
   }
  }
  return old(name);
 };
 mod._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
 return mod.exports;
}
const route=load("src/app/api/works/book-resolve/route.ts");
const req=(token=null)=>route.GET({nextUrl:new URL("https://test.invalid/api/works/book-resolve?workId="+bookId),headers:new Headers(token?{authorization:"Bearer token"}:{})});
(async()=>{
 reset();
 let r=await req(),j=await r.json();
 assert.equal(r.status,200);
 assert.equal(j.resolvedContent,undefined,"Book resolve must not send SSOT");
 assert.equal(j.reader.document.book.pageSheets.length,1,"attribute-bearing PAGE_REF must not produce duplicate sheets");
 assert.equal(j.reader.document.book.pageSheets[0].title,"Public");
 assert.ok(j.reader.document.book.sheets.every(sheet=>sheet.bodySsot===""));
 assert.doesNotMatch(JSON.stringify(j.reader),/\[PAGE_REF|\[PAGE |pstyle\./);
 assert.match(JSON.stringify(j.reader),/PUBLIC TEXT/);
 assert.doesNotMatch(JSON.stringify(j.reader),/PAID SECRET/);
 reset();rows[1].owner="different-author";
 r=await req();j=await r.json();assert.equal(r.status,200);
 assert.doesNotMatch(JSON.stringify(j.reader),/PUBLIC TEXT/,"foreign-owner PAGE cannot be resolved");
 reset();rows[1].is_deleted=true;
 r=await req();j=await r.json();assert.equal(r.status,200);
 assert.doesNotMatch(JSON.stringify(j.reader),/PUBLIC TEXT/,"deleted PAGE cannot be resolved");
 reset();activeIds.add(bookId);
 r=await req();assert.equal(r.status,403,"sold BOOK cannot be resolved by anonymous reader");
 reset();activeIds.add(bookId);tokenUser="buyer";grant=true;
 r=await req("buyer");j=await r.json();assert.equal(r.status,200);
 assert.match(JSON.stringify(j.reader),/PUBLIC TEXT/);
 assert.doesNotMatch(JSON.stringify(j.reader),/PAID SECRET/,"buying a BOOK does not automatically grant a separately sold PAGE");
 reset();activeIds.add(bookId);tokenUser=owner;
 r=await req("owner");j=await r.json();assert.equal(r.status,200);
 assert.match(JSON.stringify(j.reader),/PAID SECRET/);
 reset();rows[0].visibility="private";rows[0].is_public=true;
 r=await req();assert.equal(r.status,403,"private must override stale is_public=true");
 reset();rows[0].expires_at="2020-01-01T00:00:00.000Z";
 r=await req();assert.equal(r.status,404,"expired BOOK cannot be resolved");
 reset();brokenSale=true;
 r=await req();assert.notEqual(r.status,200,"sales validation failure must deny body");
 // Explicit contributions extend only the private membership path.
 reset();
 const hostId="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",writerId="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",strangerId="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
 const dated=(body)=>"[PAGE] 2026-12-08\ncalendarDate: 2026-12-08\ncalendarTime: 11:00\n\n[T]\n"+body;
 rows[0].owner=hostId; rows[0].visibility="private";rows[0].content="[BOOK]\ntitle: Private diary\ncollaborationMode: contributions\n[PAGE_REF id="+firstId+"]\n[PAGE_REF id="+paidPageId+"]";
 contributionSnapshot={bookId,owner:hostId,title:"Private diary",source:rows[0].content,entries:[{id:firstId,authorId:writerId,title:"Date",content:dated("WRITER TEXT"),createdAt:"2026-12-08"},{id:"44444444-4444-4444-8444-444444444444",authorId:hostId,title:"Not referenced",content:dated("UNREGISTERED TEXT")}]};
 contributionActors=new Set([hostId,writerId]);
 tokenUser=writerId;r=await req("writer");j=await r.json();assert.equal(r.status,200);assert.match(JSON.stringify(j.reader),/WRITER TEXT/);assert.match(JSON.stringify(j.reader),/Writer B/);assert.doesNotMatch(JSON.stringify(j.reader),/UNREGISTERED TEXT|PAID SECRET|\[PAGE_REF/);
 tokenUser=hostId;r=await req("owner");assert.equal(r.status,200);
 tokenUser=strangerId;r=await req("stranger");assert.equal(r.status,403);
 // A paid entitlement is not a contribution membership.
 grant=true;r=await req("stranger");assert.notEqual(r.status,200);
 contributionActors.delete(writerId);grant=false;tokenUser=writerId;r=await req("writer");assert.equal(r.status,403);
 // Ordinary PAGE and reference BOOK use the same server-side audience checks.
 reset();
 rows[1].content+="\n\n[T audience=subscriber]\nSUBSCRIBER_MARKER\n\n[ARTICLE audience=paid] PAID_MARKER\n[T]\nSECRET_CHILD\n[/ARTICLE]";
 rows[1].visibility="public";
 const share=load("src/app/api/works/share-read/route.ts");
 const read=async(id,token,level)=>share.GET({nextUrl:new URL("https://test.invalid/api/works/share-read?id="+id+(level?"&audiencePreview="+level:"")),headers:new Headers(token?{authorization:"Bearer token"}:{})});
 for(const id of [firstId,bookId]){
  tokenUser="reader";
  let r=await read(id,true,"paid"),j=await r.json();assert.equal(r.status,200);
  assert.match(JSON.stringify(j.reader),/PUBLIC TEXT/);
  assert.doesNotMatch(JSON.stringify(j),/SUBSCRIBER_MARKER|PAID_MARKER|SECRET_CHILD|audiencePreviewAvailable/,"reader cannot self-assign a level");
  tokenUser=owner;
  r=await read(id,true,"subscriber");j=await r.json();assert.equal(r.status,200);
  assert.equal(j.audiencePreviewAvailable,true);assert.match(JSON.stringify(j.reader),/SUBSCRIBER_MARKER/);
  assert.doesNotMatch(JSON.stringify(j.reader),/PAID_MARKER|SECRET_CHILD/);
  r=await read(id,true,"paid");j=await r.json();assert.equal(r.status,200);
  assert.match(JSON.stringify(j.reader),/PAID_MARKER/);assert.match(JSON.stringify(j.reader),/SECRET_CHILD/);
  r=await read(id,true,"public");j=await r.json();assert.equal(r.status,200);
  assert.doesNotMatch(JSON.stringify(j.reader),/SUBSCRIBER_MARKER|PAID_MARKER|SECRET_CHILD/);
  assert.equal(j.book.content,null);
 }
 // Defense in depth: a protected PAGE cannot travel through a reference
 // BOOK, and the canonical share endpoint only releases the compiled view.
 reset();
 subscriptionPolicies=[{work_id:firstId,author_id:owner,mode:"subscriber_only",enabled:true}];
 tokenUser="reader";
 r=await req("reader");j=await r.json();assert.equal(r.status,200);
 assert.doesNotMatch(JSON.stringify(j),/PUBLIC TEXT|PAID SECRET/);
 r=await read(firstId,true);j=await r.json();assert.equal(r.status,403);assert.equal(j.subscriptionRequired,true);
 assert.doesNotMatch(JSON.stringify(j),/PUBLIC TEXT/);
 subscriptionGrants.add(firstId+":reader");
 r=await read(firstId,true);j=await r.json();assert.equal(r.status,200);
 assert.match(JSON.stringify(j.reader),/PUBLIC TEXT/);assert.equal(j.book.content,null);
 r=await req("reader");j=await r.json();assert.equal(r.status,200);
 assert.doesNotMatch(JSON.stringify(j),/PUBLIC TEXT/,"protected PAGE remains excluded from parent BOOK");
 subscriptionGrants.clear();
 r=await read(firstId,true);assert.equal(r.status,403);
 console.log("PASS: subscription-protected PAGE, direct reader grant and reference defense require actual authorization.");
 console.log("PASS: real share-read route: owner-only audience preview, direct PAGE and BOOK reference, reader query tampering denied.");
 console.log("PASS: authorized private contribution reader, verified author label, no unregistered PAGEs, revocation and source isolation.");
 console.log("PASS: BOOK/PAGE permissions, stale visibility, expiry, independent PAGE sale");
})().catch(e=>{console.error(e);process.exitCode=1});
