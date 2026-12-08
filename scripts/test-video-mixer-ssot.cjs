const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const original = require.extensions[".ts"];
require.extensions[".ts"] = (module, filename) => {
  const result = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
    reportDiagnostics: true, fileName: filename
  });
  assert.equal((result.diagnostics || []).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0);
  module._compile(result.outputText, filename);
};
try {
  const { createVideoCompositionSsot, initialVideoMixerSettings, parseVideoMixer, serializeVideoMixer, VIDEO_MIXER_TAG } = require("../src/lib/parari/video-mixer/videoMixerSsot.ts");
  const { parseBlocks } = require("../src/lib/parari/ssot-v2/parseBlocks.ts");
  const initial = initialVideoMixerSettings();

  const {isVideoPage,isLocalToolPage,videoPageTool,hasLocalVideoMixer}=require("../src/lib/parari/video/videoPage.ts");
  assert.equal(isVideoPage(createVideoCompositionSsot("Mixer")),true);
  assert.equal(videoPageTool(createVideoCompositionSsot("Mixer")),"VIDEO MIXER");
  assert.equal(hasLocalVideoMixer(createVideoCompositionSsot("Mixer")),true);
  assert.equal(isVideoPage("[PAGE]\ntitle: Text\n\n[T]\nhello"),false);
  assert.equal(isVideoPage("[PAGE]\ntitle: Video\n\n[VIDEO] https://example.com/example.mp4"),true);
  assert.equal(isVideoPage("[PAGE]\ntitle: Combined\n\n[IMAGE] https://example.com/i.png\n\n[T]\nHello\n\n[VIDEO] https://example.com/example.mp4"),true);
  assert.equal(isVideoPage("[PAGE]\ntitle: Dance\n\n[DANCE_PAD] {}"),true);
  assert.equal(videoPageTool("[PAGE]\ntitle: Dance\n\n[DANCE_PAD] {}"),"DANCE PAD");
  assert.equal(isVideoPage("[BOOK]\ntitle: Book\n\n[PAGE]\n[VIDEO] https://example.com/example.mp4"),false);
  assert.equal(isVideoPage("[PAGE]\ntitle: Example\n\n[T]\nThis is VIDEO_MIXER"),false);
  const {defaultParariTemplates}=require("../src/lib/parari/templates/defaultTemplates.ts");
  const videoTemplates=defaultParariTemplates.filter(t=>isVideoPage(t.ssot));
  assert.deepEqual(videoTemplates.map(t=>t.kind),["page","page"]);
  assert.deepEqual(parseBlocks(videoTemplates.find(t=>t.id==="video-composition").ssot).map(b=>b.tag),["PAGE","VIDEO_MIXER"]);
  assert.deepEqual(parseBlocks(videoTemplates.find(t=>t.id==="lecture").ssot).map(b=>b.tag),["PAGE","LECTURE"]);
  assert.equal(videoPageTool(videoTemplates.find(t=>t.id==="lecture").ssot),"LECTURE");
  assert.ok(videoTemplates.every(t=>isLocalToolPage(t.ssot)));
  assert.equal(isLocalToolPage("[PAGE]\n\n[VIDEO] https://example.com/video.mp4"),false);
  assert.equal(isLocalToolPage("[PAGE]\n\n[T]\ntext"),false);
  assert.match(require("node:fs").readFileSync("src/components/parari/mvp/PagePanelComposer.tsx","utf8"),/item.tag==="LECTURE"\)return lectureEnabled/);
  console.log("PASS: shared video PAGE classification, future DANCE PAD tag and common template.");
  const read=p=>fs.readFileSync(p,"utf8");
  const list=read("src/components/parari/works/MyWorksList.tsx");
  const create=read("src/app/editor/new/page.tsx"),editor=read("src/app/writing/[id]/page.tsx");
  assert.match(list,/videoOnly\?"\/my\/video-mixer\/new":"\/editor\/new"/);
  assert.match(list,/allWorks\.filter\(w=>isLocalToolPage\(w\.content\)\)/);
  assert.match(create,/!videoOnly&&<section id="extensions"/);
  assert.match(create,/template\.id==="video-composition"&&!video\.loading&&video\.enabled/);
  assert.match(list,/My LOCAL/);
  assert.doesNotMatch(list,/activateStudioForCurrentUser/);
  assert.match(read("src/app/my/video-mixer/new/page.tsx"),/EditorNewPage/);
  assert.match(read("src/app/my/video-mixer/edit/[id]/page.tsx"),/WritingWorkPage/);
  assert.match(create,/videoOnly&&!isVideoPage\(template\.ssot\)/);
  assert.match(editor,/fromVideo&&!isVideoPage\(data\.content\)/);
  assert.match(read("src/components/parari/hooks/useParariExperience.ts"),/user\.user_metadata\?\.parari_home_workspace !== "video"/);
  assert.match(read("src/app/page.tsx"),/parari_home_workspace==="video".*router\.replace\("\/my\/video-mixer"\)/);
  assert.match(read("src/app/my/video-mixer/settings/page.tsx"),/activateStudioForCurrentUser/);
  assert.doesNotMatch(read("src/components/parari/panels/videoMixer/VideoOfflineWorkspace.tsx"),/activateStudioForCurrentUser/);
  console.log("PASS: independent VIDEO routes, no implicit STUDIO activation, account startup preference, explicit settings opt-in.");

  const {parseLecture,serializeLecture,createLecturePage}=require("../src/lib/parari/lecture/lectureSsot.ts");
  const lectureId="12345678-1234-4abc-8abc-123456789abc";
  const lectureRaw=serializeLecture({version:1,projectId:lectureId});
  assert.deepEqual(parseLecture(lectureRaw),{version:1,projectId:lectureId});
  assert.deepEqual(parseLecture("[LECTURE]"),{version:1,projectId:null});
  assert.throws(()=>parseLecture('[LECTURE] {"version":1,"projectId":"file:///secret.mov"}'));
  assert.throws(()=>serializeLecture({version:1,projectId:lectureId,image:"private-data"}));
  assert.deepEqual(parseBlocks(createLecturePage()).map(b=>b.tag),["PAGE","LECTURE"]);
  assert.ok(parseBlocks(lectureRaw+"\n\n[T]\nnext").some(b=>b.kind==="text"&&b.raw.trim()==="next"));
  console.log("PASS: LECTURE local reference SSOT, strict field allowlist and panel boundary.");
  const lectureWorkspace=fs.readFileSync("src/app/lecture-extractor/LectureWorkspace.tsx","utf8");
  const lecturePanel=fs.readFileSync("src/components/parari/panels/lecture/LecturePanel.tsx","utf8");
  assert.ok(lecturePanel.includes("ownerId={access.ownerId} limit={access.limit} onProjectSaved={bind}"));
  assert.doesNotMatch(lecturePanel,/href="\/lecture-extractor"/);
  assert.match(lectureWorkspace,/callbacks.current.onProjectSaved\?\.\(projectId\)/);
  assert.ok(lectureWorkspace.includes("writeLocal(ownerId,projectKey,"));
  assert.ok(lectureWorkspace.includes("extractLectureAudio(file,signal"));
  assert.ok(lectureWorkspace.includes("findLecture(ownerId,boundProjectId)"));
  console.log("PASS: inline LECTURE workspace, binding after local save and shared FREE limit.");
  const raw = createVideoCompositionSsot("Test video");
  const panels = parseBlocks(raw);
  assert.deepEqual(panels.map(p=>p.tag), ["PAGE","VIDEO_MIXER"]);
  assert.deepEqual(parseVideoMixer(panels[1].raw), initial);
  assert.deepEqual(parseVideoMixer("[VIDEO_MIXER]"), initial);
  const state={...initial,layout:"crop",mirrorA:true,audioSource:"external",sync:{offsetA:1.25,offsetB:2.5,duration:180}};
  assert.deepEqual(parseVideoMixer(serializeVideoMixer(state)),state);
  assert.equal(serializeVideoMixer({...state, localPath:"/Users/private.mp4", blob:"media"}).includes("private.mp4"),false);
  assert.throws(()=>parseVideoMixer('[VIDEO_MIXER] {"version":2}'));
  assert.throws(()=>serializeVideoMixer({...state,sync:{offsetA:-1,offsetB:null,duration:180}}));
  assert.throws(()=>parseVideoMixer("[VIDEO_MIXER]\n[TEXT]"));
  assert.equal(parseBlocks(createVideoCompositionSsot("x\n[VIDEO_MIXER]")).filter(p=>p.tag===VIDEO_MIXER_TAG).length,1);
  assert.equal(panels[1].implemented,true);
  assert.match(raw,/visibility: private/);
  const { estimateOffset, layoutFor, compactLayout } = require("../src/lib/parari/video-mixer/engine.ts");
  let seed=12345;
  const noise=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  const master=Float64Array.from({length:1500},noise);
  const longer=new Float64Array(1700);longer.set(Float64Array.from({length:1700},noise));longer.set(master,100);
  const offset=estimateOffset(master,longer);
  assert.equal(offset.offset,2);assert.equal(offset.confidence,true);assert.equal(offset.coverage,true);
  const layout=compactLayout(layoutFor("native-stack",{width:1920,height:1080},{width:1920,height:1080}));
  assert.deepEqual([layout.w,layout.h],[960,1080]);
  assert.deepEqual(layout.rects,[[0,0,1,.5],[0,.5,1,.5]]);
  const { frameCount, exportEstimateBytes, fitRect } = require("../src/lib/parari/video-mixer/exportMp4.ts");
  assert.equal(frameCount(180),5400);
  assert.ok(exportEstimateBytes(180)<60e6);
  assert.deepEqual(fitRect(1920,1080,0,0,480,540,false),{x:0,y:135,w:480,h:270});
  assert.deepEqual(fitRect(1920,1080,0,0,480,540,true),{x:-240,y:0,w:960,h:540});
  console.log("PASS: VIDEO COMPOSITION SSOT, alignment, export timestamp count, size estimate and crop/fit geometry.");

  const offline=require("../src/lib/parari/video-mixer/offline.ts");
  const o="11111111-1111-4111-8111-111111111111",w="22222222-2222-4222-8222-222222222222",now=Date.now();
  const work={owner:o,id:w,title:"Test",content:raw,revision:1,visibility:"private"};
  const grant={owner:o,expires:now+86400000,works:[work]};
  assert.equal(offline.parseOfflineGrant(JSON.stringify(grant),now).works.length,1);
  assert.equal(offline.parseOfflineGrant(JSON.stringify({...grant,expires:now-1}),now),null);
  assert.equal(offline.parseOfflineGrant(JSON.stringify({...grant,works:[{...work,owner:w}]}),now),null);
  assert.equal(offline.parseOfflineGrant(JSON.stringify({...grant,works:[{...work,visibility:"public"}]}),now),null);
  assert.equal(offline.validComposition(raw+"\n[T]\nUnexpected"),false);
  const draft={owner:o,id:w,baseRevision:1,title:"Test",content:raw};
  assert.equal(offline.validDraft(draft,o,w),true);
  assert.equal(offline.validDraft(draft,w,o),false);
  assert.equal(offline.draftConflict(draft,work),false);
  assert.equal(offline.draftConflict(draft,{...work,revision:2}),true);
  console.log("PASS: offline grant expiry, owner/private composition isolation and server revision conflict detection.");
  const videoPricing=require("../src/lib/billing/videoMixerPricing.ts");
  const testEnv={VERCEL_ENV:"preview",STRIPE_SECRET_KEY:"sk_test_fixture",STRIPE_PLUS_JPY_PRICE_ID:"price_jpy",STRIPE_PLUS_PRICE_ID:"price_usd",PARARI_VIDEO_TEST_CHECKOUT:"1"};
  assert.deepEqual(videoPricing.videoSalesAvailability({}),{mode:"closed",jpy:false,usd:false});
  assert.deepEqual(videoPricing.videoSalesAvailability(testEnv),{mode:"test",jpy:true,usd:false});
  assert.equal(videoPricing.videoCheckoutPrice("usd",testEnv),undefined);
  assert.equal(videoPricing.videoCheckoutPrice("usd",{...testEnv,PARARI_VIDEO_USD_ENABLED:"1"}),"price_usd");
  assert.equal(videoPricing.videoSalesMode({...testEnv,STRIPE_SECRET_KEY:"sk_live_fixture"}),"closed");
  assert.equal(videoPricing.videoSalesMode({...testEnv,VERCEL_ENV:"production"}),"closed");
  assert.equal(videoPricing.videoSalesMode({...testEnv,VERCEL_ENV:"production",STRIPE_SECRET_KEY:"sk_live_fixture",PARARI_VIDEO_SALES_ENABLED:"1"}),"live");
  assert.equal(videoPricing.videoPriceAmount("jpy"),500);
  assert.equal(videoPricing.videoPriceAmount("usd"),300);
  assert.equal(videoPricing.videoCheckoutOrigin("https://preview.example.com","https://example.com"),null);
  assert.equal(videoPricing.videoCheckoutOrigin("https://preview.example.com","https://preview.example.com"),"https://preview.example.com");
  assert.equal(videoPricing.videoCheckoutReturn("https://preview.example.com").success,"https://preview.example.com/video-mixer?checkout=success&session_id={CHECKOUT_SESSION_ID}");
  console.log("PASS: VIDEO MIXER sales gates, existing PLUS pricing, test/live separation and checkout return origin.");
  assert.equal(videoPricing.videoCurrencyForLanguage("ja"),"jpy");
  assert.equal(videoPricing.videoCurrencyForLanguage("en"),"usd");
  assert.equal(videoPricing.videoCheckoutOrigin("https://parari.app","https://www.parari.app"),"https://www.parari.app");
  assert.equal(videoPricing.videoCheckoutOrigin("https://www.parari.app","https://parari.app"),"https://parari.app");
  assert.equal(videoPricing.videoCheckoutOrigin("https://parari.app","https://parari.app.evil.example"),null);
  assert.equal(videoPricing.videoCheckoutOrigin("https://parari.app","https://www.parari.app/other"),null);
  const membership=read("src/components/parari/billing/VideoMembership.tsx");
  assert.match(membership,/const currency=videoCurrencyForLanguage\(language\)/);
  assert.doesNotMatch(membership,/name="video-currency"|setCurrency/);
  assert.match(membership,/intent=subscribe/);
  assert.match(read("src/app/api/billing/checkout/route.ts"),/currency!==videoCurrencyForLanguage\(body\.language\)/);
  const dedicated={...testEnv,PARARI_VIDEO_USD_ENABLED:"1",STRIPE_VIDEO_USD_PRICE_ID:"price_video_3usd"};
  assert.equal(videoPricing.videoCheckoutPrice("usd",dedicated),"price_video_3usd");
  assert.equal(videoPricing.videoCheckoutPrice("jpy",dedicated),"price_jpy");
  assert.match(read("src/lib/billing/supabaseBilling.ts"),/priceId === process\.env\.STRIPE_VIDEO_USD_PRICE_ID/);
  assert.match(read("src/app/api/billing/checkout/route.ts"),/payment_method_types:\["card" as const\]/);
  console.log("PASS: dedicated USD VIDEO price, legacy PLUS recognition and card-only checkout.");
  console.log("PASS: localized fixed-currency VIDEO checkout, subscription entry and canonical production host checks.");
  const og=read("src/app/video-mixer/page.tsx");
  assert.match(og,/openGraph:\{title,description,url/);
  assert.match(og,/twitter:\{card:"summary_large_image"/);
  assert.match(og,/https:\/\/www\.parari\.app\/ogp\/video-mixer-ogp\.jpg/);
  assert.match(og,/width:1200,height:630,type:"image\/jpeg"/);
  assert.match(og,/Sync two videos with one master audio track/);
  const ogp=fs.readFileSync("public/ogp/video-mixer-ogp.jpg");
  assert.equal(ogp.subarray(0,3).toString("hex"),"ffd8ff");
  assert.ok(ogp.length>30000&&ogp.length<1000000);
  console.log("PASS: VIDEO MIXER independent Open Graph and Twitter metadata, English copy, local JPEG asset.");


  const {getVideoAccess,canEditVideoWork,isScopedMonitorComposition,VIDEO_OFFLINE_LEASE_MS,videoOfflineExpiry}=require("../src/lib/billing/videoAccess.ts");
  const free={plan:"free",billing_status:"none"},paid={plan:"plus",billing_status:"active"};
  const first={id:"first",content:raw,created_at:"2020-01-01T00:00:00Z"},second={id:"second",content:raw,created_at:"2026-01-01T00:00:00Z"},ordinary={id:"ordinary",content:"[PAGE]\ntitle: Video\n\n[VIDEO] https://example.com/video.mp4"};
  assert.deepEqual(getVideoAccess(free,false,[ordinary]),{kind:"free",limit:1,count:0,editableWorkId:null,canCreate:true});
  const one=getVideoAccess(free,false,[ordinary,first]);
  assert.equal(one.canCreate,false);assert.equal(canEditVideoWork(one,"first"),true);
  assert.equal(getVideoAccess(free,false,[{...first,is_deleted:true}]).canCreate,true);
  const downgraded=getVideoAccess({plan:"plus",billing_status:"canceled"},false,[second,first]);
  assert.equal(downgraded.kind,"free");assert.equal(downgraded.editableWorkId,"first");
  assert.equal(canEditVideoWork(downgraded,"second"),false);
  assert.equal(canEditVideoWork(getVideoAccess(paid,false,[second,first]),"second"),true);
  assert.equal(getVideoAccess(paid,false,[first,second]).canCreate,true);
  assert.equal(getVideoAccess(free,true,[first,second]).canCreate,true);
  assert.equal(videoOfflineExpiry(1000),1000+VIDEO_OFFLINE_LEASE_MS);
  assert.match(read("src/app/api/works/create/route.ts"),/getVideoAccess\(billing,isMonitor,owned,videoMonitor\)\.canCreate/);
  assert.match(read("src/app/api/works/update/route.ts"),/canEditVideoWork\(access,workId\)/);
  assert.match(read("src/components/parari/panels/videoMixer/VideoMixerPanel.tsx"),/scope\.accessUntil>Date\.now\(\)/);
  assert.match(read("src/components/parari/panels/videoMixer/VideoOfflineWorkspace.tsx"),/works\.filter\(w=>canEditVideoWork\(quota,w\.id\)\)/);
  assert.match(read("src/components/parari/navigation/ParticipationProvider.tsx"),/parari-video-offline-v3/);
  console.log("PASS: permanent FREE one-work quota, downgrade retention, ordinary VIDEO isolation and authorized offline grants.");
  const {isVideoMixerMonitor,VIDEO_MIXER_MONITOR_KEY}=require("../src/lib/billing/productMonitor.ts");
  const {getPlanEntitlements}=require("../src/lib/billing/plan.ts");
  assert.equal(isVideoMixerMonitor({[VIDEO_MIXER_MONITOR_KEY]:true}),true);
  assert.equal(isVideoMixerMonitor({[VIDEO_MIXER_MONITOR_KEY]:"true"}),false);
  assert.equal(isVideoMixerMonitor({}),false);
  const scoped=getVideoAccess(free,false,[first,second],true);
  assert.equal(scoped.kind,"video_monitor");assert.equal(scoped.limit,null);
  assert.equal(scoped.canCreate,true);assert.equal(canEditVideoWork(scoped,"second"),true);
  assert.equal(isScopedMonitorComposition({...first,visibility:"private"}),true);
  assert.equal(isScopedMonitorComposition({...first,visibility:"public"}),false);
  assert.equal(isScopedMonitorComposition({...ordinary,visibility:"private"}),false);
  assert.equal(isScopedMonitorComposition({...first,visibility:"private",content:raw+"\n[T]\ntext"}),false);
  assert.equal(getVideoAccess(free,false,[first,second],false).canCreate,false);
  assert.equal(getVideoAccess(free,true,[first,second],true).kind,"monitor");
  assert.equal(getPlanEntitlements("free",false).canExportEpub,false);
  assert.equal(getPlanEntitlements("free",false).canManageCalendar,false);
  const admin=read("src/app/api/operations/video-monitor/route.ts");
  assert.match(admin,/row\?\.is_superuser!==true/);
  assert.match(admin,/scoped\.rpc\("get_my_operations_access"\)/);
  assert.match(admin,/app_metadata:\{\[VIDEO_MIXER_MONITOR_KEY\]:body\.enabled\}/);
  assert.doesNotMatch(admin,/user_metadata|user_billing|\.from\("profiles"\)/);
  assert.match(read("src/app/api/works/create/route.ts"),/!\(composition&&videoMonitor\)/);
  assert.match(read("src/app/api/works/update/route.ts"),/alreadyMixer&&!mixers\.length/);
  assert.match(read("src/app/api/works/limits/route.ts"),/isVideoMixerMonitor\(user\.app_metadata\)/);
  assert.match(read("src/app/my/operations/admin/page.tsx"),/<VideoMonitorAccess key=\{user\.user_id\}/);
  console.log("PASS: product-only monitor, ordinary FREE entitlements retained, authenticated SUPERUSER mutation and revocation.");


  const local = require("../src/lib/parari/personal-storage/localMedia.ts");
  const aa={id:"a",size:100,role:"videoA"},bb={id:"b",size:200,role:"videoB"},cc={id:"c",size:50,role:"export"};
  assert.equal(local.projectBytes({assets:{videoA:aa,videoB:bb,export:cc}}),350);
  assert.equal(local.projectBytes(null),0);
  assert.deepEqual(local.supersededAssets({videoA:aa,videoB:bb,export:cc},{videoA:aa,videoB:{...bb,id:"new"}}),[bb,cc]);
  assert.deepEqual(local.supersededAssets({videoA:aa,videoB:bb},{videoA:aa,videoB:bb}),[]);
  assert.deepEqual(local.supersededAssets({videoA:aa,videoB:bb},{videoA:bb,videoB:aa}),[]);
  console.log("PASS: storage accounting and active asset protection during retirement.");
  const {makeBackup,parseBackup,backupDigest}=require("../src/lib/parari/personal-storage/projectBackup.ts");
  (async()=>{
    // Run the real lecture read path with an isolated mock of Personal Storage.
    const lectureStorageCode=read("src/lib/parari/lecture/localLecture.ts");
    const lectureStorage={exports:{}}, lectureRows=new Map([["owner-a/lecture/source-key",{title:"A private lecture"}]]);
    const lectureMockDB={transaction:(store,mode)=>{
      assert.equal(store,"lectures");assert.equal(mode,"readonly");
      return {objectStore:name=>{assert.equal(name,"lectures");return {get:key=>{const req={};queueMicrotask(()=>{req.result=lectureRows.get(key);req.onsuccess();});return req;}};}};
    },close:()=>{}};
    const lectureCompiled=ts.transpileModule(lectureStorageCode,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
    new Function("module","exports","require",lectureCompiled)(lectureStorage,lectureStorage.exports,name=>{
      if(name==="./lectureSsot")return {isLectureProjectId:()=>false};
      if(name==="../personal-storage/localMedia")return {openPersonalStorageDB:async()=>lectureMockDB,checkStorageRoom:async()=>{}};
      throw Error("Unexpected lecture module: "+name);
    });
    assert.equal((await lectureStorage.exports.readLocal("owner-a","source-key")).title,"A private lecture");
    assert.equal(await lectureStorage.exports.readLocal("owner-b","source-key"),undefined);
    assert.equal(await lectureStorage.exports.readLocal("owner-b","source-key",true),undefined);
    assert.doesNotMatch(lectureStorageCode,/parari-lecture-local/);
    console.log("PASS: LECTURE restoration is scoped to the current owner; no unowned legacy lookup.");
    // Execute the real admin route against an isolated Auth/RPC mock; never mutate real users.
    const targetId="33333333-3333-4333-8333-333333333333";
    let actorAllowed=false,validToken=true,reads=0,writes=0,rpcFails=false,meta={provider:"email",unrelated:"keep"};
    const mockAuth={getUser:async token=>({data:{user:validToken?{id:o}:null},error:validToken?null:{message:"invalid"}}),admin:{
      getUserById:async id=>{reads++;return {data:{user:id===targetId?{id,app_metadata:meta}:null},error:null}},
      updateUserById:async(id,patch)=>{writes++;assert.equal(id,targetId);assert.deepEqual(Object.keys(patch),["app_metadata"]);meta={...meta,...patch.app_metadata};return {data:{user:{id,app_metadata:meta}},error:null}}
    }};
    const route={exports:{}};
    const mockRequire=name=>{
      if(name==="next/server")return {NextResponse:{json:(body,opts)=>({body,status:opts.status,headers:opts.headers})}};
      if(name==="@supabase/supabase-js")return {createClient:(_url,_key,opts)=>{assert.equal(opts.global.headers.Authorization,"Bearer fixture");return {rpc:async rpcName=>{assert.equal(rpcName,"get_my_operations_access");return {data:[{is_superuser:actorAllowed}],error:rpcFails?{message:"failed"}:null}}}}};
      if(name==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:{auth:mockAuth}};
      if(name==="@/lib/billing/productMonitor")return {isVideoMixerMonitor,VIDEO_MIXER_MONITOR_KEY};
      throw Error("Unexpected module: "+name);
    };
    const compiled=ts.transpileModule(admin,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
    new Function("module","exports","require",compiled)(route,route.exports,mockRequire);
    const request=(body,header="Bearer fixture")=>({headers:{get:()=>header},nextUrl:{searchParams:new URLSearchParams({userId:targetId})},json:async()=>body});
    assert.equal((await route.exports.POST(request({userId:targetId,enabled:true},""))).status,401);
    validToken=false;assert.equal((await route.exports.POST(request({userId:targetId,enabled:true}))).status,401);validToken=true;
    assert.equal((await route.exports.POST(request({userId:targetId,enabled:true}))).status,403);
    assert.equal((await route.exports.GET(request(null))).status,403);assert.equal(reads,0);assert.equal(writes,0);
    actorAllowed=true;rpcFails=true;assert.equal((await route.exports.POST(request({userId:targetId,enabled:true}))).status,403);rpcFails=false;
    assert.equal((await route.exports.POST(request({userId:targetId,enabled:"true"}))).status,400);
    assert.equal((await route.exports.GET(request(null))).body.enabled,false);
    assert.equal((await route.exports.POST(request({userId:targetId,enabled:true}))).body.enabled,true);
    assert.equal(meta.unrelated,"keep");assert.equal(meta.provider,"email");
    assert.equal((await route.exports.GET(request(null))).body.enabled,true);
    assert.equal((await route.exports.POST(request({userId:targetId,enabled:false}))).body.enabled,false);
    assert.equal(writes,2);assert.equal(meta.unrelated,"keep");
    console.log("PASS: VIDEO monitor admin API rejects unauthorized requests and supports verified grant/read/revoke.");
    const ownerId="11111111-1111-4111-8111-111111111111",workId="22222222-2222-4222-8222-222222222222",scope={ownerId,workId};
    const media = {videoA:new File([new Uint8Array(1024*1024).fill(7)],"a.mp4",{type:"video/mp4"}),videoB:new File(["source b"],"b.mp4",{type:"video/mp4"}),masterAudio:new File(["source audio"],"a.m4a",{type:"audio/mp4"})};
    const savedRead=local.readLocalAsset;local.readLocalAsset=async(_scope,asset)=>media[asset.role];
    try{
      const project={scope,assets:Object.fromEntries(Object.entries(media).map(([role,blob])=>[role,{role,name:blob.name,type:blob.type}]))};
      const file=await makeBackup(scope,project,"Test",state);
      const restored=await parseBackup(file,scope);
      assert.equal(restored.title,"Test");assert.deepEqual(restored.settings,state);
      assert.deepEqual(Object.keys(restored.files),["videoA","videoB","masterAudio"]);
      assert.equal(await backupDigest(restored.files.videoA),await backupDigest(media.videoA));
      await assert.rejects(parseBackup(file,{...scope,workId:ownerId}),/original video project/);
      await assert.rejects(parseBackup(file,{...scope,ownerId:workId}),/different PARARI account/);
      await assert.rejects(parseBackup(file.slice(0,file.size-1),scope));
      const bytes=new Uint8Array(await file.arrayBuffer());bytes[500000]^=1;
      await assert.rejects(parseBackup(new Blob([bytes]),scope),/integrity check failed/);
      console.log("PASS: portable project backup roundtrip, all-byte integrity and cross-account/work rejection.");
    }finally{local.readLocalAsset=savedRead;}
  })().catch(e=>{console.error(e);process.exitCode=1;});

} finally {
  if(original) require.extensions[".ts"]=original; else delete require.extensions[".ts"];
}

// Catalog and canonical LECTURE route: preserve old links and checkout returns.
{
 const fs=require("node:fs"),assert=require("node:assert/strict");
 const read=p=>fs.readFileSync(p,"utf8");
 assert.match(read("src/app/extension/page.tsx"),/extensionCatalog\.map/);
 assert.match(read("src/lib/parari/extensions/catalog.ts"),/path:"\/lecture"/);
 assert.match(read("src/app/lecture-extractor/page.tsx"),/redirect\("\/lecture"\+/);
 assert.match(read("src/app/api/billing/checkout/route.ts"),/replace\("\/video-mixer\?","\/lecture\?"\)/);
 assert.match(read("src/app/lecture-extractor/LectureMembership.tsx"),/const RETURN="\/lecture"/);
 assert.match(read("src/app/lecture/opengraph-image.tsx"),/ImageResponse/);
 console.log("PASS: public extension catalog, canonical LECTURE landing, legacy return compatibility and shared OGP image.");
}

// LECTURE uses the shared PLUS checkout, not a new product or monitor grant.
{
 const assert=require("node:assert/strict"),fs=require("node:fs");
 const read=p=>fs.readFileSync(p,"utf8");
 const pricing=read("src/lib/billing/lecturePricing.ts");
 assert.match(pricing,/lectureSalesAvailability=videoSalesAvailability/);
 assert.match(pricing,/lectureCheckoutPrice=videoCheckoutPrice/);
 assert.match(read("src/app/api/billing/checkout/route.ts"),/lecture \? lectureCheckoutPrice\(currency,process.env,interval\)/);
 const membership=read("src/components/parari/billing/VideoMembership.tsx");
 assert.match(membership,/!lecture&&!writers&&isVideoMixerMonitor/);
 assert.match(membership,/lecture\?"\/lecture":writers\?"\/packages":"\/video-mixer"/);
 assert.match(read("src/app/lecture-extractor/LectureMembership.tsx"),/source="lecture-extractor"/);
 assert.match(read("src/app/extension/page.tsx"),/t\(tool.descriptionKey\)/);
 console.log("PASS: shared LECTURE PLUS checkout, currency routing, monitor isolation and localized catalog descriptions.");
}

// Shared plan cards must keep the same checkout controls and language-bound prices.
{
 const assert=require("node:assert/strict"),fs=require("node:fs");
 const read=p=>fs.readFileSync(p,"utf8");
 const component=read("src/components/parari/billing/VideoMembership.tsx");
 assert.match(component,/data-plan="free"/);
 assert.match(component,/data-plan="plus"/);
 assert.match(component,/grid-cols-1 gap-4 md:grid-cols-2/);
 assert.match(component,/disabled=\{busy\|\|!checked\}/);
 assert.match(component,/pending\|\|account!=="free"\|\|!checked\|\|!available/);
 assert.match(read("src/app/video-mixer/page.tsx"),/<VideoMembership availability=\{availability\} language=\{language\}/);
 assert.match(read("src/app/lecture-extractor/LectureMembership.tsx"),/<VideoMembership availability=\{availability\} language=\{language\} source="lecture-extractor"/);
 console.log("PASS: shared FREE/PLUS comparison cards and existing checkout consent gates.");
}

{const assert=require("node:assert/strict"),fs=require("node:fs");const read=p=>fs.readFileSync(p,"utf8");assert.match(read("src/lib/billing/videoMixerPricing.ts"),/interval==="year"\?10:1/);assert.match(read("src/app/api/billing/checkout/route.ts"),/recurring\?\.interval === interval/);assert.match(read("src/lib/billing/supabaseBilling.ts"),/STRIPE_PLUS_JPY_ANNUAL_PRICE_ID.*STRIPE_PLUS_USD_ANNUAL_PRICE_ID/);assert.match(read("src/components/parari/billing/PackageStore.tsx"),/source="writers"/);console.log("PASS: annual PLUS pricing, recognition, shared writers cards.");}

// A scheduled change has two contiguous phases, never immediate proration or subscription cancellation.
{
 const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
 const mod={exports:{}};const source=fs.readFileSync("src/lib/billing/plusIntervalSchedule.ts","utf8");new Function("module","exports","require",ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText)(mod,mod.exports,require);
 const {scheduleChangePhases,readScheduledChange}=mod.exports;
 const phase={start_date:100,end_date:200,items:[{price:"old",quantity:1}],collection_method:"charge_automatically"};
 const fixture={status:"active",current_phase:{start_date:100,end_date:200},phases:[phase],metadata:{}};
 for(const interval of ["month","year"]){const p=scheduleChangePhases(fixture,"old","new",200,interval,150);assert.equal(p[0].end_date,200);assert.equal(p[1].start_date,200);assert.equal(p[1].duration.interval,interval);assert.equal(p[1].billing_cycle_anchor,"phase_start");assert.ok(p.every(x=>x.proration_behavior==="none"));}
 assert.throws(()=>scheduleChangePhases(fixture,"old","new",200,"year",200));assert.throws(()=>scheduleChangePhases({...fixture,phases:[{...phase,discounts:["discount"]}]},"old","new",200,"year",150));assert.throws(()=>scheduleChangePhases({...fixture,phases:[phase,{start_date:200}]},"old","new",200,"year",150));
 const pending={...fixture,metadata:{parari_purpose:"plus_interval_change",parari_effective_at:"200",parari_target_amount:"5000",parari_target_interval:"year"},phases:[phase,{start_date:200}]};assert.deepEqual(readScheduledChange(pending,150),{at:200,amount:5000,interval:"year"});assert.equal(readScheduledChange(pending,200),null);
 const route=fs.readFileSync("src/app/api/billing/plus-interval/route.ts","utf8");assert.match(route,/subscriptionSchedules\.release/);assert.doesNotMatch(route,/subscriptionSchedules\.cancel/);assert.match(route,/expectedEnd!==end/);assert.match(route,/id\(sub.customer\)!==billing.stripe_customer_id/);console.log("PASS: scheduled PLUS billing interval change, contiguous phases and release-only cancellation.");
}

(async()=>{
 const assert=require("node:assert/strict"),fs=require("node:fs"),ts=require("typescript");
 const compile=(path,req)=>{const m={exports:{}};new Function("module","exports","require",ts.transpileModule(fs.readFileSync(path,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText)(m,m.exports,req);return m.exports;};
 const helper=compile("src/lib/billing/plusIntervalSchedule.ts",require);
 const now=Math.floor(Date.now()/1000),end=now+3600;
 const month={id:"monthly",currency:"jpy",product:"prod_test",unit_amount:500,active:true,livemode:false,type:"recurring",recurring:{interval:"month",interval_count:1}};
 const year={...month,id:"annual",unit_amount:5000,recurring:{interval:"year",interval_count:1}};
 let sub,schedule,events,auth=true,foreign=false,failUpdate=false;
 function reset(price=month){events=[];schedule=null;sub={id:"sub_test",customer:"cus_test",status:"active",collection_method:"charge_automatically",items:{has_more:false,data:[{price,quantity:1,current_period_end:end}]},schedule:null};auth=true;foreign=false;failUpdate=false;}
 reset();
 const stripe={
  subscriptions:{retrieve:async()=>sub},
  prices:{retrieve:async id=>id===month.id?month:year},
  subscriptionSchedules:{
   create:async p=>{assert.deepEqual(p,{from_subscription:"sub_test"});events.push("create");const phase={start_date:now-3600,end_date:end,items:[{price:sub.items.data[0].price.id,quantity:1}],collection_method:"charge_automatically"};schedule={id:"sched_test",status:"active",customer:"cus_test",subscription:"sub_test",current_phase:{start_date:phase.start_date,end_date:end},phases:[phase],metadata:{}};sub.schedule=schedule.id;return schedule;},
   retrieve:async()=>schedule,
   update:async (_id,p)=>{events.push("update");assert.equal(p.proration_behavior,"none");assert.equal(p.end_behavior,"release");if(failUpdate)throw Error("fixture error");schedule={...schedule,metadata:p.metadata,phases:p.phases};return schedule;},
   release:async(_id,p)=>{assert.equal(p.preserve_cancel_date,true);events.push("release");sub.schedule=null;schedule={...schedule,status:"released"};return schedule;}
  }
 };
 const req=name=>{
  if(name==="next/server")return {NextResponse:{json:(body,opts)=>({body,status:opts.status})}};
  if(name==="@/lib/billing/stripe")return {stripe,stripeConfigured:true};
  if(name==="@/lib/billing/supabaseAdmin")return {supabaseAdmin:{auth:{getUser:async()=>({data:{user:auth?{id:"owner"}:null},error:null})}}};
  if(name==="@/lib/billing/supabaseBilling")return {getUserBillingByUserId:async()=>({plan:"plus",stripe_customer_id:foreign?"foreign":"cus_test",stripe_subscription_id:"sub_test"}),getPlanFromPriceId:()=>"plus"};
  if(name==="@/lib/billing/videoMixerPricing")return {videoCheckoutPrice:(_c,_e,i)=>i==="year"?year.id:month.id,videoPriceAmount:(_c,i)=>i==="year"?5000:500};
  if(name==="@/lib/billing/plusIntervalSchedule")return helper;
  throw Error("Unexpected interval module "+name);
 };
 const route=compile("src/app/api/billing/plus-interval/route.ts",req);
 const request=(body)=>({headers:{get:()=>"Bearer test"},json:async()=>body});
 const input={action:"schedule",expectedEnd:end,interval:"year",amount:5000};
 assert.equal((await route.GET(request())).body.canChange,true);
 auth=false;assert.equal((await route.POST(request(input))).status,401);assert.deepEqual(events,[]);auth=true;
 foreign=true;assert.equal((await route.POST(request(input))).body.eligible,false);assert.deepEqual(events,[]);foreign=false;
 assert.equal((await route.POST(request({...input,expectedEnd:end-1}))).status,409);
 assert.equal((await route.POST(request({...input,amount:1}))).status,409);assert.deepEqual(events,[]);
 assert.equal((await route.POST(request(input))).status,200);assert.deepEqual(events,["create","update"]);
 assert.equal(sub.items.data[0].price.id,month.id);assert.deepEqual((await route.GET(request())).body.pending,{interval:"year",amount:5000,at:end});
 assert.equal((await route.POST(request(input))).status,409);
 assert.equal((await route.POST(request({action:"cancel",expectedEnd:end,expectedAt:end}))).status,200);
 assert.deepEqual(events,["create","update","release"]);assert.equal(sub.items.data[0].price.id,month.id);
 reset(year);assert.equal((await route.POST(request({action:"schedule",expectedEnd:end,interval:"month",amount:500}))).status,200);assert.equal(schedule.phases[1].duration.interval,"month");
 reset();failUpdate=true;assert.equal((await route.POST(request(input))).status,503);assert.deepEqual(events,["create","update","release"]);assert.equal(sub.items.data[0].price.id,month.id);
 console.log("PASS: actual PLUS interval API with mocked Stripe: authorization, renewal scheduling, duplicate rejection, both directions, rollback and release-only cancellation.");
})().catch(e=>{console.error(e);process.exitCode=1;});
