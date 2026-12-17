// scripts/test-book-page-limits.cjs
// 2026-10-31 JST — PART: Real API limits, Unicode, reference accounting and draft recovery.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
process.env.NEXT_PUBLIC_SUPABASE_URL='https://example.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY='test-only';
const React=require('react');
const root=path.resolve(__dirname,'..');
const resolve=Module._resolveFilename;
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(root,'src',name.slice(2)):name,...args)};
for(const ext of ['.ts','.tsx'])require.extensions[ext]=(m,f)=>m._compile(ts.transpileModule(fs.readFileSync(f,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,f);
let rows=[],plan='free',monitor=false,valid=true,dbError=false,nextId=0;
const row=(id,content,extra={})=>({id,owner:'owner',title:id,content,is_deleted:false,visibility:'unlisted',is_public:false,revision:1,stable_slug:id,...extra});
const page=(text='a')=>'[PAGE]\ntitle: Test\n\n[T]\n'+text;
const book=(ids=[])=>'[BOOK]\ntitle: Book\n\n'+ids.map(id=>`[PAGE_REF id=${id}]`).join('\n');
const db={auth:{getUser:async token=>({data:{user:valid&&token==='valid'?{id:'owner'}:null},error:null})},from(table){
 let data=table==='profiles'?[{user_id:'owner',is_monitor:monitor,username:'tester'}]:rows;
 let options={},payload=null,insert=false;
 const result=()=>{
  if(dbError)return {data:null,error:{message:'failure'}};
  if(insert){const r=row('new-'+(++nextId),payload.content,payload);rows.push(r);data=[r];}
  else if(payload){for(const r of data)Object.assign(r,payload,{revision:r.revision+1});}
  return {data:options.head?null:data,count:data.length,error:null};
 };
 const q={select(_s,o){options=o??{};return q},eq(k,v){data=data.filter(r=>r[k]===v);return q},neq(k,v){data=data.filter(r=>r[k]!==v);return q},in(k,vs){data=data.filter(r=>vs.includes(r[k]));return q},
 or(s){if(s.includes('is_deleted'))data=data.filter(r=>!r.is_deleted);else if(s.includes('visibility'))data=data.filter(r=>r.visibility==='public'||r.is_public);return q},
 order(){return q},range(a,b){data=data.slice(a,b+1);return q},limit(n){data=data.slice(0,n);return q},insert(p){payload=p;insert=true;return q},update(p){payload=p;return q},
 maybeSingle:async()=>{const r=result();return {...r,data:r.data?.[0]??null}},single:async()=>{const r=result();return {...r,data:r.data?.[0]??null}},then(a,b){return Promise.resolve(result()).then(a,b)}};return q;
}};
const origLoad=Module._load;
Module._load=function(name,parent,isMain){if(name==='server-only')return {};if(name==='@/lib/supabaseClient')return {supabase:{auth:{getSession:async()=>({data:{session:null}})}}};if(name==='@/lib/billing/supabaseAdmin')return {supabaseAdmin:db};if(name==='@/lib/billing/supabaseBilling')return {getUserBillingByUserId:async()=>({plan,billing_status:'active'})};return origLoad.call(this,name,parent,isMain)};
const {PLAN_ENTITLEMENTS:L}=require('../src/lib/billing/plan.ts');
const {pageLengths,contentIssues,workUsage,characterGrowthIssue}=require('../src/lib/parari/limits/workLimits.ts');
const create=require('../src/app/api/works/create/route.ts').POST;
const update=require('../src/app/api/works/update/route.ts').POST;
const visibility=require('../src/app/api/works/visibility/route.ts').POST;
const req=body=>new Request('https://test/api',{method:'POST',headers:{Authorization:'Bearer valid','Content-Type':'application/json'},body:JSON.stringify(body)});
const make=(content,extra={})=>create(req({stableSlug:'new-work',template:{kind:content.startsWith('[BOOK]')?'book':'page',initialTitle:'Test',ssot:content},...extra}));
const save=(id,content)=>update(req({workId:id,title:'Test',content,expectedRevision:1}));
function reset(data=[]){rows=structuredClone(data);plan='free';monitor=false;valid=true;dbError=false;}
async function main(){
 assert.equal(L.free.bookLimit,3);assert.equal(L.free.pageLimitPerWork,20);assert.equal(L.plus.charactersPerPage,50000);
 assert.equal(pageLengths(page('あ😀 b\n文'))[0],4);
 assert.equal(pageLengths(page('a'.repeat(20000)))[0],20000);
 assert.equal(contentIssues(page('a'.repeat(20001)),L.free).length,1);
 assert.equal(characterGrowthIssue(page('a'.repeat(25000)),page('a'.repeat(24000)),L.free),null);
 const works=[...Array.from({length:20},(_,i)=>row('p'+i,page())),row('b',book(Array.from({length:20},(_,i)=>'p'+i)))];
 assert.deepEqual(workUsage(works),{bookCount:1,standaloneCount:0,pageCount:20,publishedCount:0});
 reset([row('b1',book()),row('b2',book()),row('b3',book())]);
 assert.equal((await make(book())).status,403);assert.equal(rows.length,3,'fourth BOOK not inserted');
 reset(works);assert.equal((await make(book())).status,200,'contained PAGEs do not consume standalone allowance');
 reset(Array.from({length:10},(_,i)=>row('p'+i,page())));
 assert.equal((await make(page())).status,403);
 assert.equal((await make(page(),{sourcePageId:'p0'})).status,200,'structural derived PAGE is allowed');
 assert.equal((await make(page(),{parentBookId:'foreign'})).status,403);
 reset();assert.equal((await make(page('a'.repeat(20001)))).status,403);
 plan='plus';assert.equal((await make(page('a'.repeat(50000)))).status,200);assert.equal((await make(page('a'.repeat(50001)))).status,403);
 reset([row('p',page('a'.repeat(20000)))]);const original=rows[0].content;
 assert.equal((await save('p',page('a'.repeat(20001)))).status,403);assert.equal(rows[0].content,original,'rejected write leaves original intact');
 reset([row('p',page('a'.repeat(25000)))]);assert.equal((await save('p',page('a'.repeat(24000)))).status,200,'existing oversized manuscripts can shrink');
 reset([row('b',book(Array.from({length:20},(_,i)=>'p'+i)))]);const old=rows[0].content;
 assert.equal((await save('b',book(Array.from({length:21},(_,i)=>'p'+i)))).status,403);assert.equal(rows[0].content,old,'oversized split leaves BOOK intact');
 reset([row('p',page('a'.repeat(20001)))]);assert.equal((await visibility(req({workId:'p',visibility:'public'}))).status,403);
 reset([row('p',page('a'.repeat(20001))),row('b',book(['p']))]);assert.equal((await visibility(req({workId:'b',visibility:'public'}))).status,403,'referenced PAGE length checked at publication');
 reset(works);monitor=true;assert.equal((await make(page('a'.repeat(50001)))).status,200);
 reset();valid=false;assert.equal((await make(book())).status,401);
 reset();dbError=true;assert.equal((await make(book())).status,500);
 // Owner-only usage endpoint must never serialize source content.
 reset(works);const limits=require('../src/app/api/works/limits/route.ts').GET;
 const usageResponse=await limits(new Request('https://test/api',{headers:{Authorization:'Bearer valid'}}));
 const usage=await usageResponse.json();assert.equal(usage.usage.bookCount,1);assert.ok(!JSON.stringify(usage).includes('[PAGE]'));
 assert.equal((await limits(new Request('https://test/api'))).status,401);
 // NEWSLETTER uses the normal create and update routes. A draft is private
 // and absent from PAGE_REF until a revision-checked BOOK save publishes it.
 const {newsletterBookHeader,isNewsletterBook,isNewsletterDraft,makeNewsletterDraft,nextNewsletterIssueNumber,stampNewsletterIssue,publishedNewsletterBook,newsletterBookCoverImage,newsletterUsesLatestCover,readNewsletterBookSchedule,readNewsletterIssueSchedule,writeNewsletterIssueSchedule}=require('../src/lib/parari/newsletter/issues.ts');
 const {parseBookPageRefs,parseBookSettings}=require('../src/lib/parari/book/pageRefs.ts');
 const {createCoverPanel,parseCoverPanel}=require('../src/components/parari/panels/cover/coverSsot.ts');
 const {parseBlocks}=require('../src/lib/parari/ssot-v2/parseBlocks.ts');
 const {compileAuthorizedWork}=require('../src/lib/parari/reader/compileAuthorizedWork.ts');
 // The existing EXTENSION creates an ordinary, private reference BOOK first.
 const {makeNewsletterBookTemplate,makeNewsletterTemplate}=require('../src/lib/parari/templates/newsletterTemplate.ts');
 reset();const extensionBook=makeNewsletterBookTemplate('ja');
 const extensionCreated=await make(extensionBook.ssot,{template:{...extensionBook,privateWork:true}});
 assert.equal(extensionCreated.status,200);const extensionBookId=(await extensionCreated.json()).id;
 const extensionRow=rows.find(r=>r.id===extensionBookId);assert.equal(extensionRow.visibility,'private');assert.equal(extensionRow.is_public,false);
 assert.ok(isNewsletterBook(extensionRow.content));assert.deepEqual(parseBookPageRefs(extensionRow.content),[]);
 const firstDraft=makeNewsletterDraft(page('first issue'),extensionBookId,nextNewsletterIssueNumber([]));
 const firstCreated=await make(firstDraft,{parentBookId:extensionBookId,stableSlug:'first-newsletter-issue',template:{kind:'page',initialTitle:'第1号',ssot:firstDraft,privateWork:true}});
 assert.equal(firstCreated.status,200);const firstId=(await firstCreated.json()).id;
 assert.ok(isNewsletterDraft(rows.find(r=>r.id===firstId),extensionBookId,new Set()));assert.deepEqual(parseBookPageRefs(extensionRow.content),[]);
 // HTML mail retains the exact prior PAGE template and private creation API.
 const emailTemplate=makeNewsletterTemplate('ja');const emailCreated=await make(emailTemplate.ssot,{stableSlug:'html-email-page',template:{...emailTemplate,privateWork:true}});
 assert.equal(emailCreated.status,200);
 const emailId=(await emailCreated.json()).id;assert.equal(rows.find(r=>r.id===emailId).content,emailTemplate.ssot);assert.equal(rows.find(r=>r.id===emailId).visibility,'private');
 const cover=(n,image)=>createCoverPanel().replace('issue: ','issue: 第'+n+'号').replace('date: ','date: 2026-12-01').replace('coverImage: ','coverImage: '+image).replace('[COVER:01]','[COVER:01 pstyle.width=default]');
 const first=page('first issue')+'\n\n'+cover(1,'https://example.com/one.jpg')+'\n\n[T audience=subscriber]\nprivate-text';
 const second=page('second issue')+'\n\n'+cover(5,'https://example.com/five.jpg');
 const regular=book(['five','one']).replace('title: Book','title: Book\ncoverImage: https://example.com/five.jpg\ncover: true\ntitlePage: true\ntoc: true');
 assert.equal(isNewsletterBook(regular),false);
 const converted=newsletterBookHeader(regular);
 assert.equal(isNewsletterBook(converted),true);assert.deepEqual(parseBookPageRefs(converted).map(r=>r.id),['five','one']);
 assert.equal(parseBookSettings(converted).cover,true);assert.equal(parseBookSettings(converted).titlePage,true);assert.equal(parseBookSettings(converted).toc,true);
 // New NEWSLETTER defaults come from the ordinary BOOK template, not every save.
 const nl=newsletterBookHeader(converted.replace('cover: true','cover: false').replace('titlePage: true','titlePage: false').replace('title: Book','title: Book\npublisher: Book Publisher\nlatestCover: true'));
 assert.equal(parseBookSettings(nl).cover,false);assert.equal(parseBookSettings(nl).titlePage,false);assert.equal(parseBookSettings(nl).toc,true);
 const noToc=newsletterBookHeader(nl.replace('toc: true','toc: false'));
 assert.equal(parseBookSettings(noToc).toc,false);
 assert.match(noToc,/^publisher: Book Publisher$/m);assert.match(noToc,/^latestCover: true$/m);
 const blank=makeNewsletterDraft(page('blank issue'),'nl',6,undefined,nl);
 assert.match(blank,/^publisher: Book Publisher$/m);
 const inherited=makeNewsletterDraft(first.replace('publisher: ','publisher: Original Publisher'),'nl',6,'one',nl);
 assert.match(inherited,/^publisher: Book Publisher$/m);assert.doesNotMatch(inherited,/^publisher: Original Publisher$/m);
 const stillOriginal=makeNewsletterDraft(first.replace('publisher: ','publisher: Original Publisher'),'nl',6,'one',nl.replace('publisher: Book Publisher','publisher:'));
 assert.match(stillOriginal,/^publisher: Original Publisher$/m);
 reset([row('nl',nl,{visibility:'public',is_public:true}),row('five',second),row('one',first)]);
 const bookRow=rows[0],bookBefore=bookRow.content;
 const newNumber=nextNewsletterIssueNumber([rows[1],rows[2]]);assert.equal(newNumber,6);
 const draftContent=makeNewsletterDraft(first,'nl',newNumber,'one',nl);
 assert.match(draftContent,/第6号/);assert.match(draftContent,/originPageId: one/);assert.match(draftContent,/originBookId: nl/);assert.match(draftContent,/pstyle.width=default/);assert.match(draftContent,/audience=subscriber/);assert.match(draftContent,/first issue/);assert.doesNotMatch(draftContent,/2026-12-01/);
 const made=await make(draftContent,{parentBookId:'nl',stableSlug:'newsletter-draft',template:{kind:'page',initialTitle:'第6号',ssot:draftContent,privateWork:true}});assert.equal(made.status,200);const newId=(await made.json()).id;
 const newPage=rows.find(r=>r.id===newId);assert.equal(newPage.visibility,'private');assert.ok(isNewsletterDraft(newPage,'nl',new Set(['five','one'])));assert.equal(bookRow.content,bookBefore);
 // Simulated reload reconstructs the same private draft without any local state.
 assert.ok(isNewsletterDraft(structuredClone(newPage),'nl',new Set(['five','one'])));assert.equal(isNewsletterDraft(newPage,'other',new Set()),false);
 let read=await compileAuthorizedWork(bookRow,null);assert.equal(read.error,false);assert.equal(read.reader.document.book.sheets[0].kind,'toc');assert.equal(read.reader.document.book.pageSheets.length,2);assert.doesNotMatch(JSON.stringify(read.reader),/第6号|private-text/);
 let stamped=stampNewsletterIssue(writeNewsletterIssueSchedule(draftContent,'manual').replace('publisher: Book Publisher','publisher: Issue Publisher'),6,'2026-12-16').replace('https://example.com/one.jpg','https://example.com/six.jpg').replace('first issue','sixth issue');
 assert.equal((await save(newId,stamped)).status,200);assert.equal(newPage.visibility,'private');assert.equal(bookRow.content,bookBefore);assert.equal(readNewsletterIssueSchedule(newPage.content).mode,'manual');
 const galleryPublished=publishedNewsletterBook(bookBefore,{...newPage,content:newPage.content.replace('https://example.com/six.jpg','/newsletter/retro/1.webp')});
 assert.equal(parseBookSettings(galleryPublished).coverImage,'https://www.parari.app/newsletter/retro/1.webp');
 const fixedCoverBook=bookBefore.replace('latestCover: true','latestCover: false');
 const fixedPublished=publishedNewsletterBook(fixedCoverBook,newPage);
 assert.equal(newsletterUsesLatestCover(bookBefore),true);assert.equal(newsletterUsesLatestCover(fixedCoverBook),false);
 assert.equal(newsletterBookCoverImage(fixedPublished),'https://example.com/five.jpg');
 assert.deepEqual(parseBookPageRefs(fixedPublished).map(r=>r.id),[newId,'five','one']);
 assert.match(fixedPublished,/^latestCover: false$/m);
 assert.equal(parseBookSettings(fixedPublished).toc,true);
 const published=publishedNewsletterBook(bookBefore,newPage);
 assert.equal(parseBookSettings(published).cover,false);assert.equal(parseBookSettings(published).titlePage,false);assert.equal(parseBookSettings(published).toc,true);
 assert.match(published,/^publisher: Book Publisher$/m);assert.match(stamped,/^publisher: Issue Publisher$/m);
 const publish=(content=published,revision=newPage.revision)=>update(req({workId:'nl',title:'Book',content,expectedRevision:bookRow.revision,publishIssue:{issueId:newId,issueRevision:revision}}));
 assert.equal((await publish(published,newPage.revision-1)).status,409);assert.equal(bookRow.content,bookBefore);
 assert.equal((await publish(published.replace('six.jpg','wrong.jpg'))).status,409);assert.equal(bookRow.content,bookBefore);
 assert.equal((await publish()).status,200);assert.deepEqual(parseBookPageRefs(bookRow.content).map(r=>r.id),[newId,'five','one']);assert.equal(parseBookSettings(bookRow.content).coverImage,'https://example.com/six.jpg');
 assert.equal(newPage.visibility,'private');assert.equal(isNewsletterDraft(newPage,'nl',new Set(parseBookPageRefs(bookRow.content).map(r=>r.id))),false);
 read=await compileAuthorizedWork(bookRow,null);assert.equal(read.error,false);assert.equal(read.reader.document.book.pageSheets.length,3);assert.equal(read.reader.document.book.sheets[0].kind,'toc');
 const firstSheet=read.reader.document.book.pageSheets[0];const compiledCover=read.reader.blocksBySheetId[firstSheet.id].find(b=>b.tag==='COVER');assert.equal(compiledCover.data.issue,'第6号');assert.equal(compiledCover.data.publisher,'Issue Publisher');assert.equal(compiledCover.data.date,'2026-12-16');assert.equal(compiledCover.data.coverImage,'https://example.com/six.jpg');assert.doesNotMatch(JSON.stringify(read.reader),/private-text/);assert.ok(!read.reader.blocksBySheetId[firstSheet.id].some(b=>b.tag==='TEXT'&&JSON.stringify(b).includes('publishMode:')));
 const withSheets=await compileAuthorizedWork({...bookRow,content:bookRow.content.replace('cover: false','cover: true').replace('titlePage: false','titlePage: true')},null);
 assert.deepEqual(withSheets.reader.document.book.sheets.slice(0,3).map(s=>s.kind),['cover','titlePage','toc']);
 const withoutToc=await compileAuthorizedWork({...bookRow,content:bookRow.content.replace('toc: true','toc: false')},null);
 assert.equal(withoutToc.reader.document.book.sheets[0].kind,'page');
 assert.equal(rows.find(r=>r.id==='one').content,first);assert.equal(rows.find(r=>r.id==='five').content,second);
 assert.equal((await publish()).status,409); // no duplicate references
 assert.throws(()=>makeNewsletterDraft(first.replace('[COVER:01 ','[COVER:01 audience=subscriber '),'nl',6,'one'),/COVER/);
 assert.equal(isNewsletterBook(book(['one'])),false);assert.equal(isNewsletterBook('[BOOK]\nmode: newsletter\n[BOOK_CHAPTER id=x] Chapter'),false);
 console.log('PASS: newsletter copy from older issue, private draft/reload, exact revision-guarded publication, first issue/COVER and preserved subscriber restriction, ordinary BOOK unchanged.');
 // Actual draft recovery component stores and downloads the exact Unicode manuscript.
 const {JSDOM}=require('jsdom');const dom=new JSDOM('<div id="root"></div>',{url:'https://test/'});
 for(const key of ['window','document','HTMLElement','localStorage'])global[key]=dom.window[key];global.IS_REACT_ACT_ENVIRONMENT=true;
 localStorage.setItem('parari:ui-language','ja'); // Japanese button-label fixture must not depend on CI locale.
 let downloaded;URL.createObjectURL=blob=>{downloaded=blob;return 'blob:test'};URL.revokeObjectURL=()=>{};dom.window.HTMLAnchorElement.prototype.click=function(){};
 const {createRoot}=require('react-dom/client');const rootNode=createRoot(document.getElementById('root'));
 // Exercise the real BOOK settings component and its normal save callback.
 const {BookInfoPanelEditor}=require('../src/components/parari/panels/bookinfo/BookInfoPanelEditor.tsx');
 const {replaceBookOutline}=require('../src/lib/parari/book/pageRefs.ts');
 let editedHeader=replaceBookOutline(nl,[]);
 const renderSettings=async(source,newsletterSettings)=>React.act(async()=>rootNode.render(React.createElement(BookInfoPanelEditor,{data:{raw:source},newsletterSettings,collapsedByDefault:true,onChangeRaw:raw=>{editedHeader=newsletterBookHeader(raw);}})));
 const inputByLabel=label=>[...document.querySelectorAll('label')].find(el=>el.textContent.trim()===label)?.querySelector('input');
 await renderSettings(editedHeader,true);
 document.querySelector('details').open=true;
 assert.equal(inputByLabel('発行者').value,'Book Publisher');
 assert.equal(inputByLabel('最新号の表紙画像を使用する').checked,true);
 assert.equal(inputByLabel('目次').checked,true);
 await React.act(async()=>inputByLabel('最新号の表紙画像を使用する').click());
 assert.match(editedHeader,/^latestCover: false$/m);
 await renderSettings(editedHeader,true);
 await React.act(async()=>inputByLabel('目次').click());
 assert.match(editedHeader,/^toc: false$/m);
 assert.match(editedHeader,/^publisher: Book Publisher$/m);
 await renderSettings(editedHeader,true);
 const selectByLabel=label=>[...document.querySelectorAll('label')].find(el=>el.querySelector('span')?.textContent===label)?.querySelector('select');
 const changeSelect=async(el,value)=>React.act(async()=>{el.value=value;el.dispatchEvent(new dom.window.Event('change',{bubbles:true}));});
 assert.equal(selectByLabel('発行周期').value,'manual');
 await changeSelect(selectByLabel('発行周期'),'weekly');
 await renderSettings(editedHeader,true);
 assert.equal(selectByLabel('発行曜日').value,'sunday');
 await changeSelect(selectByLabel('発行曜日'),'friday');
 assert.equal(readNewsletterBookSchedule(editedHeader).day,'friday');
 assert.match(editedHeader,/^timezone: Asia\/Tokyo$/m); await renderSettings(editedHeader,true);
 assert.equal(selectByLabel('購読料金').value,'free');
 assert.equal(selectByLabel('既読の判定').value,'button');
 await changeSelect(selectByLabel('通知'),'publication');
 await renderSettings(editedHeader,true);
 await changeSelect(selectByLabel('既読の判定'),'open');
 await renderSettings(editedHeader,true);
 await changeSelect(selectByLabel('再通知'),'manual');
 assert.match(editedHeader,/^notification: publication$/m);
 assert.match(editedHeader,/^readConfirmation: open$/m);
 assert.match(editedHeader,/^reminder: manual$/m);

 const savedSettings=replaceBookOutline(editedHeader,[{kind:'page',id:'five'},{kind:'page',id:'one'}]);
 reset([row('settings-book',nl),row('five',second),row('one',first)]);
 assert.equal((await save('settings-book',savedSettings)).status,200);
 await renderSettings(replaceBookOutline(rows[0].content,[]),true);
 assert.equal(inputByLabel('最新号の表紙画像を使用する').checked,false);
 assert.equal(inputByLabel('目次').checked,false);
 assert.equal(inputByLabel('発行者').value,'Book Publisher');
 assert.equal(selectByLabel('発行周期').value,'weekly');assert.equal(selectByLabel('発行曜日').value,'friday');
 assert.equal(selectByLabel('通知').value,'publication');assert.equal(selectByLabel('既読の判定').value,'open');assert.equal(selectByLabel('再通知').value,'manual');
 await renderSettings(regular,false);
 assert.equal(inputByLabel('発行者'),undefined);
 assert.equal(selectByLabel('発行周期'),undefined);assert.equal(selectByLabel('購読料金'),undefined);assert.equal(selectByLabel('通知'),undefined);
 assert.equal(inputByLabel('最新号の表紙画像を使用する'),undefined);
 assert.equal(inputByLabel('目次').checked,true);
 console.log('PASS: real BOOK settings component, normal save API, reload, and NEWSLETTER-only controls.');
 const {DraftRecovery}=require('../src/components/parari/WorkLimitsNotice.tsx');const draft=page('未保存😀'.repeat(6000));
 await React.act(async()=>rootNode.render(React.createElement(DraftRecovery,{workId:'recovery',source:draft})));
 assert.equal(localStorage.getItem('parari-unsaved-ssot:recovery'),draft);
 await React.act(async()=>[...document.querySelectorAll('button')].find(b=>b.textContent.includes('ダウンロード')).click());
 assert.equal(await downloaded.text(),draft);
 await React.act(async()=>rootNode.unmount());dom.window.close();
 console.log('PASS: BOOK/PAGE quotas, actual create/update/publication/usage APIs, Unicode, owner boundaries and lossless draft recovery.');
}
main().catch(e=>{console.error(e);process.exitCode=1});
