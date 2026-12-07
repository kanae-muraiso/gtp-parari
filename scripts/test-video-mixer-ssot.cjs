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

  const {isVideoPage,videoPageTool,hasLocalVideoMixer}=require("../src/lib/parari/video/videoPage.ts");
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
  assert.deepEqual(videoTemplates.map(t=>t.kind),["page"]);
  assert.deepEqual(parseBlocks(videoTemplates[0].ssot).map(b=>b.tag),["PAGE","VIDEO_MIXER"]);
  console.log("PASS: shared video PAGE classification, future DANCE PAD tag and common template.");
  const read=p=>fs.readFileSync(p,"utf8");
  const list=read("src/components/parari/works/MyWorksList.tsx");
  const create=read("src/app/editor/new/page.tsx"),editor=read("src/app/writing/[id]/page.tsx");
  assert.match(list,/videoOnly\?"\/my\/video-mixer\/new":"\/editor\/new"/);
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
