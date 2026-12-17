// Phase 2: actual public API projection and existing IMAGE/COVER picker, SSOT, reader, EPUB.
// React.act is development-only; Vercel runs regression tests with NODE_ENV=production.
process.env.NODE_ENV="development";
const path=require("node:path"),fs=require("node:fs"),Module=require("node:module"),assert=require("node:assert/strict");
const root=process.cwd(),req=Module.createRequire(root+"/package.json");
const {JSDOM}=req("jsdom"),ts=req("typescript");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://editor.test/writing/test?lang=ja",pretendToBeVisual:true});
for(const key of ["window","document","Node","Text","HTMLElement","Element","Event","MouseEvent","KeyboardEvent","MutationObserver","NodeFilter","DOMParser","Range","InputEvent"])global[key]=dom.window[key];
global.self=window;Object.defineProperty(global,"navigator",{value:window.navigator,configurable:true});global.getComputedStyle=window.getComputedStyle;global.IS_REACT_ACT_ENVIRONMENT=true;
global.requestAnimationFrame=window.requestAnimationFrame.bind(window);global.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
global.ResizeObserver=class{observe(){}disconnect(){}};window.ResizeObserver=global.ResizeObserver;window.scrollTo=()=>{};
const rect=()=>({x:0,y:0,left:0,top:0,right:400,bottom:40,width:400,height:40});Range.prototype.getBoundingClientRect=rect;Range.prototype.getClientRects=()=>[rect()];HTMLElement.prototype.getBoundingClientRect=rect;
global.CSS={highlights:new Map(),escape:v=>v};window.Highlight=class{};
const user={id:"test",user_metadata:{}},client={auth:{getSession:async()=>({data:{session:{user,access_token:"test"}},error:null}),getUser:async()=>({data:{user}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})},from(){const q={select:()=>q,eq:()=>q,maybeSingle:async()=>({data:null,error:null})};return q;}};
const categorySeeds=[["retro-poster","レトロポスター","Retro posters"],["blue-line-art","青い線画","Blue line art"],["editorial","エディトリアル","Editorial"],["flat-pop","フラット＆ポップ","Flat & pop"],["world-travel","世界の旅","World travel"],["spring","春の風景","Spring scenery"],["unpublished","未公開分類","Unpublished category"]].map(([slug,ja,en],index)=>({slug,labels:{ja,en},sort_order:(index+1)*10}));
const origin="https://test-project.supabase.co/storage/v1/object/public/parari-gallery-public/";
const uid=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const makeAsset=(n,slug,status="published")=>({id:uid(n),category_slug:slug,status,title:"素材 "+n,source:"PARARI original",license:"PARARI作品内利用可",sha256:"private",created_by:"private",tags:["private"]});
const assets=[makeAsset(100,"retro-poster"),...Array.from({length:27},(_,i)=>makeAsset(i+1,"spring")),makeAsset(101,"spring","hidden"),makeAsset(102,"spring","draft"),makeAsset(103,"unpublished","draft")];
const queries=[];
let failCatalog=false;
const db={from(table){
  const q={table,selected:"",filters:[],range:null,nestedLimit:false,sorts:[]};
  function execute(){
    queries.push(q);
    if(failCatalog)return {data:null,error:{message:"temporary"}};
    if(table==="parari_gallery_categories"){
      let rows=categorySeeds;
      const list=q.filters.find(f=>f[0]==="in");if(list)rows=rows.filter(r=>list[2].includes(r.slug));
      if(q.selected.includes("!inner")){
        assert(q.filters.some(f=>f[1]==="parari_gallery_assets.status"&&f[2]==="published"));
        assert.equal(q.nestedLimit,true);
        rows=rows.filter(r=>assets.some(a=>a.category_slug===r.slug&&a.status==="published"));
        return {data:rows.map(r=>({...r,parari_gallery_assets:[{id:"not exposed"}]})),error:null};
      }
      return {data:rows,error:null};
    }
    assert.equal(table,"parari_gallery_assets");
    assert(q.filters.some(f=>f[1]==="status"&&f[2]==="published"));
    assert.equal(q.selected,"id,title,source,license");
    const rows=assets.filter(r=>q.filters.every(f=>r[f[1]]===f[2])).sort((a,b)=>b.id.localeCompare(a.id)).slice(q.range[0],q.range[1]+1);
    return {data:rows,error:null};
  }
  const chain={select:fields=>{q.selected=fields;return chain},in:(k,v)=>{q.filters.push(["in",k,v]);return chain},eq:(k,v)=>{q.filters.push(["eq",k,v]);return chain},order:(...args)=>{q.sorts.push(args);return chain},limit:(n,opt)=>{q.nestedLimit=n===1&&opt.referencedTable==="parari_gallery_assets";return chain},range:(a,b)=>{q.range=[a,b];return chain},then:(yes,no)=>Promise.resolve(execute()).then(yes,no)};
  return chain;
},storage:{from(bucket){assert.equal(bucket,"parari-gallery-public");return {getPublicUrl:p=>({data:{publicUrl:origin+p}})};}}};
const resolve=Module._resolveFilename;Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith("@/")?path.join(root,"src",name.slice(2)):name,...args)};
const load=Module._load;Module._load=function(name,...args){if(name==="@/lib/supabaseClient")return{supabase:client};if(name==="@/lib/billing/supabaseAdmin")return{supabaseAdmin:db};if(name==="server-only")return {};return load.call(this,name,...args)};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const React=req("react"),{createRoot}=req("react-dom/client"),{act}=React;
const {PagePanelComposer}=req("./src/components/parari/mvp/PagePanelComposer.tsx");
const {parseBlocks}=req("./src/lib/parari/ssot-v2/parseBlocks.ts");
const {parseImagePanel}=req("./src/components/parari/panels/image/parseImagePanel.ts");
const {parseCoverPanel,createCoverPanel}=req("./src/components/parari/panels/cover/coverSsot.ts");
const {PARARI_STOCK_GALLERY}=req("./src/components/parari/panels/image/stockImageGallery.ts");
const {compileReaderView}=req("./src/lib/parari/reader/compileReaderView.ts");
const route=req("./src/app/api/gallery/catalog/route.ts");
const catalogCalls=[];
global.fetch=async(input,init={})=>{
  const url=String(input);
  if(url.startsWith("/api/gallery/catalog")){
    catalogCalls.push(url);
    if(init.signal?.aborted)throw new Error("aborted");
    return route.GET(new Request("https://editor.test"+url));
  }
  return new Response(null,{status:404});
};
const start="[PAGE] Gallery test\ntitle: Gallery test\n\n[T]\nOriginal body\n\n[IMAGE]\nurl: \ncaption: Original caption\n\n"+createCoverPanel();
let persisted=start;
function Page(){const [source,setSource]=React.useState(persisted);return React.createElement(PagePanelComposer,{value:source,focusWriting:true,onChange:raw=>{persisted=raw;setSource(raw);}})}
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function click(e){assert.ok(e,"missing button");await act(async()=>{e.dispatchEvent(new MouseEvent("click",{bubbles:true}));await wait(30);});}
function button(text,scope=document){return [...scope.querySelectorAll("button")].find(x=>x.textContent.trim()===text)}
function card(name){const label=[...document.querySelectorAll("[data-focus-panel-name]")].find(e=>e.textContent===name);assert.ok(label,name);return label.closest("[data-design-panel-boundary]")}

