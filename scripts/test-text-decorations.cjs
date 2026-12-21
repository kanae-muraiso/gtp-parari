// Real Lexical, shared renderer, SSOT roundtrip and translation, with synthetic DOM geometry.
process.env.NODE_ENV="development";
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!doctype html><div id="root"></div>', {url:'https://editor.test/?lang=ja', pretendToBeVisual:true});
for (const key of ['window','document','Node','Text','HTMLElement','Element','Event','MouseEvent','KeyboardEvent','MutationObserver','NodeFilter','DOMParser','Range']) global[key]=dom.window[key];
global.self=dom.window; global.getComputedStyle=dom.window.getComputedStyle;
global.IS_REACT_ACT_ENVIRONMENT=true;
global.requestAnimationFrame=window.requestAnimationFrame.bind(window); global.cancelAnimationFrame=window.cancelAnimationFrame.bind(window);
const rect=()=>({x:0,y:0,left:0,top:0,right:400,bottom:40,width:400,height:40});
Range.prototype.getBoundingClientRect=rect; Range.prototype.getClientRects=()=>[rect()]; HTMLElement.prototype.getBoundingClientRect=rect;
global.CSS={highlights:new Map(),escape:value=>value}; window.Highlight=class {constructor(...ranges){this.ranges=ranges;}};
const rootDir=path.resolve(__dirname,'..'), resolve=Module._resolveFilename, load=Module._load;
Module._resolveFilename=function(name,...args){return resolve.call(this,name.startsWith('@/')?path.join(rootDir,'src',name.slice(2)):name,...args);};
Module._load=function(name,...args){if(name==='server-only')return {}; if(name==='@/lib/supabaseClient')return {supabase:{auth:{getSession:async()=>({data:{session:null}}),onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}})}}};return load.call(this,name,...args);};
for(const ext of ['.ts','.tsx']) require.extensions[ext]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const React=require('react'); const {createRoot}=require('react-dom/client'); const {renderToStaticMarkup}=require('react-dom/server');
const {$getRoot,$getSelection,KEY_DELETE_COMMAND}=require('lexical');
const {RichTextPanelEditor}=require('../src/components/parari/panels/richText/RichTextPanelEditor.tsx');
const {ViewerTextBlock}=require('../src/components/parari/viewer-v2/ViewerTextBlock.tsx');
const RichTextRenderer=require('../src/components/parari/richText/RichTextRenderer.tsx').default;
const {parseRichText}=require('../src/lib/parari/richText/parseRichText.ts');
const {renderEpubText}=require('../src/lib/parari/epub/renderEpubText.ts');
const {TEXT_DIVIDER,encodeUnderline,parseUnderline,encodeStyledText,parseStyledText,TEXT_HIGHLIGHT_NAMES,TEXT_HIGHLIGHT_HEX}=require('../src/lib/parari/richText/textDecorations.ts');
const {parseBlocks}=require('../src/lib/parari/ssot-v2/parseBlocks.ts');
const {compileReaderView}=require('../src/lib/parari/reader/compileReaderView.ts');
const {collectPageTranslationFields}=require('../src/lib/parari/i18n/pageTranslationFields.ts');
let root, saved;
const settle=()=>React.act(async()=>{await new Promise(r=>setTimeout(r,20));});
async function mount(value){if(root)await React.act(async()=>root.unmount());root=createRoot(document.getElementById('root'));saved=value;await React.act(async()=>root.render(React.createElement(RichTextPanelEditor,{focusWriting:true,ssotText:value,onChangeSsotText:raw=>saved=raw})));await settle();const el=document.querySelector('[contenteditable=true]');assert.ok(el);await React.act(async()=>el.focus());await settle();return el.__lexicalEditor;}
async function select(editor,text,start,end){await React.act(async()=>editor.update(()=>{const node=$getRoot().getAllTextNodes().find(n=>n.getTextContent()===text);assert.ok(node,`Missing ${text}`);node.select(start,end);},{discrete:true}));await settle();}
async function press(label){const btn=[...document.querySelectorAll('button')].find(b=>b.title===label);assert.ok(btn,`Missing ${label}`);await React.act(async()=>btn.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true})));await settle();}
const renderDoc=html=>new JSDOM(html).window.document;
(async()=>{
  const raw=encodeUnderline({text:'日本語⟧\\🏝️',bold:true,italic:true,color:'blue'});
  assert.deepEqual(parseUnderline(raw),{text:'日本語⟧\\🏝️',bold:true,italic:true,color:'blue'});
  let editor=await mount('こんにちは世界');
  const findButton=title=>[...document.querySelectorAll('[data-text-toolbar] button')].find(b=>b.title===title);
  const topTitles=()=>[...document.querySelectorAll('[data-text-toolbar] button')].filter(b=>!b.closest('[data-toolbar-popup]')).map(b=>b.title);
  for(const title of ['元に戻す','やり直す','見出し','太字','文字装飾','文字サイズ','文字色・背景色','文字揃え','リンク / 注釈','その他・区切り'])assert.ok(topTitles().includes(title),title);
  for(const title of ['見出し H2','見出し H3','標準','斜体','下線','取り消し線','赤字','書式をクリア','区切り線','文字の背景色'])assert.ok(!topTitles().includes(title),title+' should not be a top-level button');
  assert.ok(topTitles().indexOf('太字')<topTitles().indexOf('文字サイズ'));
  await select(editor,'こんにちは世界',0,5);
  await press('見出し');
  assert.ok(findButton('見出し H2')&&findButton('見出し H3')&&findButton('標準'));
  assert.equal(document.querySelectorAll('[data-toolbar-popup]').length,1);
  await press('文字装飾');
  assert.equal(document.querySelectorAll('[data-toolbar-popup]').length,1);
  assert.ok(!findButton('見出し H2')&&findButton('斜体'));
  await React.act(async()=>document.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true})));await settle();
  assert.equal(document.querySelectorAll('[data-toolbar-popup]').length,0);
  await press('文字色・背景色');
  assert.ok(document.querySelector('[role=group][aria-label="文字色"]')&&document.querySelector('[role=group][aria-label="文字の背景色"]'));
  assert.ok(findButton('赤字')&&findButton('赤字を設定')&&findButton('文字色を標準に戻す')&&findButton('背景色を解除'));
  await React.act(async()=>document.body.dispatchEvent(new MouseEvent('mousedown',{bubbles:true,cancelable:true})));await settle();
  assert.equal(document.querySelectorAll('[data-toolbar-popup]').length,0);
  editor.getEditorState().read(()=>assert.equal($getSelection().getTextContent(),'こんにちは'));
  assert.equal(saved,'こんにちは世界');
  await select(editor,'こんにちは世界',0,5); await press('文字装飾');await press('斜体');
  assert.equal(saved,'*こんにちは*世界');
  await select(editor,'こんにちは',0,5); await press('太字');
  assert.equal(saved,'***こんにちは***世界');
  await select(editor,'こんにちは',0,5); await press('文字装飾');await press('下線');
  assert.equal(saved,'⟦u+bold+italic|こんにちは⟧世界');
  await select(editor,'こんにちは',0,5); await press('文字色・背景色');await press('赤字');
  assert.equal(saved,'⟦u+bold+italic+red|こんにちは⟧世界');
  const formatted=saved;
  editor=await mount(formatted);
  editor.getEditorState().read(()=>{const n=$getRoot().getAllTextNodes()[0];assert.ok(n.hasFormat('bold')&&n.hasFormat('italic')&&n.hasFormat('underline'));assert.match(n.getStyle(),/#dc2626/);});
  await select(editor,'こんにちは',0,5);await press('文字装飾');await press('下線');
  assert.equal(saved,'!!red+bold+italic|こんにちは!!世界');
  editor=await mount('*斜体*');await select(editor,'斜体',0,2);await press('文字装飾');await press('斜体');assert.equal(saved,'斜体');
  editor=await mount('前半と後半');
  await select(editor,'前半と後半',2,2); await press('その他・区切り');await press('区切り線');
  assert.equal(saved,`前半\n\n${TEXT_DIVIDER}\n\nと後半`);
  assert.equal(document.querySelectorAll('[contenteditable] hr').length,1);
  editor.getEditorState().read(()=>{const s=$getSelection();assert.ok(s.isCollapsed());assert.equal(s.anchor.getNode().getTextContent(),'と後半');assert.equal(s.anchor.offset,0);});
  const divided=saved;
  editor=await mount('前半と後半');await select(editor,'前半と後半',0,2);await press('その他・区切り');await press('区切り線');assert.equal(saved,divided,'selected prose must not be deleted');
  editor=await mount(divided);
  assert.equal(document.querySelectorAll('[contenteditable] hr').length,1);
  const hr=document.querySelector('[contenteditable] hr');
  await React.act(async()=>hr.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));await settle();
  await React.act(async()=>editor.dispatchCommand(KEY_DELETE_COMMAND,new KeyboardEvent('keydown',{key:'Delete',cancelable:true})));await settle();
  assert.equal(saved,'前半\n\nと後半');
  editor=await mount('最後'); await select(editor,'最後',2,2); await press('その他・区切り');await press('区切り線');
  assert.equal(saved.trimEnd(),`最後\n\n${TEXT_DIVIDER}`);
  editor.getEditorState().read(()=>{assert.equal($getRoot().getLastChild().getType(),'paragraph');assert.equal($getSelection().anchor.getNode().getTextContent(),'');});
  const body=`${formatted}\n\n${TEXT_DIVIDER}\n\n---\n\n***太斜体***`;
  for(const html of [renderToStaticMarkup(React.createElement(ViewerTextBlock,{text:body})), renderToStaticMarkup(React.createElement(RichTextRenderer,{document:parseRichText(body)})), renderEpubText(body,{notes:[],warnings:[]})]){
    const doc=renderDoc(html);assert.equal(doc.querySelectorAll('hr').length,1);assert.equal(doc.querySelector('u').textContent,'こんにちは');assert.ok(doc.querySelector('u strong em')||doc.querySelector('u em strong'));assert.ok([...doc.querySelectorAll('strong em,em strong')].some(n=>n.textContent==='太斜体'));assert.ok(doc.body.textContent.includes('---'));assert.ok(!doc.body.textContent.includes('⟦'));
  }
  editor=await mount(formatted+"\n\n## 見出し\n\n最後");
  for(const size of [80,120,150,200]){
    await select(editor,'こんにちは',0,5);await press('文字サイズ');await press('文字サイズ '+size+'%');
    assert.ok(saved.startsWith('⟦s:'+size+'+bold+italic+underline+red|こんにちは⟧世界'),saved);
  }
  await select(editor,'こんにちは',0,5);await press('文字サイズ');await press('文字サイズ 100%');
  assert.ok(saved.startsWith(formatted),saved);
  await select(editor,'こんにちは',0,5);await press('文字サイズ');await press('文字サイズ 150%');
  await select(editor,'こんにちは',1,1);await press('文字揃え');await press('中央揃え');
  await select(editor,'見出し',0,3);await press('文字揃え');await press('右揃え');
  await select(editor,'見出し',0,3);await press('文字サイズ');await press('文字サイズ 120%');
  const layoutBody=saved;
  assert.equal(layoutBody,'⟦a:center⟧⟦s:150+bold+italic+underline+red|こんにちは⟧世界\n\n## ⟦a:right⟧⟦s:120|見出し⟧\n\n最後');
  editor=await mount(layoutBody);
  editor.getEditorState().read(()=>{const [p,h]=$getRoot().getChildren();assert.equal(p.getFormatType(),'center');assert.equal(h.getFormatType(),'right');assert.equal(h.getTag(),'h2');assert.match(p.getFirstChild().getStyle(),/font-size: 150%/);});
  for(const html of [renderToStaticMarkup(React.createElement(ViewerTextBlock,{text:layoutBody})), renderToStaticMarkup(React.createElement(RichTextRenderer,{document:parseRichText(layoutBody)})), renderEpubText(layoutBody,{notes:[],warnings:[]})]){
    const doc=renderDoc(html);assert.equal(doc.querySelector('p').style.textAlign,'center');assert.equal(doc.querySelector('h2,h1').style.textAlign,'right');assert.equal(doc.querySelector('p span').style.fontSize,'150%');assert.equal(doc.querySelector('p u').textContent,'こんにちは');assert.ok(!doc.body.textContent.includes('⟦'));
  }
  const {extractTextBlockHeadings}=require('../src/lib/parari/reader/readerToc.ts');
  assert.deepEqual(extractTextBlockHeadings(layoutBody),[{level:2,title:'見出し'}]);
  const lm=collectPageTranslationFields(compileReaderView('[PAGE]\ntitle: Test\n\n[T]\n'+layoutBody,'layout-fixture'));
  assert.ok(lm.fields.some(f=>f.text==='こんにちは'));assert.ok(lm.fields.some(f=>f.text==='見出し'));assert.equal(lm.deferred.length,0);assert.ok(!JSON.stringify(lm.fields).includes('⟦'));
  await select(editor,'こんにちは',0,5);await press('文字揃え');await press('左揃え');
  assert.ok(!saved.startsWith('⟦a:center⟧'));
  editor=await mount('先頭と末尾');
  await select(editor,'先頭と末尾',2,2);await press('文字サイズ');await press('文字サイズ 120%');
  await React.act(async()=>editor.update(()=>$getSelection().insertText('追加'),{discrete:true}));await settle();
  assert.equal(saved,'先頭⟦s:120|追加⟧と末尾');
  const highlightEscaped=encodeStyledText({text:'日本語⟧\\🏝️',size:150,bold:true,italic:true,underline:true,color:'blue',background:'yellow'});
  assert.deepEqual(parseStyledText(highlightEscaped),{text:'日本語⟧\\🏝️',size:150,bold:true,italic:true,underline:true,color:'blue',background:'yellow'});
  assert.equal(parseStyledText('⟦bg:bad|Bad⟧'),null);
  assert.equal(parseStyledText('⟦bg:yellow+s:999|Bad⟧'),null);
  assert.equal(parseStyledText('⟦bg:yellow+url(foo)|Bad⟧'),null);
  editor=await mount('前半と後半');
  await select(editor,'前半と後半',2,3);await press('文字色・背景色');await press('黄色');
  assert.equal(saved,'前半⟦bg:yellow|と⟧後半');
  await select(editor,'と',0,1);await press('文字色・背景色');await press('青字');
  assert.equal(saved,'前半⟦bg:yellow+blue|と⟧後半');
  await select(editor,'と',0,1);await press('文字色・背景色');await press('文字色を標準に戻す');
  assert.equal(saved,'前半⟦bg:yellow|と⟧後半');
  const names=['黄色','ピンク','オレンジ','緑','青','紫','グレー'];
  for(let i=0;i<names.length;i++){
    await select(editor,'と',0,1);await press('文字色・背景色');await press(names[i]);
    assert.equal(saved,'前半⟦bg:'+TEXT_HIGHLIGHT_NAMES[i]+'|と⟧後半');
  }
  await select(editor,'と',0,1);await press('文字色・背景色');await press('背景色を解除');
  assert.equal(saved,'前半と後半');
  editor=await mount(layoutBody);
  await select(editor,'こんにちは',0,5);await press('文字色・背景色');await press('黄色');
  await select(editor,'見出し',0,3);await press('文字色・背景色');await press('青');
  const highlighted=saved;
  assert.equal(highlighted,'⟦a:center⟧⟦bg:yellow+s:150+bold+italic+underline+red|こんにちは⟧世界\n\n## ⟦a:right⟧⟦bg:blue+s:120|見出し⟧\n\n最後');
  editor=await mount(highlighted);
  editor.getEditorState().read(()=>{const n=$getRoot().getAllTextNodes()[0];assert.match(n.getStyle(),/background-color: #fff1a0/);assert.match(n.getStyle(),/color: #dc2626/);assert.match(n.getStyle(),/font-size: 150%/);assert.ok(n.hasFormat('bold')&&n.hasFormat('italic')&&n.hasFormat('underline'));});
  for(const html of [renderToStaticMarkup(React.createElement(ViewerTextBlock,{text:highlighted})),renderToStaticMarkup(React.createElement(RichTextRenderer,{document:parseRichText(highlighted)})),renderEpubText(highlighted,{notes:[],warnings:[]})]){
    const d=renderDoc(html);const span=d.querySelector('p span');assert.equal(span.style.backgroundColor,'rgb(255, 241, 160)');assert.equal(span.style.color,'rgb(220, 38, 38)');assert.equal(span.style.fontSize,'150%');assert.equal(d.querySelector('p').style.textAlign,'center');assert.equal(d.querySelector('p u').textContent,'こんにちは');assert.equal(d.querySelector('h2 span,h1 span').style.backgroundColor,'rgb(209, 233, 251)');assert.ok(!d.body.textContent.includes('⟦'));
  }
  assert.deepEqual(extractTextBlockHeadings(highlighted),[{level:2,title:'見出し'}]);
  await select(editor,'こんにちは',0,5);await press('文字色・背景色');await press('赤字');
  assert.ok(saved.includes('⟦bg:yellow+s:150+bold+italic+underline|こんにちは⟧'));
  await select(editor,'こんにちは',0,5);await press('文字色・背景色');await press('赤字');assert.equal(saved,highlighted);
  await select(editor,'こんにちは',0,5);await press('文字サイズ');await press('文字サイズ 100%');
  assert.ok(saved.includes('⟦bg:yellow+bold+italic+underline+red|こんにちは⟧'));
  await select(editor,'こんにちは',0,5);await press('文字色・背景色');await press('背景色を解除');
  assert.ok(saved.includes('⟦u+bold+italic+red|こんにちは⟧'));
  await select(editor,'見出し',0,3);await press('文字色・背景色');await press('背景色を解除');
  assert.ok(saved.includes('⟦s:120|見出し⟧'));
  editor=await mount('先頭と末尾');
  await select(editor,'先頭と末尾',2,2);await press('文字色・背景色');await press('ピンク');
  await React.act(async()=>editor.update(()=>$getSelection().insertText('追加'),{discrete:true}));await settle();
  assert.equal(saved,'先頭⟦bg:pink|追加⟧と末尾');
  const hm=collectPageTranslationFields(compileReaderView('[PAGE]\ntitle: Test\n\n[T]\n'+highlighted,'highlight-fixture'));
  assert.ok(hm.fields.some(f=>f.text==='こんにちは'&&f.id.endsWith('.highlight')));assert.equal(hm.deferred.length,0);assert.ok(!JSON.stringify(hm.fields).includes('⟦'));
  editor=await mount('見出し候補');
  await select(editor,'見出し候補',1,1);await press('見出し');await press('見出し H2');
  assert.equal(saved,'## 見出し候補');
  await select(editor,'見出し候補',1,1);await press('見出し');await press('見出し H3');
  assert.equal(saved,'### 見出し候補');
  await select(editor,'見出し候補',1,1);await press('見出し');await press('標準');
  assert.equal(saved,'見出し候補');
  const {textToolbarCopy}=require('../src/lib/parari/i18n/textToolbarCopy.ts');
  const {textEditingCopy}=require('../src/lib/parari/i18n/textEditingCopy.ts');
  const button=title=>[...document.querySelectorAll('button')].find(b=>b.title===title);
  // First edit, exact partial formatting, undo/redo button availability and toggle.
  editor=await mount('前半と後半');
  assert.equal(button('元に戻す').disabled,true);
  assert.equal(button('やり直す').disabled,true);
  await select(editor,'前半と後半',2,3);await press('文字装飾');await press('取り消し線');
  assert.equal(saved,'前半⟦st|と⟧後半');
  assert.equal(button('元に戻す').disabled,false);
  await press('元に戻す');assert.equal(saved,'前半と後半');
  assert.equal(button('やり直す').disabled,false);
  await press('やり直す');assert.equal(saved,'前半⟦st|と⟧後半');
  await select(editor,'と',0,1);await press('文字装飾');await press('取り消し線');assert.equal(saved,'前半と後半');
  await press('元に戻す');assert.equal(saved,'前半⟦st|と⟧後半');
  await select(editor,'と',0,1);await press('太字');
  assert.equal(saved,'前半⟦st+bold|と⟧後半');
  assert.equal(button('やり直す').disabled,true);
  // Combined styling, save/reopen, and partial clear without losing any text.
  const striking=highlighted.replace('+underline+red|','+underline+strike+red|').replace('s:120|見出し','s:120+strike|見出し');
  editor=await mount(highlighted);
  await select(editor,'こんにちは',0,5);await press('文字装飾');await press('取り消し線');
  await select(editor,'見出し',0,3);await press('文字装飾');await press('取り消し線');
  assert.equal(saved,striking);
  editor=await mount(striking);
  editor.getEditorState().read(()=>{const n=$getRoot().getAllTextNodes()[0];assert.ok(n.hasFormat('strikethrough')&&n.hasFormat('underline')&&n.hasFormat('italic')&&n.hasFormat('bold'));});
  for(const html of [renderToStaticMarkup(React.createElement(ViewerTextBlock,{text:striking})),renderToStaticMarkup(React.createElement(RichTextRenderer,{document:parseRichText(striking)})),renderEpubText(striking,{notes:[],warnings:[]})]){
    const d=renderDoc(html);assert.equal(d.querySelector('p s u').textContent,'こんにちは');assert.equal(d.querySelector('h1 s,h2 s').textContent,'見出し');assert.ok(!d.body.textContent.includes('⟦'));
    assert.equal(d.querySelector('p span').style.backgroundColor,'rgb(255, 241, 160)');
  }
  assert.deepEqual(extractTextBlockHeadings(striking),[{level:2,title:'見出し'}]);
  await select(editor,'こんにちは',1,4);await press('文字装飾');await press('書式をクリア');
  const partial='⟦a:center⟧⟦bg:yellow+s:150+bold+italic+underline+strike+red|こ⟧んにち⟦bg:yellow+s:150+bold+italic+underline+strike+red|は⟧世界'+striking.slice(striking.indexOf('\n\n'));
  assert.equal(saved,partial);
  await press('元に戻す');assert.equal(saved,striking);
  await press('やり直す');assert.equal(saved,partial);
  await select(editor,'見出し',0,3);await press('文字装飾');await press('書式をクリア');
  assert.ok(saved.includes('## ⟦a:right⟧見出し'));
  // Multi-paragraph selection spanning links and notes preserves structure.
  editor=await mount('**始まり** [[参照]](https://example.com) [[注釈]]{説明}\n\n⟦a:right⟧⟦st+italic|終わり⟧');
  await React.act(async()=>editor.update(()=>{const nodes=$getRoot().getAllTextNodes();nodes[0].select(0,0);const last=nodes.at(-1);$getSelection().focus.set(last.getKey(),last.getTextContentSize(),"text");},{discrete:true}));await settle();
  await press('文字装飾');await press('書式をクリア');assert.equal(saved,'始まり [[参照]](https://example.com) [[注釈]]{説明}\n\n⟦a:right⟧終わり');
  // Collapsed clear only changes the next typed text.
  editor=await mount('⟦st+bold|前後⟧');
  await select(editor,'前後',1,1);await press('文字装飾');await press('書式をクリア');
  await React.act(async()=>editor.update(()=>$getSelection().insertText('中'),{discrete:true}));await settle();
  assert.equal(saved,'⟦st+bold|前⟧中⟦st+bold|後⟧');
  const escapedStrike=encodeStyledText({size:100,strike:true,bold:true,text:'日本語⟧\\🏝️'});
  assert.equal(parseStyledText(escapedStrike).text,'日本語⟧\\🏝️');
  assert.equal(parseStyledText('⟦st+unknown|no⟧'),null);
  assert.equal(parseStyledText('~~literal~~'),null);
  const strikeManifest=collectPageTranslationFields(compileReaderView('[PAGE]\ntitle: Test\n\n[T]\n⟦st|対象⟧','strike-fixture'));
  assert.ok(strikeManifest.fields.some(f=>f.text==='対象'&&f.id.endsWith('.strike')));
  for(const [locale,copy] of Object.entries(textEditingCopy)){
    window.history.replaceState({},'', '?lang='+locale);
    editor=await mount('Locale');
    for(const title of [copy.undo,copy.redo])assert.ok(button(title),locale+': '+title);
    await press(textToolbarCopy[locale].formatting);
    for(const title of [copy.clear,copy.strike])assert.ok(button(title),locale+': '+title);
    assert.ok(button(textToolbarCopy[locale].heading));
    assert.ok(button(textToolbarCopy[locale].more));
  }
  window.history.replaceState({},'', '?lang=ja');
  const {textHighlightCopy}=require('../src/lib/parari/i18n/textHighlightCopy.ts');
  for(const [locale,copy] of Object.entries(textHighlightCopy)){
    window.history.replaceState({},'', '?lang='+locale);
    editor=await mount('Locale');
    await select(editor,'Locale',0,6);await press(textToolbarCopy[locale].colors);
    assert.ok(document.querySelector('[role=group][aria-label="'+copy.title+'"]'));
    for(const label of copy.colors) assert.ok([...document.querySelectorAll('button')].some(b=>b.title===label),locale+': '+label);
    await press(copy.colors[0]);assert.equal(saved,'⟦bg:yellow|Locale⟧');
  }
  window.history.replaceState({},'', '?lang=ja');
  const ssot=`[PAGE]\ntitle: Test\n\n[T]\n${body}`;
  assert.ok(parseBlocks(ssot).some(b=>b.kind==='text'&&b.raw.includes(TEXT_DIVIDER)));
  const manifest=collectPageTranslationFields(compileReaderView(ssot,'fixture'));
  assert.ok(manifest.fields.some(f=>f.text==='こんにちは'));assert.ok(manifest.fields.some(f=>f.text==='太斜体'));assert.equal(manifest.deferred.length,0);assert.ok(!JSON.stringify(manifest.fields).includes('⟦'));
  await React.act(async()=>root.unmount());dom.window.close();console.log('PASS: compact grouped toolbar and real WYSIWYG strikethrough, undo/redo, clear formatting, highlight palette/apply/clear/typing/reopen, divider, SSOT, viewer, EPUB, translation');
})().catch(async err=>{console.error(err);if(root)await React.act(async()=>root.unmount());dom.window.close();process.exitCode=1;});
