// 2026-10-07 20:35 JST
// PART: Real React DOM interactions with synthetic geometry and dictionary responses
// React.act is development-only; this isolated test process runs inside a production build.
process.env.NODE_ENV = 'development';
const assert = require('node:assert/strict');
const req = require;
const Module=require("node:module");
const oldLoad=Module._load;
let readerSession=null;
const readerAuthListeners=new Set();
const readerAuth={auth:{getSession:async()=>({data:{session:readerSession},error:null}),onAuthStateChange:listener=>{readerAuthListeners.add(listener);return {data:{subscription:{unsubscribe:()=>readerAuthListeners.delete(listener)}}};}}};
Module._load=function(name,...args){if(name==="server-only")return {};if(name==="@/lib/supabaseClient"&&args[0]?.filename?.endsWith("useEnglishExtension.ts"))return {supabase:readerAuth};return oldLoad.call(this,name,...args);};
require('./test-unified-viewer.cjs');
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const compiledMode=process.argv.includes("--compiled");
const {JSDOM} = require('jsdom');
const dom = new JSDOM('<!doctype html><html><body><div id="root"></div></body></html>', {url:'https://reader.test/',pretendToBeVisual:true});
for (const key of ['window','document','Node','HTMLElement','Element','Image','Event','MouseEvent','KeyboardEvent','MutationObserver']) global[key] = dom.window[key];
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = req('react');
const {createRoot} = req('react-dom/client');
const {ParariViewer} = req('../src/components/parari/viewer-v2/ParariViewer.tsx');
const {buildViewerDocument} = req('../src/components/parari/viewer-v2/buildViewerDocument.ts');
const {readingPositionStorageKey,readingModeStorageKey} = req('../src/components/parari/viewer-v2/readerProgress.ts');
// JSDOM has no layout engine. Geometry is deterministic; visual layout is not claimed.
let width=318;
Object.defineProperty(HTMLElement.prototype,'clientWidth',{get(){return width;}});
Object.defineProperty(HTMLElement.prototype,'scrollHeight',{get(){return Math.ceil((this.textContent.length||1)/(width/9))*32 + this.querySelectorAll('p').length*16;}});
HTMLElement.prototype.getBoundingClientRect = function(){
  const top=this.hasAttribute('data-parari-sheet-pager')?780:this.hasAttribute('data-parari-paged-sheet')?120:this.hasAttribute('data-parari-sheet-id')?120-window.scrollY:48-window.scrollY;
  const height=this.hasAttribute('data-parari-sheet-id')?2000:640;
  return {top,left:0,right:width,bottom:top+height,width,height,x:0,y:top,toJSON(){return this;}};
};
window.scrollTo = ({top})=>{ window.scrollY=top; window.dispatchEvent(new Event('scroll')); };
HTMLElement.prototype.scrollIntoView = function(){window.scrollTo({top:0});};
let fetches=0;
global.fetch=async (url,options)=>{
  assert.equal(url,'/api/english/dictionary');fetches++;
  const {words}=JSON.parse(options.body);assert.ok(words.includes('hello'));
  return {ok:true,json:async()=>({results:{hello:{found:true,matched:'hello',best:{word:'hello',lemma:'hello',pos:'interjection',formType:'base',senseId:'1',meaningJa:'こんにちは',eikenLevel:'3',eikenLevels:['3'],entryKind:'word'}}}})};
};
const text='Hello [[漢字|かんじ]] world.\n\n'+Array.from({length:12},(_,i)=>`Paragraph ${i+1}. Original text retained through pagination.`).join('\n\n');
const sources={
  book:`[BOOK]\ntitle: Test book\ncover: false\ntitlePage: false\ntoc: false\ndefaultReadingMode: scroll\n\n[PAGE] First\n${text}\n\n[PAGE] Last\nLast original body.`,
  page:`[PAGE]\ntitle: Test page\n\n[T]\n${text}\n\n[NOTICE] Important notice`,
  web:`[WEB]\ntitle: Test site\n\n[WEBPAGE]\npageType: top\ntitle: Home\nslug: home\nisHome: true\n\n[T]\n${text}\n[/WEBPAGE]\n\n[WEBPAGE]\npageType: fixed\ntitle: About\nslug: about\n\n[T]\nAbout original body.\n[/WEBPAGE]`,
};
sources.newsletter=`[BOOK]\ntitle: Newsletter fixture\ncover: false\ntitlePage: false\ntoc: false\n\n[PAGE] 第2号\n\n[T]\n${text}\n\n[T]\nLatest issue end marker.\n\n[PAGE] 第1号\n\n[T]\nOld issue end marker.`;
sources.diary=`[BOOK]\ntitle: Diary fixture\ncover: false\ntitlePage: false\ntoc: false\ndiaryMode: personal\nrenderMode: scroll\ndefaultReadingMode: scroll\nphysicalPagination: false\n\n[PAGE] Today\n\n[T]\nToday diary text.\n\n[PAGE] Yesterday\n\n[T]\nYesterday diary text.`;
sources.interactive=[
 "[PAGE] Interaction test","","[ACCORDION:success/warning pstyle.width=75] 開閉テスト","**展開本文**","",
 "[QA:yesno pstyle.width=75]","[Q] YesNo test","[A]","はい","いいえ","[ANS] はい","[GUIDE] 解説1","",
 "[QA:select pstyle.width=90]","[Q] Select test","[A]","*正しい選択","間違った選択","[ANS] 正しい選択","[GUIDE] 解説2","",
 "[QA:order]","[Q] Order test","[A]","first","second","[ANS] first second","",
 "[QA:text]","[Q] Text test","[A] 入力例","[ANS] 模範解答","[GUIDE] 解説4",
 "", "[T]", "最後の本文"
].join("\n");
let root;
async function settle(ms=40){await React.act(async()=>{await new Promise(resolve=>setTimeout(resolve,ms));});}
async function mount(format,pageSlug=null,withEndActions=false){
  if(root)await React.act(async()=>root.unmount());
  root=createRoot(document.getElementById('root'));
  const options={workId:`test-${format}`,pageSlug,publicBasePath:'/author/site'};
  const compiledReader=compiledMode?compileReaderView(sources[format],options.workId,options):null;
  if(compiledMode){
    assert.ok(compiledReader);
    assert.ok(compiledReader.document.book.sheets.every(s=>s.bodySsot===""));
    // Server projection of an explicitly enabled reference BOOK, tested
    // separately end-to-end by test-newsletter-subscriptions.cjs.
    if(format==="newsletter"){
      const book=compiledReader.document.book;
      Object.assign(book,{newsletterMode:true,defaultReadingMode:"paged",physicalPagination:false});
      compiledReader.newsletterReading=Object.fromEntries(book.pageSheets.map((sheet,index)=>[sheet.id,{issueId:`test-issue-${index}`,status:"confirmed"}]));
    }
  }
  await React.act(async()=>root.render(React.createElement(ParariViewer,{...options,content:compiledMode?"":sources[format],compiledReader,...(format==="newsletter"||withEndActions?{endActions:React.createElement("button",null,"Library actions")}: {})})));
  await settle();
}
function findButton(label,scope=document){const b=[...scope.querySelectorAll('button')].find(x=>x.getAttribute('aria-label')===label || x.textContent.trim()===label);assert.ok(b,`Missing ${label}`);return b;}
async function click(label,scope=document){const b=findButton(label,scope);assert.equal(b.disabled,false);await React.act(async()=>b.click());await settle();}
async function settings(){if(!document.querySelector('[aria-label="読書設定"]'))await click('読書設定を開く');}
async function option(group,label){await settings();const g=document.querySelector(`[role="group"][aria-label="${group}"]`);assert.ok(g);await click(label,g);}
async function keyEscape(){await React.act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));}

