// Actual checkout route, mocked Square/DB; no payment links sent to any provider.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),ts=require("typescript");
const root=path.resolve(__dirname,"..");
function load(file,imports={}){const {outputText}=ts.transpileModule(fs.readFileSync(path.join(root,file),"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}});const m={exports:{}};new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:name==="server-only"?{}:require(name),m,m.exports);return m.exports;}
const policy=load("src/lib/parari/customerContacts/permissions.ts");
process.env.NEXT_PUBLIC_APP_URL="https://fixture.invalid";
const user={id:"reader",email:"reader@example.invalid",email_confirmed_at:null},product={id:"product",owner_user_id:"author",name:"QA",active:true,billing_interval:"one_time",product_type:"service",currency:"JPY",amount:100,work_id:null,square_plan_variation_id:"plan"};
let entitlement=null,contract=null,pending=null,paid=false,providerCalls=[],writes=[];
const db={auth:{getUser:async()=>({data:{user},error:null})},from(table){
 let verb="select",payload;
 const q={select(){return q},eq(){return q},in(){return q},lt(){return q},neq(){return q},gte(){return q},order(){return q},limit(){return q},
 update(p){verb="update";payload=p;return q},insert(p){verb="insert";payload=p;return q},
 single:async()=>{writes.push([table,verb,payload]);return {data:{id:"purchase"},error:null}},
 maybeSingle:async()=>({data:table==="commerce_products"?product:table==="commerce_entitlements"?entitlement:table==="commerce_subscriptions"?contract:table==="commerce_subscription_checkouts"||table==="commerce_purchases"?pending:null,error:null}),
 then(res,rej){writes.push([table,verb,payload]);return Promise.resolve({data:null,error:null}).then(res,rej)}};
 return q;
}};
const mockLink=async p=>{providerCalls.push(p);return {url:"https://fixture.invalid/payment",id:"link",orderId:"order"}};
const {POST}=load("src/app/api/commerce/checkout/route.ts",{
 "next/server":{NextResponse:{json:(body,opts={})=>({body,status:opts.status??200})}},
 "@/lib/billing/access":{getUserPlanAccess:async()=>({entitlements:{canUseRecurringSales:true,salesFeeBps:1000}})},
 "@/lib/billing/supabaseAdmin":{supabaseAdmin:db},
 "@/lib/square/api":{createSquarePaymentLink:mockLink,createSquareSubscriptionPaymentLink:mockLink},
 "@/lib/square/connection":{getUsableSquareConnection:async()=>({accessToken:"fixture",locationId:"loc",merchantId:"merchant"})},
 "@/lib/parari/sales/server":{saleWorkIsAvailable:()=>true},
 "@/lib/parari/newsletter/subscriptionsServer":{availableNewsletterBook:async()=>({owner:"author",id:"book"}),newsletterPaidOffer:async()=>product,newsletterPaidGrant:async()=>paid},
 "@/lib/square/config":{newsletterSquareCheckoutReady:()=>true},
 "@/lib/parari/customerContacts/permissions":policy
});
// Verify the paid-listing handoff is only displayed to a real paid reader.
const {GET:listing}=load("src/app/api/commerce/listing/[productId]/route.ts",{
 "next/server":{NextResponse:{json:(body,opts={})=>({body,status:opts.status??200,headers:opts.headers})}},
 "@/lib/billing/supabaseAdmin":{supabaseAdmin:db},
 "@/lib/parari/newsletter/subscriptionsServer":{availableNewsletterBook:async()=>({owner:"author",id:"book"}),newsletterPaidOffer:async()=>product,newsletterPaidGrant:async()=>paid},
 "@/lib/parari/sales/server":{}
});
const readListing=(signedIn=true)=>listing({headers:new Headers(signedIn?{Authorization:"Bearer fixture"}:{})},{params:Promise.resolve({productId:product.id})});
const req=()=>({headers:new Headers({Authorization:"Bearer fixture"}),json:async()=>({productId:product.id})});
(async()=>{
 assert.equal((await POST(req())).status,403);assert.equal(providerCalls.length,0);assert.equal(writes.filter(x=>x[1]==="insert").length,0);
 pending={id:"old",checkout_url:"https://fixture.invalid/old"};assert.equal((await POST(req())).body.reused,true);pending=null;
 product.work_id="book";entitlement={id:"old",status:"active"};assert.equal((await POST(req())).body.alreadyOwned,true);entitlement=null;product.work_id=null;
 product.billing_interval="monthly";product.product_type="recurring";assert.equal((await POST(req())).status,403);
 contract={status:"ACTIVE",canceled_at:null};assert.equal((await POST(req())).body.alreadySubscribed,true);contract=null;
 product.work_id="book";paid=true;assert.equal((await POST(req())).body.alreadyOwned,true);
 assert.equal((await readListing()).body.newsletterSubscriber,true);
 assert.equal((await readListing(false)).body.newsletterSubscriber,false);
 user.id="author";assert.equal((await readListing()).body.canRead,true);assert.equal((await readListing()).body.newsletterSubscriber,false);user.id="reader";
 paid=false;assert.equal((await readListing()).body.newsletterSubscriber,false);
 user.email_confirmed_at="2026-12-26T00:00:00Z";
 assert.equal((await POST(req())).status,200);assert.equal(providerCalls.length,1);
 assert.equal(providerCalls[0].buyerEmail,user.email);assert.ok(writes.some(x=>x[0]==="commerce_subscription_checkouts"&&x[1]==="insert"));
 product.billing_interval="one_time";product.product_type="service";product.work_id=null;
 assert.equal((await POST(req())).status,200);assert.equal(providerCalls.length,2);assert.ok(writes.some(x=>x[0]==="commerce_purchases"&&x[1]==="insert"));
 assert.equal(writes.filter(x=>x[0]==="parari_author_contact_permissions"||x[0]==="parari_newsletter_subscriptions").length,0);
 console.log("PASS: verified identity only for new purchase/subscription links, prior entitlement/contract/pending checkout preserved, no implicit consent or payment provider calls outside mocks.");
})().catch(e=>{console.error(e);process.exitCode=1});