async function openGallery(scope){
 const before=catalogCalls.length;
 const open=[...scope.querySelectorAll("button")].find(b=>["＋ 画像を選ぶ","画像を変更"].includes(b.textContent.trim()));
 await click(open);
 const dialog=document.querySelector('[role="dialog"]');
 assert.ok(dialog);
 assert.match(dialog.textContent,/新しくアップロード/);
 assert.match(dialog.textContent,/マイ画像から選ぶ/);
 assert.equal(catalogCalls.length,before,"no additional catalog fetch while choosing upload method");
 await click([...dialog.querySelectorAll("button")].find(b=>b.textContent.includes("ギャラリーから選ぶ")));
 await act(async()=>await wait(80));
 return dialog;
}
function galleryGrid(dialog){return dialog.querySelector("[data-stock-gallery-grid]");}
function cat(dialog,name){return button(name,dialog.querySelector('[aria-label="ギャラリーの分類"]'));}
const routeGet=(params="")=>route.GET(new Request("https://editor.test/api/gallery/catalog"+params));
(async()=>{
 const bad=await routeGet("?category=bad%2Fcat");assert.equal(bad.status,400);
 assert.equal((await routeGet("?page=2")).status,400);
 assert.equal((await routeGet("?category=spring&page=0")).status,400);
 const categoryResponse=await routeGet();assert.equal(categoryResponse.status,200);assert.equal(categoryResponse.headers.get("Cache-Control"),"no-store");
 const categories=(await categoryResponse.json()).categories;
 assert.deepEqual(categories.map(c=>c.slug),["retro-poster","blue-line-art","editorial","flat-pop","world-travel","spring"]);
 assert(!JSON.stringify(categories).includes("parari_gallery_assets"));
 const body1=await(await routeGet("?category=spring&page=1")).json();
 assert.equal(body1.assets.length,24);assert.equal(body1.nextPage,2);
 const body2=await(await routeGet("?category=spring&page=2")).json();
 assert.equal(body2.assets.length,3);assert.equal(body2.nextPage,null);
 assert.equal(new Set([...body1.assets,...body2.assets].map(x=>x.id)).size,27);
 assert(![...body1.assets,...body2.assets].some(x=>[uid(101),uid(102)].includes(x.id)));
 for(const row of body1.assets){assert.deepEqual(Object.keys(row).sort(),["id","license","source","src","thumbnail_url","title"]);assert.equal(row.src,origin+row.id+"/image.webp");assert.equal(row.thumbnail_url,origin+row.id+"/thumb.webp");}
 assert.equal((await(await routeGet("?category=unpublished&page=1")).json()).assets.length,0);
 failCatalog=true;assert.equal((await routeGet()).status,503);failCatalog=false;
 // Real composer and both current panel editors. Bundled entries survive and live tiles
 // save the full immutable image URL rather than the thumbnail or catalog identifier.
 let rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>{rootReact.render(React.createElement(Page));await wait(50)});
 await click(document.querySelector('[data-focus-panel-mode="edit"]'));
 assert.equal(catalogCalls.length,0,"no fetch on composer/editor mount");
 let dialog=await openGallery(card("IMAGE"));
 assert.equal(dialog.querySelector('[aria-label="ギャラリーの分類"]').querySelectorAll("button").length,6);
 assert.equal(galleryGrid(dialog).querySelectorAll("button").length,17);
 assert.ok(galleryGrid(dialog).querySelector('img[src="'+PARARI_STOCK_GALLERY[0].images[0].src+'"]'));
 const live=button("素材 100",galleryGrid(dialog));assert.ok(live);assert.equal(live.querySelector("img").getAttribute("src"),origin+uid(100)+"/thumb.webp");
 await click(live);
 const image=origin+uid(100)+"/image.webp";
 // IMAGE commits through PagePanelComposer's locked mutation, which waits for
 // a paint and a timer. A fixed 30 ms after clicking is not a save barrier.
 const readSavedImage=()=>{
   const block=parseBlocks(persisted).find(b=>b.tag==="IMAGE");
   return block?parseImagePanel(block.raw,block).url:null;
 };
 const deadline=performance.now()+5000;
 while(readSavedImage()!==image&&performance.now()<deadline){
   await act(async()=>await wait(20));
 }
 let blocks=parseBlocks(persisted),imgBlock=blocks.find(b=>b.tag==="IMAGE");
 assert.equal(parseImagePanel(imgBlock.raw,imgBlock).url,image);
 assert.equal(parseImagePanel(imgBlock.raw,imgBlock).caption,"Original caption");
 // Existing canvas dialogs receive the full public source URL, not the thumbnail.
 // This mocked decoder verifies the wiring; real Storage CORS must still be checked in preview.
 const sources=[],OriginalImage=global.Image;
 global.Image=class{set src(url){sources.push([url,this.crossOrigin]);}};
 await click(button("トリミング",card("IMAGE")));
 assert.deepEqual(sources.at(-1),[image,"anonymous"]);
 await click(button("閉じる",document.querySelector('[aria-label="画像のトリミング"]')));
 await click(button("文字入れ",card("IMAGE")));
 assert.deepEqual(sources.at(-1),[image,"anonymous"]);
 await click(button("閉じる",document.querySelector('[aria-label="画像に文字を入れる"]')));
 global.Image=OriginalImage;
 const coverCard=card("COVER"),details=[...coverCard.querySelectorAll("details")].find(d=>d.querySelector("summary")?.textContent==="表紙画像");assert.ok(details);details.open=true;
 dialog=await openGallery(details);await click(cat(dialog,"春の風景"));await act(async()=>await wait(80));
 assert.equal(galleryGrid(dialog).querySelectorAll("button").length,24);
 await click(button("さらに表示",dialog));await act(async()=>await wait(80));assert.equal(galleryGrid(dialog).querySelectorAll("button").length,27);
 assert(!button("素材 101",dialog));assert(!button("素材 102",dialog));
 const cover=origin+uid(1)+"/image.webp";
 await click(button("素材 1",galleryGrid(dialog)));
 blocks=parseBlocks(persisted);
 assert.equal(parseCoverPanel(blocks.find(b=>b.tag==="COVER").raw).coverImage,cover);
 assert.match(persisted,/Original body/);assert(!persisted.includes("/thumb.webp"));
 // Hidden item no longer selectable but all saved URLs survive.
 assets.find(a=>a.id===uid(100)).status="hidden";
 dialog=await openGallery(card("IMAGE"));assert.equal(galleryGrid(dialog).querySelectorAll("button").length,16);assert(!button("素材 100",dialog));await click(button("閉じる",dialog));
 // Catalog outage: legacy 5 categories and all originals remain functional.
 failCatalog=true;dialog=await openGallery(card("IMAGE"));
 assert.equal(dialog.querySelector('[aria-label="ギャラリーの分類"]').querySelectorAll("button").length,5);
 assert.equal(galleryGrid(dialog).querySelectorAll("button").length,16);assert.ok(button("再読み込み",dialog));
 failCatalog=false;await click(button("再読み込み",dialog));await act(async()=>await wait(80));assert.ok(cat(dialog,"春の風景"));await click(button("閉じる",dialog));
 await act(async()=>rootReact.unmount());
 rootReact=createRoot(document.querySelector("#root"));
 await act(async()=>{rootReact.render(React.createElement(Page));await wait(50)});
 assert.ok(document.querySelector('img[src="'+image+'"]'),"IMAGE after reopening even hidden");
 assert.ok(document.querySelector('img[src="'+cover+'"]'),"COVER after reopening");
 const reader=compileReaderView(persisted,"test");assert.ok(reader);
 const projection=reader.blocksBySheetId["reader-page-1"];
 assert.equal(projection.find(b=>b.kind==="image").src,image);
 assert.equal(projection.find(b=>b.tag==="COVER").data.coverImage,cover);
 await act(async()=>rootReact.unmount());dom.window.close();
 // Export uses actual existing EPUB URL fetch and archive packaging, no new serializer.
 const sharp=req("sharp"),JSZip=req("jszip"),{buildEpub}=req("./src/lib/parari/epub/buildEpub.ts");
 const bytes=await sharp({create:{width:12,height:12,channels:3,background:"#445566"}}).webp().toBuffer();
 global.fetch=async url=>{assert([image,cover].includes(String(url)));return new Response(bytes,{headers:{"Content-Type":"image/webp"}});};
 const exported=await buildEpub({title:"Gallery",subtitle:"",author:"Test",coverImageUrl:cover,includeCover:true,includeTitlePage:false,includeToc:false,items:[{id:"p1",kind:"page",title:"Test",subtitle:"",showTitle:true,showInToc:false,blocks:[{type:"image",url:image,caption:"Original caption"}]}]});
 assert.deepEqual(exported.warnings,[]);
 const zip=await JSZip.loadAsync(await exported.blob.arrayBuffer());assert.equal(Object.keys(zip.files).filter(k=>k.endsWith(".webp")).length,2);
 console.log("PASS: public-only catalog, pagination, no eager editor requests, bundled + live categories, both pickers save full URL, crop/text source, hidden URL persistence, outage fallback/retry, reader and EPUB archive.");
})().catch(e=>{console.error(e);process.exitCode=1;dom.window.close()});
