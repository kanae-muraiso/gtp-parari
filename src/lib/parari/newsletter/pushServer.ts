// 2026-12-16 JST — NEWSLETTER Web Push transport; no manuscript or account content in payload.
import "server-only";
import {createECDH,timingSafeEqual} from "node:crypto";
import webpush from "web-push";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
export const devicesTable="parari_newsletter_push_devices";
export const deliveriesTable="parari_newsletter_push_deliveries";
type Device={endpoint:string;p256dh:string;auth:string};
type Claim=Device&{id:string;device_id:string;attempt:number};
export function pushConfig(){
 const origin=process.env.NEWSLETTER_PUSH_ORIGIN?.trim(),publicKey=process.env.NEWSLETTER_PUSH_PUBLIC_KEY?.trim(),privateKey=process.env.NEWSLETTER_PUSH_PRIVATE_KEY?.trim();
 if(!origin||!publicKey||!privateKey)return null;
 try{
   const url=new URL(origin);
   if(url.protocol!=="https:"||url.origin!==origin||!["preview.parari.app","www.parari.app","parari.app"].includes(url.hostname))return null;
   const key=createECDH("prime256v1");key.setPrivateKey(Buffer.from(privateKey,"base64url"));
   if(key.getPublicKey().toString("base64url")!==publicKey)return null;
   return {origin,publicKey,privateKey};
 }catch{return null;}
}
export function validPushEndpoint(endpoint:unknown):endpoint is string{
 if(typeof endpoint!=="string"||endpoint.length>2048)return false;
 try{
   const u=new URL(endpoint),host=u.hostname;
   // Never turn a client-supplied URL into an arbitrary server request.
   const accepted=host==="fcm.googleapis.com"||host==="updates.push.services.mozilla.com"||
     host==="web.push.apple.com"||/^[a-z0-9-]+\.push\.apple\.com$/.test(host)||
     /^[a-z0-9-]+\.notify\.windows\.com$/.test(host);
   return accepted&&u.protocol==="https:"&&!u.username&&!u.password&&!u.port&&!u.hash&&u.pathname.length>1;
 }catch{return false;}
}
export function validatedSubscription(input:unknown):Device|null{
 if(!input||typeof input!=="object")return null;
 const b=input as {endpoint?:unknown;keys?:{p256dh?:unknown;auth?:unknown}};
 const p=b.keys?.p256dh,a=b.keys?.auth;
 if(!validPushEndpoint(b.endpoint)||typeof p!=="string"||typeof a!=="string"||!/^[A-Za-z0-9_-]{87}$/.test(p)||!/^[A-Za-z0-9_-]{22}$/.test(a))return null;
 try{
   const raw=Buffer.from(p,"base64url"),secret=Buffer.from(a,"base64url");
   if(raw.length!==65||raw[0]!==4||secret.length!==16||raw.toString("base64url")!==p||secret.toString("base64url")!==a)return null;
   const key=createECDH("prime256v1");key.generateKeys();key.computeSecret(raw);
   return {endpoint:b.endpoint,p256dh:p,auth:a};
 }catch{return null;}
}
export function equalSecret(a:string,b:string){
 const x=Buffer.from(a),y=Buffer.from(b);return x.length===y.length&&timingSafeEqual(x,y);
}
export async function sendNewsletterPush(device:Device,kind:"test"|"new"|"reminder"|"stepbook",config:NonNullable<ReturnType<typeof pushConfig>>,test?:{id:string;onResult:(status:number|null)=>void},stepbookId?:string){
 if(!validatedSubscription({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth}})){test?.onResult(null);return "expired" as const;}
 const body=kind==="stepbook"?"STEPBOOKの次のSTEPを受講できます。":kind==="test"?"PARARIのプッシュ通知テストです。":kind==="new"?"新しいニュースレターが届きました。":"ニュースレターの読了確認をお忘れなく。";
 try{
   const response=await webpush.sendNotification({endpoint:device.endpoint,keys:{p256dh:device.p256dh,auth:device.auth}},
     JSON.stringify({title:"PARARI",body,...(kind==="test"&&test?{testId:test.id}:{}),...(kind==="stepbook"&&stepbookId?{stepbookId}:{})}),{TTL:600,urgency:kind==="test"?"high":"normal",timeout:5000,vapidDetails:{subject:"https://parari.app",publicKey:config.publicKey,privateKey:config.privateKey}});
   test?.onResult(response.statusCode);
   return "sent" as const;
 }catch(e){
   const status=(e as {statusCode?:number})?.statusCode;
   test?.onResult(typeof status==="number"&&Number.isInteger(status)&&status>=100&&status<=599?status:null);
   return status===404||status===410?"expired" as const:"failed" as const;
 }
}
export async function runNewsletterPush(config:NonNullable<ReturnType<typeof pushConfig>>){
 // Periodically prune expired operational queue records, never works or reading history.
 const {error:cleanupError}=await db.from(deliveriesTable).delete().lt("expires_at",new Date().toISOString());
 if(cleanupError)throw cleanupError;
 const {data,error}=await db.rpc("parari_claim_newsletter_push",{p_origin:config.origin,p_limit:20});
 if(error)throw error;
 const claims=(data??[]) as Claim[];let sent=0,expired=0,failed=0,skipped=0;
 // Bound concurrent network work; each attempt was atomically reserved before sending.
 for(let offset=0;offset<claims.length;offset+=5){
   await Promise.all(claims.slice(offset,offset+5).map(async c=>{
     try{
       const {data:allowed,error:check}=await db.rpc("parari_newsletter_push_still_due",{p_id:c.id,p_attempt:c.attempt,p_origin:config.origin});
       if(check)throw check;if(allowed!==true){skipped++;return;}
       const result=await sendNewsletterPush(c,c.attempt===1?"new":"reminder",config);
       if(result==="sent")sent++;
       else if(result==="expired"){const {error}=await db.from(devicesTable).delete().eq("id",c.device_id);if(error)throw error;expired++;}
       else failed++;
     }catch{failed++;}
   }));
 }
 return {processed:claims.length,sent,expired,failed,skipped};
}
