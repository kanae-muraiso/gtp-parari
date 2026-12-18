// Gallery manager bulk approval uses the real UI and mocks only auth/network.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const {JSDOM}=require("jsdom");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://test.invalid/my/operations/gallery"});
for(const key of ["window","document","Node","HTMLElement","Element","Event","MouseEvent"])global[key]=dom.window[key];
Object.defineProperty(global,"navigator",{value:window.navigator,configurable:true});
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require("react"),{createRoot}=require("react-dom/client"),{act}=React;
const resolve=Module._resolveFilename;Module._resolveFilename=function(n,...args){return resolve.call(this,n.startsWith("@/")?path.join(process.cwd(),"src",n.slice(2)):n,...args)};
const load=Module._load;Module._load=function(n,...args){
  if(n==="@/components/parari/hooks/useParariStaff")return {__esModule:true,default:()=>({isSuperuser:true,loading:false})};
  if(n==="@/components/parari/navigation/MyAreaHeader")return {__esModule:true,default:()=>null};
  if(n==="@/lib/supabaseClient")return {supabase:{auth:{getSession:async()=>({data:{session:{access_token:"test-admin"}}})}}};
  if(n==="@/components/parari/panels/image/stockImageGallery")return {PARARI_STOCK_GALLERY:[]};
  if(n==="next/link")return {__esModule:true,default:({children,href})=>React.createElement("a",{href},children)};
  return load.call(this,n,...args);
};
for(const ext of [".ts",".tsx"])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
const Gallery=require("../src/app/my/operations/gallery/page.tsx").default;
const rows=Array.from({length:8},(_,i)=>({id:"draft"+i,title:"素材"+i,category_slug:"editorial",status:"draft",published_at:null,thumbnail_url:null,tags:[]}));
rows.push({id:"published",title:"公開済み",category_slug:"editorial",status:"published",published_at:"now",thumbnail_url:null,tags:[]},{id:"hidden",title:"非表示",category_slug:"editorial",status:"hidden",published_at:"now",thumbnail_url:null,tags:[]});
let gets=0,active=0,maxActive=0,calls=[],failId="draft2",confirm=true,confirmations=0;
const wait=ms=>new Promise(r=>setTimeout(r,ms));
window.confirm=()=>{confirmations++;return confirm};
global.fetch=async(url,init)=>{
  assert.equal(init.headers.get("Authorization"),"Bearer test-admin");
  if(!init.method){gets++;return Response.json({categories:[{slug:"editorial",labels:{ja:"エディトリアル"}}],assets:rows,keys:[],count:rows.length,page:1,limit:48});}
  const body=JSON.parse(init.body);assert.equal(body.action,"set-status");
  calls.push(body);active++;maxActive=Math.max(maxActive,active);
  await wait(20);active--;
  if(body.id===failId)return Response.json({error:"一時エラー"},{status:500});
  const row=rows.find(r=>r.id===body.id);assert(row);row.status=body.status;return Response.json({ok:true});
};
const root=createRoot(document.querySelector("#root"));
const button=t=>[...document.querySelectorAll("button")].find(e=>e.textContent===t);
const checks=()=>[...document.querySelectorAll('input[type="checkbox"]')];
const click=async(el)=>{assert(el);await act(async()=>{el.click();await wait(1)});};
const until=async(test)=>{const deadline=Date.now()+2000;while(!test()&&Date.now()<deadline)await act(async()=>{await wait(10)});assert(test(),"operation did not finish")};
(async()=>{
 await act(async()=>{root.render(React.createElement(Gallery));await wait(5)});
 await until(()=>checks().length===8);
 assert(button("選択した0点を一括公開").disabled);
 await click(checks()[0]);assert.equal(checks().filter(c=>c.checked).length,1);
 await click(button("選択解除"));assert.equal(checks().filter(c=>c.checked).length,0);
 await click(button("このページの公開待ちを全選択"));assert.equal(checks().filter(c=>c.checked).length,8);
 confirm=false;await click(button("選択した8点を一括公開"));assert.equal(calls.length,0);
 confirm=true;await click(button("選択した8点を一括公開"));
 assert.match(document.body.textContent,/一括公開中/);
 assert(checks().every(c=>c.disabled));
 await until(()=>document.body.textContent.includes("一括公開の処理結果"));
 assert.equal(confirmations,2);assert.equal(calls.length,8);assert.equal(new Set(calls.map(c=>c.id)).size,8);
 assert(calls.every(c=>c.id.startsWith("draft")&&c.status==="published"));
 assert.equal(maxActive,4);assert.equal(gets,2,"one catalog reload for entire batch");
 assert.equal(checks().length,1);assert(checks()[0].checked);
 assert.match(document.body.textContent,/7点の公開成功 · 1点の失敗・結果未確認/);
 failId=null;await click(button("選択した1点を一括公開"));
 await until(()=>checks().length===0);
 assert.equal(calls.length,9);assert.equal(calls.at(-1).id,"draft2");assert.equal(gets,3);
 assert.equal(rows.filter(r=>r.status==="published").length,9);
 assert.equal(rows.find(r=>r.id==="hidden").status,"hidden");
 // Existing individual hidden-asset restore still uses the old action.
 const hiddenCard=[...document.querySelectorAll("article")].find(a=>a.querySelector("p")?.textContent==="非表示");
 await click([...hiddenCard.querySelectorAll("button")].find(b=>b.textContent==="公開"));
 await until(()=>gets===4);
 assert.equal(rows.find(r=>r.id==="hidden").status,"published");
 await act(async()=>root.unmount());dom.window.close();
 console.log("PASS: draft-only bulk selection, confirmation, bounded parallel publishing, one reload, failure/retry and individual publish.");
})().catch(e=>{console.error(e);process.exitCode=1;});
