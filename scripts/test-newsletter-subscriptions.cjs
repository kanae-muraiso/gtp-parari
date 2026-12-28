// Actual SUBSCRIBE SSOT, server routes, and unified authorized reader. DB/auth mocked.
const assert=require("node:assert/strict"),ts=require("typescript"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module");
const root=process.cwd(),bookA="11111111-1111-4111-8111-111111111111",bookB="22222222-2222-4222-8222-222222222222",bookPrivate="33333333-3333-4333-8333-333333333333",issueA="44444444-4444-4444-8444-444444444444",issueB="55555555-5555-4555-8555-555555555555",owner="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",reader="bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",other="cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const panel=id=>"[SUBSCRIBE]\nbookId: "+id+"\ndescription: Join here";
const issue=(id,label)=>"[PAGE]\ntitle: "+label+"\n\n[T]\nPUBLIC_"+label+"\n\n[T audience=subscriber]\nSUB_"+label+"\n\n[T audience=paid]\nPAID_"+label+"\n\n"+panel(id)+"\n\n[T]\nEND_"+label;
const book=(id,title,refs,visibility="public")=>({id,owner,title,visibility,is_deleted:false,expires_at:null,content:"[BOOK]\ntitle: "+title+"\n"+refs.map(x=>"[PAGE_REF id="+x+"]").join("\n")});
const rows=[book(bookA,"Newsletter A",[issueA,issueB]),book(bookB,"Newsletter B",[issueB,issueA]),book(bookPrivate,"SECRET BOOK",[issueA],"private"),{id:issueA,owner,title:"Issue A",visibility:"public",is_deleted:false,content:issue(bookA,"A")},{id:issueB,owner,title:"Issue B",visibility:"public",is_deleted:false,content:issue(bookB,"B")}];
// 2026-12-17 JST — isolated mock for checkout gate ON/OFF, independent of Vercel build env.
let subscriptions=[],receipts=[],products=[],entitlements=[],contracts=[],saleIds=new Set(),dbDown=false,paidReaders=new Set();
Object.assign(process.env,{PARARI_NEWSLETTER_PAID_CHECKOUT_ENABLED:"false",SQUARE_APPLICATION_ID:"fixture",SQUARE_APPLICATION_SECRET:"fixture",SQUARE_TOKEN_ENCRYPTION_KEY:"fixture",SQUARE_WEBHOOK_SIGNATURE_KEY:"fixture",SQUARE_ENVIRONMENT:"sandbox",VERCEL_ENV:"preview"});
const db={
 auth:{getUser:async token=>({data:{user:[reader,other,owner].includes(token)?{id:token,email:token+"@example.invalid",email_confirmed_at:"2026-12-16T00:00:00Z"}:null},error:null})},
 rpc:async(name,args)=>{if(name==="parari_newsletter_paid_grant")return {data:paidReaders.has(args.p_book+":"+args.p_user),error:null};if(name==="parari_newsletter_contact_consent"){
  assert.equal(args.p_action,"join");assert.equal(args.p_expected_author_id,owner);
  assert.equal(args.p_share_notice_version,"newsletter-email-share-v1");assert.equal(args.p_marketing_opt_in,false);
  const row={book_id:args.p_book_id,user_id:args.p_reader_id,created_at:"2026-12-16",share_author_id:owner,share_notice_version:args.p_share_notice_version,share_email_fingerprint:args.p_email_fingerprint,share_consented_at:"2026-12-16",share_revoked_at:null};
  if(!subscriptions.some(r=>r.book_id===row.book_id&&r.user_id===row.user_id))subscriptions.push(row);
  return {data:"saved",error:null};
 }assert.equal(name,"parari_join_newsletter");if(!subscriptions.some(r=>r.book_id===args.p_book_id&&r.user_id===args.p_user_id))subscriptions.push({book_id:args.p_book_id,user_id:args.p_user_id,created_at:"2026-12-16"});return{data:true,error:null};},
 from(table){
   let data=table==="parari_books"?rows:table==="parari_newsletter_subscriptions"?subscriptions:table==="parari_newsletter_issue_receipts"?receipts:table==="commerce_products"?products:table==="commerce_entitlements"?entitlements:table==="commerce_subscriptions"?contracts:table==="profiles"?[{user_id:owner,display_name:"Newsletter author"}]:table==="parari_public_work_cards"?rows.filter(r=>r.visibility==="public").map(r=>({id:r.id,owner:r.owner,title:r.title,cover_image:null})):[];
   let remove=false;
   const q={select(){return q},eq(k,v){data=data.filter(r=>r[k]===v);return q},in(k,v){data=data.filter(r=>v.includes(r[k]));return q},not(k,op,v){assert.equal(op,"is");data=data.filter(r=>r[k]!==v);return q},is(k,v){data=data.filter(r=>r[k]===v);return q},lte(k,v){data=data.filter(r=>r[k]<=v);return q},gt(k,v){data=data.filter(r=>r[k]>v);return q},limit(n){data=data.slice(0,n);return q},or(){return q},order(){return q},range(a,b){data=data.slice(a,b+1);return q},delete(){remove=true;return q},maybeSingle:async()=>({data:data[0]??null,error:dbDown&&table==="parari_newsletter_subscriptions"?{message:"fail"}:null}),then(resolve,reject){if(remove)subscriptions=subscriptions.filter(r=>!data.includes(r));return Promise.resolve({data,error:null}).then(resolve,reject);}};return q;
 }
};
const resolve=Module._resolveFilename;Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
const load=Module._load;Module._load=function(name,...args){if(name==="server-only")return{};if(name==="@/lib/billing/supabaseAdmin")return{supabaseAdmin:db};if(name==="@/lib/parari/sales/server")return{protectedSaleWorkIds:async ids=>new Set(ids.filter(id=>saleIds.has(id)))};if(name==="next/server")return{NextResponse:{json:(data,{status=200,headers}={})=>new Response(JSON.stringify(data),{status,headers})}};return load.call(this,name,...args)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {parseSubscribePanel,serializeSubscribePanel,issueNewsletterBook,issueEnablesBook,resolveSubscribeBook,createSubscribePanel}=require("../src/lib/parari/newsletter/subscribeSsot.ts");
const {parseBlocks}=require("../src/lib/parari/ssot-v2/parseBlocks.ts"),{serializeBlocks}=require("../src/lib/parari/ssot-v2/serializeBlocks.ts");
const {compileAuthorizedWork}=require("../src/lib/parari/reader/compileAuthorizedWork.ts");
const {filterPanelAudience}=require("../src/lib/parari/reader/filterPanelAudience.ts");
const route=require("../src/app/api/newsletter/subscriptions/route.ts");
const contactRoute=require("../src/app/api/newsletter/contact-consent/route.ts");
const req=(token="",query="",body={})=>({nextUrl:new URL("https://test.invalid/api/newsletter/subscriptions"+query),headers:new Headers(token?{Authorization:"Bearer "+token}:{}),json:async()=>body});
const consentJoin=(id,token=reader)=>contactRoute.POST(req(token,"",{bookId:id,action:"join",expectedAuthorId:owner,expectedEmail:token+"@example.invalid",confirmed:true,shareEmail:true,shareNoticeVersion:"newsletter-email-share-v1",marketingOptIn:false}));
const read=async(work,user,options)=>JSON.stringify((await compileAuthorizedWork(work,user,options)).reader);
(async()=>{
 const source=rows[3].content;
 assert.equal(issueNewsletterBook(source),bookA);
 assert.equal(issueNewsletterBook(source+"\n\n"+panel(bookB)),null);
 assert.equal(issueNewsletterBook(source.replace("[SUBSCRIBE]","[SUBSCRIBE audience=paid]")),null);
 assert.equal(issueNewsletterBook(source.replace("[SUBSCRIBE]","[ARTICLE] Hidden\n[SUBSCRIBE]")+"\n[/ARTICLE]"),null);
 const legacy=parseSubscribePanel(panel(bookA));
 assert.equal(legacy.bookId,bookA);assert.equal(legacy.description,"Join here");assert.equal(legacy.closed,false);
 const nested=serializeSubscribePanel({...legacy,bookId:null,buttonLabel:"Become a reader",bodySsot:"[T]\nPROMO_A\n\n[IMAGE] https://example.com/test.jpg\n\n[TABLE]\ncaption: PROMO_TABLE\nheader: true\n|H|\n|PROMO_CELL|\n[/TABLE]"});
 assert.equal(parseSubscribePanel(nested).valid,true);
 assert.equal(parseSubscribePanel(nested).bookId,null);
 assert.equal(resolveSubscribeBook(parseSubscribePanel(nested),bookA),bookA);
 assert.equal(resolveSubscribeBook(parseSubscribePanel(nested),bookB),bookB);
 assert.equal(resolveSubscribeBook(parseSubscribePanel(nested)),null);
 assert.doesNotMatch(nested,/bookId:/);
 assert.equal(resolveSubscribeBook(parseSubscribePanel(nested.replace("buttonLabel:", "bookId: INVALID\nbuttonLabel:")),bookA),null);
 assert.deepEqual(parseBlocks(panel(bookB)+"\n\n"+nested+"\n\n[T]\nTAIL").map(b=>b.kind==="text"?"T":b.tag),["SUBSCRIBE","SUBSCRIBE","T"]);
 assert.equal(issueEnablesBook("[PAGE] Issue\n\n"+nested,bookA),true);
 const restrictedNested=nested.replace("[T]","[T audience=paid]");
 const publicNested=filterPanelAudience(restrictedNested,"public");
 assert.doesNotMatch(publicNested,/PROMO_A|audience=/);assert.match(publicNested,/\[IMAGE\]/);
 const unclosedRestricted=nested.replace("[SUBSCRIBE]","[SUBSCRIBE audience=subscriber]").replace("[/SUBSCRIBE]","");
 assert.equal(filterPanelAudience(unclosedRestricted,"public"),"");
 assert.equal(issueEnablesBook("[PAGE] Issue\n\n"+panel(bookB),bookA),false);
 assert.equal(issueNewsletterBook(serializeBlocks(parseBlocks(source))),bookA);
 assert.match(await read(rows[3],null),/PUBLIC_A/);
 assert.doesNotMatch(await read(rows[3],reader),/SUB_A|PAID_A/);
 assert.equal((await route.POST(req("", "",{bookId:bookA,userId:reader}))).status,401);
 assert.equal((await route.POST(req(reader,"",{bookId:bookPrivate}))).status,404);
 assert.equal((await route.POST(req(reader,"",{bookId:issueA}))).status,404);
 let r=await route.POST(req(reader,"",{bookId:bookA,userId:other,tier:"paid"}));assert.equal(r.status,200);assert.equal(subscriptions[0].user_id,reader);
 assert.equal((await route.POST(req(reader,"",{bookId:bookA}))).status,200);assert.equal(subscriptions.length,1);
 assert.match(await read(rows[3],reader),/SUB_A/);assert.doesNotMatch(await read(rows[3],reader),/PAID_A/);
 assert.doesNotMatch(await read(rows[3],other),/SUB_A|PAID_A/);
 assert.match(await read(rows[3],other,{newsletterTest:true}),/SUB_A/);
 assert.doesNotMatch(await read(rows[3],other,{newsletterTest:true}),/PAID_A|Join here/);
 assert.match(await read(rows[0],reader),/SUB_A/);assert.match(await read(rows[0],reader),/SUB_B/);assert.doesNotMatch(await read(rows[0],reader),/PAID_A|PAID_B/);
 // A BOOK's subscription gates its actual PAGEs, not the target of an invitation inside them.
 assert.doesNotMatch(await read(rows[3],reader),/Join here/);
 assert.doesNotMatch(await read(rows[1],reader),/SUB_A|SUB_B|PAID_A|PAID_B/);
 assert.match(await read(rows[3],owner,{audiencePreview:"paid"}),/PAID_A/);
 assert.doesNotMatch(await read(rows[3],reader,{audiencePreview:"paid"}),/PAID_A/);
 assert.deepEqual((await (await route.GET(req(reader))).json()).books.map(b=>b.id),[bookA]);
 assert.deepEqual((await (await route.GET(req(other))).json()).books,[]);
 // Only the saved reference BOOK mode affects reading presentation; it is
 // independent of SUBSCRIBE panels, receipts, viewer login and visibility.
 const baseReader=(await compileAuthorizedWork(rows[0],null)).reader;
 assert.equal(baseReader.document.book.newsletterMode,undefined);
 const originalBook=rows[0].content;
 rows[0].content=originalBook.replace("title: Newsletter A","title: Newsletter A\nmode: newsletter\ncover: false\ntitlePage: false\ntoc: false");
 const savedNewsletter=rows[0].content;
 for(const uid of [null,reader,other,owner]){
  const result=(await compileAuthorizedWork(rows[0],uid)).reader;
  assert.equal(result.document.book.newsletterMode,true);
  assert.equal(result.document.book.defaultReadingMode,"paged");
  assert.equal(result.document.book.physicalPagination,false);
  assert.equal(result.document.book.pageSheets.length,2);
  assert.ok(result.document.book.sheets.every(sheet=>sheet.bodySsot===""));
  assert.doesNotMatch(JSON.stringify(result),/PAGE_REF|mode: newsletter/);
 }
 // Explicit unsupported policies never silently grant free registration/reading.
 const {readNewsletterReaderPolicy,newsletterAllowsFreeSubscription}=require("../src/lib/parari/newsletter/issues.ts");
 const {issueStatus}=require("../src/lib/parari/newsletter/readingStatus.ts");
 const policySource=fields=>savedNewsletter.replace("mode: newsletter","mode: newsletter\n"+fields);
 assert.equal(readNewsletterReaderPolicy(savedNewsletter).readConfirmation,"button");
 assert.equal(readNewsletterReaderPolicy(savedNewsletter).automaticReminder,true);
 for(const fields of ["subscription: paid","subscriptionAccess: invited","archiveAccess: previous","newsletterMode: customer","subscription: free\nsubscription: both"]){
  rows[0].content=policySource(fields);assert.equal(newsletterAllowsFreeSubscription(rows[0].content),false);
  assert.equal((await route.POST(req(other,"",{bookId:bookA}))).status,404);
  assert.equal((await (await route.GET(req(reader,"?bookId="+bookA))).json()).available,false);
  const unavailable=(await (await route.GET(req(reader))).json()).books.find(b=>b.id===bookA);assert.equal(unavailable.available,false);
  assert.doesNotMatch(await read(rows[0],reader),/SUB_A|SUB_B|PAID_A|PAID_B/);
  assert.match(await read(rows[0],reader),/PUBLIC_A/);
  assert.doesNotMatch(await read(rows[3],reader),/SUB_A|PAID_A/);
  assert.match(await read(rows[0],owner),/SUB_A/);
 }
 // Paid-only denies ordinary enrollment. A verified paid grant sees both tiers
 // across every issue, and must remain specific to the authorised book.
 rows[0].content=policySource("subscription: paid");
 const product={id:"product-a",owner_user_id:owner,work_id:bookA,product_type:"recurring",billing_interval:"monthly",active:true,square_plan_variation_id:"plan-a",amount:500,currency:"JPY"};
 products=[product];
 // Unified author chooser derives type/tier from BOOK SSOT and exposes no source.
 assert.equal((await route.GET(req("","?author=1"))).status,401);
 assert.deepEqual((await (await route.GET(req(other,"?author=1"))).json()).books,[]);
 const authorChoices=async()=> (await (await route.GET(req(owner,"?author=1"))).json()).books;
 let authorRows=await authorChoices();
 assert.deepEqual(authorRows.find(b=>b.id===bookA),{id:bookA,title:"Newsletter A",owner,cover_image:null,kind:"newsletter",free:false,paid:true});
 assert.ok(authorRows.some(b=>b.id===bookPrivate&&b.kind==="book"),"Draft/legacy reference BOOK remains author-selectable");
 assert.ok(!authorRows.some(b=>b.id===issueA));
 assert.doesNotMatch(JSON.stringify(authorRows),/PAGE_REF|\[BOOK\]|"content"/);
 const beforeCourse=rows[1].content;
 rows[1].content=beforeCourse.replace("title: Newsletter B","title: Newsletter B\nmode: stepbook");
 assert.equal((await authorChoices()).find(b=>b.id===bookB).kind,"stepbook");
 rows[1].content=beforeCourse;
 const offer=async()=>await (await route.GET(req("", "?bookId="+bookA))).json();
 assert.equal((await offer()).available,false); // operations gate off
 process.env.PARARI_NEWSLETTER_PAID_CHECKOUT_ENABLED="true";
 assert.equal((await offer()).available,true);
 assert.equal((await offer()).paidProduct.id,product.id);
 assert.equal((await offer()).paidProduct.amount,500);
 assert.equal((await offer()).paidProduct.currency,"JPY");
 process.env.SQUARE_ENVIRONMENT="production"; // preview must never offer live checkout
 assert.equal((await offer()).available,false);
 // Production pilot fails closed for wrong environment, absent/wrong seller,
 // public BOOK, other amounts or currencies; the prior Sandbox workflow remains unchanged.
 process.env.VERCEL_ENV="production";
 process.env.SQUARE_ENVIRONMENT="sandbox";
 assert.equal((await offer()).available,false);
 process.env.SQUARE_ENVIRONMENT="production";
 delete process.env.PARARI_NEWSLETTER_PAID_TEST_OWNER_ID;
 assert.equal((await offer()).available,false);
 process.env.PARARI_NEWSLETTER_PAID_TEST_OWNER_ID=other;
 assert.equal((await offer()).available,false);
 process.env.PARARI_NEWSLETTER_PAID_TEST_OWNER_ID=owner;
 const priorVisibility=rows[0].visibility;
 rows[0].visibility="public";products=[{...product,amount:100}];
 assert.equal((await offer()).available,false);
 rows[0].visibility="unlisted";products=[product];
 assert.equal((await offer()).available,false);
 products=[{...product,amount:100,currency:"USD"}];
 assert.equal((await offer()).available,false);
 products=[{...product,amount:100}];
 assert.equal((await offer()).paidProduct.amount,100);
 rows[0].visibility=priorVisibility;
 delete process.env.PARARI_NEWSLETTER_PAID_TEST_OWNER_ID;
 process.env.VERCEL_ENV="preview";
 process.env.SQUARE_ENVIRONMENT="sandbox";
 products=[{...product,active:false}];assert.equal((await offer()).available,false);
 products=[{...product,owner_user_id:other}];assert.equal((await offer()).available,false);
 products=[{...product,square_plan_variation_id:null}];assert.equal((await offer()).available,false);
 products=[product,{...product,id:"duplicate"}];assert.equal((await offer()).available,false);
 products=[];assert.equal((await offer()).available,false);
 // Leave the gate ON for remaining tests to exercise the original runtime failure.
 paidReaders.add(bookA+":"+reader);
 assert.match(await read(rows[0],reader),/PAID_A/);
 assert.match(await read(rows[0],reader),/PAID_B/);
 assert.match(await read(rows[3],reader),/PAID_A/);
 assert.doesNotMatch(await read(rows[1],reader),/PAID_A|PAID_B/);
 assert.doesNotMatch(await read(rows[0],other),/PAID_A|SUB_A/);
 assert.equal((await route.POST(req(other,"",{bookId:bookA}))).status,404);
 assert.equal((await (await route.GET(req(reader))).json()).books[0].subscriptionTier,"paid");
 rows[0].content=policySource("subscription: both");
 assert.match(await read(rows[0],reader),/PAID_A/);
 // Shelf uses the exact same current paid-grant check as the reader.
 // Price comes from this reader's matching finite entitlement and contract,
 // not a changed offer, an unrelated reader or a mere subscription row.
 products=[{...product,amount:900,active:false}];
 entitlements=[{product_id:product.id,user_id:reader,work_id:null,status:"active",source_subscription_id:"paid-contract",starts_at:"2020-01-01T00:00:00Z",expires_at:"2090-01-01T00:00:00Z"}];
 const contract={product_id:product.id,owner_user_id:owner,buyer_user_id:reader,provider:"square",provider_subscription_id:"paid-contract",billing_amount:100,billing_currency:"JPY",last_payment_at:"2026-12-17T00:00:00Z"};
 contracts=[{...contract,buyer_user_id:other,billing_amount:200},contract];
 const shelfCard=async (token=reader)=>(await (await route.GET(req(token))).json()).books.find(b=>b.id===bookA);
 const paidShelf=await shelfCard();
 assert.equal(paidShelf.subscriptionTier,"paid");assert.deepEqual(paidShelf.monthlyBilling,{amount:100,currency:"JPY"});
 assert.doesNotMatch(JSON.stringify(paidShelf),/paid-contract|billing_amount|PAGE_REF|content/);
 assert.equal(await shelfCard(other),undefined);
 rows[0].visibility="unlisted";
 assert.equal((await shelfCard()).subscriptionTier,"paid");
 rows[0].visibility=priorVisibility;
 contracts=[{...contract,provider_subscription_id:"wrong-contract"}];
 assert.equal((await shelfCard()).subscriptionTier,"paid");assert.equal((await shelfCard()).monthlyBilling,undefined);
 contracts=[contract];
 paidReaders.clear();
 assert.equal((await shelfCard()).subscriptionTier,"free");assert.equal((await shelfCard()).monthlyBilling,undefined);
 assert.match(await read(rows[0],reader),/SUB_A/);
 assert.doesNotMatch(await read(rows[0],reader),/PAID_A/);
 rows[0].content=policySource("subscription: paid");
 assert.equal((await shelfCard()).available,false);assert.equal((await shelfCard()).subscriptionTier,undefined);
 assert.doesNotMatch(await read(rows[0],reader),/SUB_A|PAID_A/);
 products=[];entitlements=[];contracts=[];
 const {subscribeCopy}=require("../src/lib/parari/newsletter/subscribeCopy.ts");
 for(const locale of ["ja","en","ko","zh-CN","zh-TW","es","pt-BR","de","fr","it"]){const labels=subscribeCopy(locale);assert.ok(labels.freeSubscription&&labels.paidSubscription&&labels.monthlyPrice.includes("{price}"));assert.notEqual(labels.freeSubscription,labels.paidSubscription);}
 assert.equal(subscribeCopy("ja").paidSubscription,"有料購読中");
 console.log("PASS: verified free/paid shelf labels, unique original contract price, no private identifiers, public/unlisted, downgrade/expiry, ten languages.");
 console.log("PASS: paid, free and both; paid grant scoped to book; expired paid-only denies; mixed falls back to free.");
 rows[0].content=policySource("newsletterMode: general\nsubscription: free\nsubscriptionAccess: everyone\narchiveAccess: all\nreadConfirmation: open\nnotification: all\nreminder: manual");
 assert.equal(newsletterAllowsFreeSubscription(rows[0].content),true);assert.match(await read(rows[0],reader),/SUB_A/);
 receipts=[{book_id:bookA,user_id:reader,issue_id:issueA,opened_at:"2026-12-17",confirmed_at:null}];
 let opened=Object.values((await compileAuthorizedWork(rows[0],reader)).reader.newsletterReading).find(x=>x.issueId===issueA);
 assert.equal(opened.confirmation,"open");assert.equal(opened.status,"confirmed");assert.equal(receipts[0].confirmed_at,null);
 rows[0].content=rows[0].content.replace("readConfirmation: open","readConfirmation: button");
 opened=Object.values((await compileAuthorizedWork(rows[0],reader)).reader.newsletterReading).find(x=>x.issueId===issueA);
 assert.equal(opened.status,"opened");assert.equal(opened.confirmation,"button");
 assert.equal(issueStatus(issueA,issueA,receipts[0],"open"),"confirmed");
 assert.equal(readNewsletterReaderPolicy(rows[0].content).automaticReminder,false);
 rows[0].content=savedNewsletter;receipts=[];
 console.log("PASS: authoritative BOOK policy, unsupported access denied, public text unchanged, open vs button without modifying history.");
 assert.equal(rows[0].content,savedNewsletter);
 for(const mode of ["personal","exchange"]){
  rows[0].content=savedNewsletter.replace("mode: newsletter","mode: newsletter\ndiaryMode: "+mode);
  const result=(await compileAuthorizedWork(rows[0],null)).reader;
  assert.equal(result.document.book.newsletterMode,undefined);
 }
 rows[0].content=originalBook;
 const oldBookContent=rows[0].content;
 rows[0].content=oldBookContent.replace('title: Newsletter A','title: Newsletter A\nmode: newsletter\ncoverImage: https://www.parari.app/newsletter/retro/1.webp');
 let shelf=(await (await route.GET(req(reader))).json()).books;
 assert.equal(shelf[0].cover_image,'https://www.parari.app/newsletter/retro/1.webp');
 assert.doesNotMatch(JSON.stringify(shelf),/PAGE_REF|authoringSet|content/);
 rows[0].content=rows[0].content.replace('https://www.parari.app/newsletter/retro/1.webp','https://www.parari.app/newsletter/retro/2.webp');
 assert.equal((await (await route.GET(req(reader))).json()).books[0].cover_image,'https://www.parari.app/newsletter/retro/2.webp');
 const safeBook=rows[0].content;
 rows[0].content=safeBook.replace('[BOOK]','[BOOK audience=subscriber]');
 assert.equal((await (await route.GET(req(reader))).json()).books[0].cover_image,null);
 rows[0].content=safeBook;
 saleIds.add(bookA);assert.equal((await (await route.GET(req(reader))).json()).books[0].available,false);saleIds.clear();
 rows[0].visibility="private";assert.equal((await (await route.GET(req(reader))).json()).books[0].available,false);rows[0].visibility="public";
 rows[0].content=oldBookContent;
 assert.equal((await (await route.GET(req(reader,"?bookId="+bookA))).json()).subscribed,true);
 assert.equal((await route.DELETE(req(other,"",{bookId:bookA,userId:reader}))).status,200);assert.equal(subscriptions.length,1);
 dbDown=true;assert.doesNotMatch(await read(rows[3],reader),/SUB_A/);dbDown=false;
 saleIds.add(bookA);assert.doesNotMatch(await read(rows[3],reader),/SUB_A/);saleIds.clear();
 rows[0].visibility="private";assert.doesNotMatch(await read(rows[3],reader),/SUB_A/);rows[0].visibility="public";
 const savedBook=rows[0].content;rows[0].content=book(bookA,"A",[issueB]).content;assert.doesNotMatch(await read(rows[3],reader),/SUB_A/);rows[0].content=savedBook;
 assert.equal((await route.DELETE(req(reader,"",{bookId:bookA}))).status,200);
 assert.doesNotMatch(await read(rows[3],reader),/SUB_A|PAID_A/);
 assert.deepEqual((await (await route.GET(req(reader))).json()).books,[]);
 assert.equal(rows[3].content,source);
 // Contextual BOOK invitation, no ID written to SSOT. The same PAGE can be read in either BOOK.
 rows[3].content=source.replace(panel(bookA),nested);
 const aPublic=await read(rows[0],null),bPublic=await read(rows[1],null);
 assert.match(aPublic,/PROMO_A/);assert.match(bPublic,/PROMO_A/);assert.match(aPublic,/PROMO_CELL/);assert.match(bPublic,/PROMO_TABLE/);
 const targets=(await compileAuthorizedWork(rows[0],null)).reader.blocksBySheetId;
 const targetBlocks=Object.values(targets).flat().filter(b=>b.tag==="SUBSCRIBE");
 assert.ok(targetBlocks.some(b=>b.data.bookId===bookA&&b.data.buttonLabel==="Become a reader"));
 assert.doesNotMatch(JSON.stringify(targetBlocks),/bodySsot|\[SUBSCRIBE\]|\[T\]/);
 assert.doesNotMatch(await read(rows[3],null),/PROMO_A/);
 // Legacy BOOK must retain its original registration without a sharing receipt.
 assert.equal((await route.POST(req(reader,"",{bookId:bookA}))).status,200);
 assert.equal(subscriptions.find(r=>r.book_id===bookA&&r.user_id===reader).share_consented_at,undefined);
 assert.doesNotMatch(await read(rows[0],reader),/PROMO_A|PROMO_TABLE|PROMO_CELL|PAID_A|PAID_B/);
 assert.match(await read(rows[0],reader),/SUB_A/);
 assert.match(await read(rows[1],reader),/PROMO_A/);
 assert.doesNotMatch(await read(rows[1],reader),/SUB_A|SUB_B|PAID_A|PAID_B/);
 // External LP CTA uses target B only, never grants the unrelated LP entitlement.
 const lp={id:"66666666-6666-4666-8666-666666666666",owner,title:"LP",visibility:"public",content:"[PAGE] LP\n\n[T audience=subscriber]\nLP_PRIVATE\n\n"+nested.replace("[SUBSCRIBE]","[SUBSCRIBE]\nbookId: "+bookB)};
 assert.match(await read(lp,reader),/PROMO_A/);
 assert.equal((await route.POST(req(reader,"",{bookId:bookB}))).status,200);
 assert.doesNotMatch(await read(lp,reader),/PROMO_A|PROMO_TABLE|PROMO_CELL|LP_PRIVATE/);
 assert.doesNotMatch(await read(rows[1],reader),/PROMO_A/);
 assert.match(await read(rows[1],reader),/SUB_A/);
 assert.match(rows[3].content,/PROMO_A/);
 // Unlisted NEWSLETTERs use the same public invitation, actor and reader flow,
 // but only their subscribers get a shelf card; ordinary BOOKs are unchanged.
 await route.DELETE(req(reader,"",{bookId:bookA}));
 await route.DELETE(req(reader,"",{bookId:bookB}));
 rows[0].visibility="unlisted";
 assert.equal((await (await route.GET(req("", "?bookId="+bookA))).json()).available,false); // ordinary BOOK
 rows[0].content=safeBook;
 const invite=await (await route.GET(req("", "?bookId="+bookA))).json();
 assert.deepEqual(invite,{available:true,subscribed:false,free:true,paid:false,paidProduct:null,consentRequired:true,book:{id:bookA,title:"Newsletter A"}});
 assert.match(await read(rows[0],null),/PROMO_A/);
 assert.doesNotMatch(await read(rows[0],other),/SUB_A|PAID_A/);
 assert.equal((await route.POST(req(reader,"",{bookId:bookA}))).status,409);
 assert.equal((await consentJoin(bookA)).status,200);
 assert.match(await read(rows[0],reader),/SUB_A/);
 assert.doesNotMatch(await read(rows[0],reader),/PROMO_A|PROMO_TABLE|PROMO_CELL|PAID_A/);
 assert.deepEqual((await (await route.GET(req(other))).json()).books,[]);
 const unlistedShelf=await (await route.GET(req(reader))).json();
 assert.equal(unlistedShelf.books[0].id,bookA);
 assert.equal(unlistedShelf.books[0].available,true);
 assert.equal(unlistedShelf.books[0].cover_image,"https://www.parari.app/newsletter/retro/2.webp");
 assert.equal(unlistedShelf.books[0].readingStatus,"unopened");
 assert.doesNotMatch(JSON.stringify(unlistedShelf),/PAGE_REF|authoringSet|content/);
 assert.ok(Object.values((await compileAuthorizedWork(rows[0],reader)).reader.newsletterReading).some(r=>r.issueId===issueA&&r.status==="unopened"));
 receipts=[{book_id:bookA,user_id:reader,issue_id:issueA,opened_at:"2026-12-17",confirmed_at:null}];
 assert.equal((await (await route.GET(req(reader))).json()).books[0].readingStatus,"opened");
 for(const visibility of ["private","membership",null]){
   rows[0].visibility=visibility;
   assert.equal((await (await route.GET(req(other,"?bookId="+bookA))).json()).available,false);
   assert.equal((await route.POST(req(other,"",{bookId:bookA}))).status,404);
   const hidden=(await (await route.GET(req(reader))).json()).books[0];
   assert.equal(hidden.available,false);assert.equal(hidden.title,"");assert.equal(hidden.cover_image,null);
   assert.doesNotMatch(await read(rows[0],reader),/SUB_A|PAID_A/);
 }
 rows[0].visibility="unlisted";
 saleIds.add(bookA);
 assert.equal((await route.POST(req(other,"",{bookId:bookA}))).status,404);
 assert.equal((await (await route.GET(req(reader))).json()).books[0].available,false);
 saleIds.clear();
 rows[0].content=safeBook.replace("mode: newsletter","mode: newsletter\nsubscriptionAccess: invited");
 assert.equal((await route.POST(req(other,"",{bookId:bookA}))).status,404);
 rows[0].content=safeBook;
 assert.equal((await route.DELETE(req(reader,"",{bookId:bookA}))).status,200);
 assert.deepEqual((await (await route.GET(req(reader))).json()).books,[]);
 assert.equal(rows[0].content,safeBook);
 console.log("PASS: link-only NEWSLETTER enrollment, subscriber shelf, private/membership/paid denial, read status and cancellation.");
 console.log("PASS: SSOT, authenticated registration/cancellation, owner-only book selection, subscription list, direct PAGE and BOOK grant, unrelated books/users and paid panels denied, fail-closed and unchanged SSOT.");
})().catch(e=>{console.error(e);process.exitCode=1});

const {fullyPaidNewsletterInvoice,newsletterPaidExpiry}=require("../src/lib/parari/newsletter/squarePaymentProof.ts");
const proof={status:"PAID",subscription_id:"sub",primary_recipient:{customer_id:"customer"},updated_at:"2026-12-17T10:00:00Z",payment_requests:[{computed_amount_money:{amount:500,currency:"JPY"},total_completed_amount_money:{amount:500,currency:"JPY"}}]};
assert.equal(fullyPaidNewsletterInvoice(proof,"sub","customer",500,"JPY"),true);
for(const status of ["UNPAID","PARTIALLY_PAID","REFUNDED","PARTIALLY_REFUNDED","PAYMENT_PENDING"])assert.equal(fullyPaidNewsletterInvoice({...proof,status},"sub","customer",500,"JPY"),false);
assert.equal(fullyPaidNewsletterInvoice(proof,"sub","other",500,"JPY"),false);
assert.equal(fullyPaidNewsletterInvoice(proof,"sub","customer",501,"JPY"),false);
assert.equal(fullyPaidNewsletterInvoice(proof,"sub","customer",500,"USD"),false);
assert.equal(newsletterPaidExpiry("2027-01-31","Asia/Tokyo"),"2027-01-31T15:00:00.000Z");
assert.equal(newsletterPaidExpiry("2027-02-31","Asia/Tokyo"),null);
assert.equal(newsletterPaidExpiry("2027-01-31","not-a-zone"),null);
console.log("PASS: Square proof rejects partial, refunded, unpaid, forged customer/price, invalid time; JST expiration.");
