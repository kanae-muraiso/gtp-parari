// Validate actual transport, API authorization and worker payload without sending to real readers.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript"),crypto=require("node:crypto"),webpush=require("web-push");
const root=process.cwd(),keys=webpush.generateVAPIDKeys();
process.env.NEWSLETTER_PUSH_ORIGIN="https://preview.parari.app";
process.env.NEWSLETTER_PUSH_PUBLIC_KEY=keys.publicKey;
process.env.NEWSLETTER_PUSH_PRIVATE_KEY=keys.privateKey;
process.env.VERCEL_ENV="preview";process.env.NEWSLETTER_PUSH_PREVIEW_CRON_SECRET="test-secret";
let user=null,queries=[],sent=[];
const id="aaaaaaaa-aaaa-4aaa-aaaa-aaaaaaaaaaaa",sid="bbbbbbbb-bbbb-4bbb-bbbb-bbbbbbbbbbbb";
const db={auth:{getUser:async()=>({data:{user},error:null})},rpc:async(name,args)=>{queries.push({name,args});if(name==="parari_register_newsletter_push")return {data:id,error:null};return {data:[],error:null};}};
const resolve=Module._resolveFilename;Module._resolveFilename=function(n,...a){return resolve.call(this,n.startsWith("@/")?path.join(root,"src",n.slice(2)):n,...a)};
const load=Module._load;Module._load=function(n,...a){if(n==="server-only")return {};if(n==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:db};if(n==="next/server")return {NextResponse:{json:(body,{status=200,headers}={})=>new Response(JSON.stringify(body),{status,headers})}};if(n==="web-push")return {...webpush,sendNotification:async(...args)=>{sent.push(args);return {statusCode:201}}};return load.call(this,n,...a)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const {validatedSubscription,validPushEndpoint,pushConfig,sendNewsletterPush}=require("../src/lib/parari/newsletter/pushServer.ts");
const route=require("../src/app/api/newsletter/push/route.ts"),cron=require("../src/app/api/newsletter/push/run/route.ts");
const ecdh=crypto.createECDH("prime256v1");ecdh.generateKeys();
const sub={endpoint:"https://fcm.googleapis.com/fcm/send/test",keys:{p256dh:ecdh.getPublicKey().toString("base64url"),auth:crypto.randomBytes(16).toString("base64url")}};
const token="x."+Buffer.from(JSON.stringify({session_id:sid})).toString("base64url")+".x";
function req(body,auth=token,origin="https://preview.parari.app"){return {nextUrl:new URL(origin+"/api/newsletter/push"),headers:new Headers(auth?{authorization:"Bearer "+auth}:{}),json:async()=>body}}
(async()=>{
 assert(pushConfig());
 for(const e of ["http://fcm.googleapis.com/p","https://127.0.0.1/", "https://fcm.googleapis.com.evil.invalid/p","https://evil.invalid@fcm.googleapis.com/p","https://fcm.googleapis.com:1234/p","https://localhost/p"])assert.equal(validPushEndpoint(e),false,e);
 assert(validPushEndpoint("https://web.push.apple.com/token"));assert(validPushEndpoint("https://updates.push.services.mozilla.com/wpush/v2/token"));
 assert.equal(validatedSubscription({...sub,keys:{...sub.keys,p256dh:"A".repeat(87)}}),null);assert(validatedSubscription(sub));
 assert.equal((await route.GET(req(null,null))).status,401);assert.equal((await route.POST(req({action:"enable",subscription:sub}))).status,401);assert.equal(queries.length,0);
 user={id};assert.equal((await route.POST(req({action:"enable",subscription:{...sub,endpoint:"https://127.0.0.1/"}}))).status,400);
 assert.equal((await route.POST(req({action:"enable",subscription:sub},token,"https://www.parari.app"))).status,503);
 const cfg=await(await route.GET(req(null))).json();assert.equal(cfg.publicKey,keys.publicKey);assert(!JSON.stringify(cfg).includes(keys.privateKey));
 assert.equal((await route.POST(req({action:"enable",subscription:sub,user_id:"forged",session_id:"forged"}))).status,200);
 assert.equal(queries[0].args.p_user,id);assert.equal(queries[0].args.p_session,sid);
 assert.equal((await cron.GET(req(null,"bad"))).status,401);
 const expired=String(Math.floor(Date.now()/1000)-120);
 const signed=(stamp,secret)=>({headers:new Headers({"x-parari-push-timestamp":stamp,"x-parari-push-signature":crypto.createHmac("sha256",secret).update("newsletter-push:"+stamp).digest("hex")})});
 assert.equal((await cron.GET(signed(expired,"test-secret"))).status,401);
 const stamp=String(Math.floor(Date.now()/1000));assert.equal((await cron.GET(signed(stamp,"wrong"))).status,401);
 // A valid signature reaches the disabled/config branch, not the worker, in this isolated transport test.
 const saved=process.env.NEWSLETTER_PUSH_ORIGIN;delete process.env.NEWSLETTER_PUSH_ORIGIN;
 assert.equal((await cron.GET(signed(stamp,"test-secret"))).status,200);process.env.NEWSLETTER_PUSH_ORIGIN=saved;
 const device=validatedSubscription(sub);assert.equal(await sendNewsletterPush(device,"new",pushConfig()),"sent");
 const [subscription,payload,opts]=sent[0];assert.equal(subscription.endpoint,sub.endpoint);assert.doesNotMatch(payload,/bookId|issueId|userId|endpoint|PAGE_REF/);
 // Real library builds an encrypted aes128gcm request with VAPID authorization.
 const details=webpush.generateRequestDetails(subscription,payload,opts);assert.equal(details.headers["Content-Encoding"],"aes128gcm");assert.match(details.headers.Authorization,/^vapid /i);assert(!details.body.includes(Buffer.from(payload)));
 const worker=fs.readFileSync("public/newsletter-push-sw.js","utf8");assert.doesNotMatch(worker,/addEventListener\(["']fetch/);assert.match(worker,/\/my\/notifications/);
 console.log("PASS: Web Push real encrypted request, safe endpoint and keys, owner/session registration, separate origin, cron authentication and generic payload.");
})().catch(e=>{console.error(e);process.exitCode=1});