(async()=>{
 for(const format of ['book','page','web']){
  window.history.replaceState(null,"","/");document.cookie="parari_ui_locale=; Max-Age=0; Path=/";window.localStorage.clear();window.localStorage.setItem("parari:ui-language","ja");window.scrollY=0;width=318;
  await mount(format);
  assert.equal(document.querySelectorAll('[aria-label="読書ツールバー"]').length,1);
  // Verify a real locale change preserves the mounted reader, then restore Japanese for legacy assertions.
  await settings();
  const select=document.querySelector('[aria-label="表示言語"] select, select[aria-label="表示言語"]');assert.ok(select);
  const beforeBody=document.querySelector("main")?.textContent;
  await React.act(async()=>{select.value="ko";select.dispatchEvent(new Event("change",{bubbles:true}));});await settle();
  assert.equal(document.querySelectorAll('[aria-label="읽기 도구 모음"]').length,1);assert.equal(document.querySelector("main")?.textContent,beforeBody);
  await React.act(async()=>{select.value="ja";select.dispatchEvent(new Event("change",{bubbles:true}));});await settle();await keyEscape();
  await click('漢字');assert.ok(document.body.textContent.includes('かんじ'));
  await option('ルビ','非表示');await keyEscape();
  assert.equal([...document.querySelectorAll('button')].some(b=>b.textContent==='漢字'),false);
  await option('ルビ','クリック');
  await option('文字サイズ','大');
  assert.ok(document.querySelector('[data-parari-text-block]').classList.contains('text-lg'));
  await option('書体','文学');
  assert.ok(document.querySelector('[data-parari-text-block]').classList.contains('font-serif'));
  await settings();
  assert.equal(document.querySelector('[role="group"][aria-label="語注"]'),null,"Unconfigured reader must not see dictionary settings");
  const before=fetches;
  await React.act(async()=>{readerSession={user:{user_metadata:{english_authoring_enabled:true}}};readerAuthListeners.forEach(fn=>fn("USER_UPDATED",readerSession));});await settle();
  await option('語注','学習');await keyEscape();assert.ok(fetches>before);
  await click('Hello');assert.ok(document.body.textContent.includes('こんにちは'));
  await settings();await keyEscape();assert.equal(document.querySelector('[aria-label="読書設定"]'),null);
  await settings();await React.act(async()=>document.body.dispatchEvent(new MouseEvent('pointerdown',{bubbles:true})));
  assert.equal(document.querySelector('[aria-label="読書設定"]'),null);
  await settings();
  await React.act(async()=>{readerSession={user:{user_metadata:{english_authoring_enabled:false}}};readerAuthListeners.forEach(fn=>fn("USER_UPDATED",readerSession));});await settle();
  assert.equal(document.querySelector('[role="group"][aria-label="語注"]'),null,"Turning off removes reader tools");
  assert.equal([...document.querySelectorAll('button')].some(b=>b.textContent==='Hello'),false,"Removing opt-in restores plain text");
  readerSession=null;
  await option('表示方法','PAGEスクロール');assert.ok(document.querySelector('[data-parari-sheet-pager]'));
  await option('表示方法','ページめくり');assert.ok(document.querySelector('[data-parari-sheet-pager]'));
  const collected=[];
  for(let i=0;i<30;i++){
    collected.push(document.querySelector('main').textContent);
    if(findButton('次へ').disabled)break;
    await click('次へ');
    if(i===29)throw Error('pagination did not terminate');
  }
  if(format==="book")assert.ok(collected.length>2,"BOOK must actually paginate long text, not merely show one sheet");
  if(format==="web")assert.ok(collected.length>1,"WEB text-only page must actually paginate");
  const all=collected.join(' ');
  for(let i=1;i<=12;i++) assert.equal(all.split(`Paragraph ${i}.`).length-1,1,`${format}: paragraph ${i} preserved exactly once`);
  const last=document.querySelector('main').textContent;
  await mount(format);
  assert.equal(document.querySelector('main').textContent,last,`${format}: restore saved paged position after initial scroll default`);
  const oldCount=Number(document.querySelector('[data-parari-sheet-pager]').textContent.match(/\/ (\d+)/)?.[1] || 1);
  width=624;await React.act(async()=>window.dispatchEvent(new Event('resize')));await settle();
  const newCount=Number(document.querySelector('[data-parari-sheet-pager]').textContent.match(/\/ (\d+)/)?.[1] || 1);
  assert.ok(newCount<=oldCount, `${format}: wider pages repaginate`);
  assert.ok(document.querySelector('main').textContent.includes(format==='book'?'Last original body.':'Paragraph 12.'), `${format}: resize preserves reading sheet/progress`);
  await settings();await click('読書位置をリセット');assert.equal(findButton('前へ').disabled,true);
  await option('表示方法','全文スクロール');assert.equal(document.querySelector('[data-parari-sheet-pager]'),null);
  assert.equal(document.querySelectorAll('[data-parari-text-block]').length>0,true);
  console.log(`PASS interaction: ${format} settings, ruby, dictionary, menu dismissal, modes, complete pagination, restore and reset`);
 }

 // Full-scroll footer spacing must not stack the last sheet, main and
 // library actions padding. JSDOM checks the real renderer's class contract,
 // not computed browser pixel geometry; both widths keep the same gap.
 for(const readerWidth of [318,624]){
  window.localStorage.clear();window.localStorage.setItem("parari:ui-language","ja");width=readerWidth;
  await mount("book",null,true);
  const main=document.querySelector("main");
  const sheets=[...main.querySelectorAll("[data-parari-sheet-id]")];
  assert.equal(sheets.length,2);
  assert.match(sheets[1].textContent,/Last original body\./);
  assert.ok(sheets[0].classList.contains("py-6"),"Between-sheet spacing must remain unchanged");
  for(const node of [main,sheets[1]]){
   assert.ok(node.classList.contains("pt-6"));
   assert.ok(node.classList.contains("pb-0"));
   assert.ok(!node.classList.contains("py-6"));
  }
  const actionContainer=findButton("Library actions").parentElement;
  assert.equal(actionContainer.previousElementSibling,main);
  assert.ok(actionContainer.classList.contains("pt-8"),"Only the 32px action gap remains");
  assert.ok(!actionContainer.classList.contains("py-12"));
  assert.equal(document.querySelector("[data-parari-sheet-pager]"),null);
  // Paged readers retain their original sheet sizing and dedicated end screen.
  for(const mode of ["PAGEスクロール","ページめくり"]){
   await option("表示方法",mode);
   const pager=document.querySelector("[data-parari-sheet-pager]");
   assert.ok(pager?.classList.contains("fixed"));
   assert.ok(document.querySelector("[data-parari-paged-sheet]")?.classList.contains("min-h-[72vh]"));
   assert.ok(!document.body.textContent.includes("Library actions"));
  }
  // The existing final actions screen still works, then returns to the final body.
  for(let i=0;i<30&&!document.body.textContent.includes("Library actions");i++){
   const pager=document.querySelector("[data-parari-sheet-pager]");
   const next=pager.querySelector("button:last-child");
   assert.ok(next&&!next.disabled);
   await React.act(async()=>next.click());await settle();
  }
  assert.ok(document.querySelector("main").textContent.includes("Library actions"));
  await click("前へ",document.querySelector("[data-parari-sheet-pager]"));
  assert.match(document.querySelector("main").textContent,/Last original body\./);
  await option("表示方法","全文スクロール");
  assert.ok(findButton("Library actions").parentElement.classList.contains("pt-8"));
  await mount("book");
  assert.ok(document.querySelector("main").classList.contains("py-6"));
  assert.ok([...document.querySelectorAll("[data-parari-sheet-id]")].every(sheet=>sheet.classList.contains("py-6")));
  assert.ok(!document.body.textContent.includes("Library actions"));
 }
 console.log("PASS: compact full-scroll end actions, unchanged sheet spacing and paged reader at narrow/wide synthetic widths.");
 await mount('web','about');assert.ok(document.body.textContent.includes('About original body.'));assert.ok(document.querySelector('a[href="/author/site"]'));
 assert.equal(document.body.textContent.includes('Paragraph 1.'),false);
 console.log('PASS interaction: WEB page navigation selects the requested body and preserves home links.');
 if(compiledMode){
  window.localStorage.clear();window.localStorage.setItem("parari:ui-language","ja");width=318;
  await mount("newsletter");
  const footer=()=>document.querySelector("[data-parari-sheet-pager]");
  assert.ok(footer());assert.equal(footer().classList.contains("fixed"),false);
  assert.ok(document.querySelector("main").textContent.includes("Latest issue end marker."));
  assert.ok(!document.querySelector("main").textContent.includes("Old issue end marker."));
  assert.match(document.querySelector("main").textContent,/読了確認済み/);
  assert.ok(document.querySelector("main").compareDocumentPosition(footer()) & Node.DOCUMENT_POSITION_FOLLOWING);
  assert.equal(findButton("新しい号へ",footer()).disabled,true);
  assert.equal(findButton("過去の号へ",footer()).disabled,false);
  assert.match(footer().textContent,/1 \/ 2/);
  assert.ok(!document.body.textContent.includes("Library actions"));
  await click("過去の号へ",footer());
  assert.match(document.querySelector("main").textContent,/Old issue end marker/);
  assert.equal(findButton("過去の号へ",footer()).disabled,true);
  assert.match(footer().textContent,/2 \/ 2/);
  assert.ok(document.body.textContent.includes("Library actions"));
  await click("新しい号へ",footer());
  assert.match(document.querySelector("main").textContent,/Latest issue end marker/);
  await click("目次を開く");
  const menu=document.querySelector('[aria-label="作品の目次"]');
  assert.ok(menu);
  const old=[...menu.querySelectorAll("button")].find(b=>b.textContent.includes("第1号"));assert.ok(old);
  await React.act(async()=>old.click());await settle();
  assert.match(document.querySelector("main").textContent,/Old issue end marker/);
  await mount("newsletter");
  assert.match(document.querySelector("main").textContent,/Old issue end marker/);
  assert.ok(!footer().classList.contains("fixed"));
  // The existing reader menu can still explicitly choose a different display mode.
  await option("表示方法","全文スクロール");
  assert.equal(footer(),null);
  assert.match(document.querySelector("main").textContent,/Latest issue end marker/);
  assert.match(document.querySelector("main").textContent,/Old issue end marker/);
  await option("表示方法","ページめくり");assert.ok(footer()?.classList.contains("fixed"));
  await option("表示方法","PAGEスクロール");assert.ok(footer()&&!footer().classList.contains("fixed"));
  // Ordinary DIARY still uses its existing continuous scrolling default.
  await mount("diary");assert.equal(footer(),null);
  assert.match(document.querySelector("main").textContent,/Today diary text/);
  assert.match(document.querySelector("main").textContent,/Yesterday diary text/);
  console.log("PASS: NEWSLETTER whole issue, read confirmation before inline pager, both directions, TOC, restore, existing library actions, unchanged DIARY.");
  await mount("interactive");
  const accordion=[...document.querySelectorAll("button")].find(b=>b.textContent.includes("開閉テスト"));
  assert.ok(accordion);assert.ok(!document.body.textContent.includes("展開本文"));
  await React.act(async()=>accordion.click());assert.ok(document.body.textContent.includes("展開本文"));
  await React.act(async()=>accordion.click());assert.ok(!document.body.textContent.includes("展開本文"));
  const qa=[...document.querySelectorAll("section")].filter(s=>["rounded-2xl","border","border-neutral-200","bg-white","p-4","shadow-sm"].every(name=>s.classList.contains(name)));
  assert.equal(qa.length,4);
  async function choose(scope,label){const button=[...scope.querySelectorAll("button")].find(b=>b.textContent.trim().endsWith(label));assert.ok(button,label);await React.act(async()=>button.click());}
  await choose(qa[0],"いいえ");await click("答え合わせ",qa[0]);assert.ok(qa[0].textContent.includes("不正解です"));
  await choose(qa[0],"はい");await click("答え合わせ",qa[0]);assert.ok(qa[0].textContent.includes("正解です"));
  await choose(qa[1],"正しい選択");await click("答え合わせ",qa[1]);assert.ok(qa[1].textContent.includes("正解です"));
  await click("first",qa[2]);await click("second",qa[2]);await click("答え合わせ",qa[2]);assert.ok(qa[2].textContent.includes("正解です"));
  await click("やり直す",qa[2]);assert.ok(!qa[2].textContent.includes("正解です"));
  assert.equal(qa[3].querySelector("textarea").placeholder,"入力例");
  await click("答え合わせ",qa[3]);assert.ok(qa[3].textContent.includes("自動判定できません"));
  assert.ok(qa[3].textContent.includes("模範解答"));assert.ok(qa[3].textContent.includes("解説4"));
  console.log("PASS: compiled public accordion open/close and all four QA interactions");
 }
 await React.act(async()=>root.unmount());root=null;
 dom.window.close();
})().catch(async e=>{console.error(e);if(root)await React.act(async()=>root.unmount());dom.window.close();process.exitCode=1;});
