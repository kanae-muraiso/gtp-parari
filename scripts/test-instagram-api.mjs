// Test actual server-only source in isolation, with every network request mocked.
import assert from "node:assert/strict";
import {readFile} from "node:fs/promises";
import {stripTypeScriptTypes} from "node:module";
const file=await readFile(new URL("../src/lib/parari/instagram/api.ts",import.meta.url),"utf8");
assert.ok(file.includes('import "server-only";'));
const js=stripTypeScriptTypes(file.replace('import "server-only";',''),{mode:"strip"});
const api=await import("data:text/javascript;base64,"+Buffer.from(js).toString("base64"));
const owner="11111111-1111-4111-8111-111111111111",other="22222222-2222-4222-8222-222222222222",job="33333333-3333-4333-8333-333333333333";
const env={PARARI_INSTAGRAM_CONNECT_ENABLED:"1",PARARI_INSTAGRAM_APP_ID:"123456789",PARARI_INSTAGRAM_CONFIG_ID:"5555",PARARI_INSTAGRAM_APP_SECRET:"synthetic_test_secret",PARARI_INSTAGRAM_API_VERSION:"v25.0",PARARI_INSTAGRAM_REDIRECT_URI:"https://preview.example.test/api/instagram/oauth/callback",NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co"};
assert.equal(api.readInstagramConfig({}),null);
assert.equal(api.readInstagramConfig({...env,PARARI_INSTAGRAM_REDIRECT_URI:"https://example.test/other"}),null);
assert.equal(api.readInstagramConfig({...env,PARARI_INSTAGRAM_API_VERSION:"../secret"}),null);
const config=api.readInstagramConfig(env);assert.ok(config);
const {state,digest}=api.newInstagramState();assert.equal(state.length,43);assert.equal(digest,api.instagramStateDigest(state));assert.notEqual(state,api.newInstagramState().state);assert.throws(()=>api.instagramStateDigest("small"));
const auth=new URL(api.instagramAuthorizeUrl(config,state));
assert.equal(auth.origin,"https://www.facebook.com");assert.equal(auth.searchParams.get("state"),state);assert.equal(auth.searchParams.get("redirect_uri"),config.redirectUri);assert.equal(auth.pathname,"/dialog/oauth");assert.equal(auth.searchParams.get("config_id"),"5555");assert.equal(auth.searchParams.has("scope"),false);assert.equal(auth.searchParams.has("client_secret"),false);
const key=Buffer.alloc(32,7).toString("base64url"),raw="synthetic_user_token_0123456",id="17841400000000001";
const encrypted=api.encryptInstagramToken(raw,owner,id,key);assert.ok(!encrypted.includes(raw));assert.notEqual(encrypted,api.encryptInstagramToken(raw,owner,id,key));assert.equal(api.decryptInstagramToken(encrypted,owner,id,key),raw);
assert.throws(()=>api.decryptInstagramToken(encrypted,other,id,key));assert.throws(()=>api.decryptInstagramToken(encrypted,owner,"1234",key));assert.throws(()=>api.decryptInstagramToken(encrypted+"A",owner,id,key));assert.throws(()=>api.encryptInstagramToken(raw,owner,id,"short"));
const calls=[];
function mock(responses){return async(url,opts)=>{assert.equal(opts.redirect,"error");assert.equal(opts.cache,"no-store");assert.ok(opts.signal);calls.push({url:new URL(url),opts});const next=responses.shift();if(next instanceof Error)throw next;assert.ok(next,"Unexpected fetch");return Response.json(next.status!==undefined?next.data:next,{status:next.status??200});};}
const now=Date.parse("2026-12-22T00:00:00Z");
const granted=[...api.INSTAGRAM_SCOPES];
const profile={id,username:"test_creator"};
const debug={app_id:env.PARARI_INSTAGRAM_APP_ID,is_valid:true,scopes:[...granted,"public_profile"],expires_at:now/1000+5184000};
const business={client_business_id:"4321"},accounts={data:[profile]};
const good=[{access_token:raw},{data:debug},business,accounts];
const token=await api.exchangeInstagramCode(config,"test_code",mock(good.slice()),now);
assert.equal(calls[0].url.origin,"https://graph.facebook.com");assert.equal(calls[0].url.pathname,"/v25.0/oauth/access_token");assert.equal(calls[0].url.searchParams.get("client_secret"),env.PARARI_INSTAGRAM_APP_SECRET);
assert.equal(calls[1].url.pathname,"/v25.0/debug_token");assert.equal(calls[1].opts.headers.Authorization,"Bearer "+env.PARARI_INSTAGRAM_APP_ID+"|"+env.PARARI_INSTAGRAM_APP_SECRET);
assert.equal(calls[2].url.pathname,"/v25.0/me");assert.equal(calls[3].url.pathname,"/v25.0/me/assigned_instagram_accounts");assert.equal(calls[3].opts.headers.Authorization,"Bearer "+raw);
assert.equal(token.account.userId,id);assert.equal(token.account.accountType,"PROFESSIONAL");assert.equal(token.clientBusinessId,"4321");assert.equal(token.configId,"5555");assert.equal(token.expiresAt,"2027-02-20T00:00:00.000Z");assert.equal(token.issuedAt,"2026-12-22T00:00:00.000Z");
for(const changes of [{app_id:"5555"},{is_valid:false},{scopes:["instagram_basic"]},{scopes:[...granted,"business_management"]}]){
  await assert.rejects(api.exchangeInstagramCode(config,"test_code",mock([{access_token:raw},{data:{...debug,...changes}}]),now),{kind:"permission"});
}
for(const expires_at of [0,now/1000-1,now/1000+66*86400]){
  await assert.rejects(api.exchangeInstagramCode(config,"test_code",mock([{access_token:raw},{data:{...debug,expires_at}}]),now),{kind:"invalidResponse"});
}
await assert.rejects(api.exchangeInstagramCode(config,"test_code",mock([good[0],good[1],{client_business_id:"bad"}]),now),{kind:"invalidResponse"});
for(const data of [[],[profile,{...profile,id:"123456"}]]) await assert.rejects(api.getInstagramAccount(config,raw,mock([{data}])),{kind:"permission"});
await assert.rejects(api.getInstagramAccount(config,raw,mock([{data:[profile],paging:{next:"https://example.test"}}])),{kind:"permission"});
await assert.rejects(api.getInstagramAccount(config,raw,mock([{data:[{...profile,id:17841400000000001}]}])),{kind:"invalidResponse"});
assert.equal(api.readInstagramConfig({...env,PARARI_INSTAGRAM_CONFIG_ID:""}),null);
const videoUrl=config.storageOrigin+"/storage/v1/object/sign/"+api.REEL_TEMP_BUCKET+"/"+owner+"/"+job+".mp4?token=synthetic";
assert.equal(api.validateInstagramVideoUrl(config,videoUrl,owner,job),videoUrl);
for(const url of [videoUrl.replace(owner,other),videoUrl.replace(job,other),videoUrl.replace(config.storageOrigin,"https://external.test"),videoUrl.replace("/sign/","/public/"),videoUrl+"&token=other",videoUrl+"&x=1",videoUrl+"#fragment",videoUrl.replace(".mp4",".jpg")])assert.throws(()=>api.validateInstagramVideoUrl(config,url,owner,job));
calls.length=0;
const cid=await api.createInstagramReelContainer(config,{owner,jobId:job,accountId:id,accessToken:raw,videoUrl,caption:"旅の思い出",shareToFeed:true},mock([{id:"123"}]));assert.equal(cid,"123");
assert.equal(calls[0].opts.body.get("media_type"),"REELS");assert.equal(calls[0].opts.body.get("video_url"),videoUrl);assert.equal(calls[0].opts.body.get("caption"),"旅の思い出");assert.equal(calls[0].url.search,"");
for(const status of ["IN_PROGRESS","FINISHED","ERROR","EXPIRED","PUBLISHED"])assert.equal(await api.getInstagramContainerStatus(config,cid,raw,mock([{status_code:status}])),status);
await assert.rejects(api.getInstagramContainerStatus(config,cid,raw,mock([{status_code:"UNKNOWN"}])),{kind:"invalidResponse"});
const mid=await api.publishInstagramReel(config,id,cid,raw,mock([{id:"456"}]));assert.equal(mid,"456");assert.equal(calls.at(-1).opts.body.get("creation_id"),cid);
assert.equal(await api.getInstagramReelPermalink(config,mid,raw,mock([{permalink:"https://www.instagram.com/reel/abc123/"}])),"https://www.instagram.com/reel/abc123/");
assert.equal(await api.getInstagramReelPermalink(config,mid,raw,mock([{permalink:"https://malicious.test/reel/abc123/"}])),null);
let count=0;await assert.rejects(api.publishInstagramReel(config,id,cid,raw,async()=>{count++;throw Error("secret "+raw);}),err=>err.kind==="providerUnavailable"&&!err.message.includes(raw));assert.equal(count,1);
await assert.rejects(api.getInstagramContainerStatus(config,cid,raw,mock([{status:401,data:{error:{code:190,message:raw}}}])),err=>err.kind==="tokenExpired"&&!err.message.includes(raw));
await assert.rejects(api.getInstagramContainerStatus(config,cid,raw,mock([{status:429,data:{error:{code:4}}}])),{kind:"rateLimit"});
console.log("PASS: Instagram API config, OAuth scopes/state, encrypted owner-bound tokens, Unified Login account checks, authorized temporary video URL, container and publish, no retry or token disclosure (mock network).");
