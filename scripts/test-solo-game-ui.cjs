// Exercise real React controls in JSDOM. This is not a visual browser test.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const path=require("node:path");
const Module=require("node:module");
const ts=require("typescript");
const originalResolve=Module._resolveFilename;
Module._resolveFilename=function(name,...args){
 return originalResolve.call(this,name.startsWith("@/")?path.join(__dirname,"../src",name.slice(2)):name,...args);
};
for(const extension of [".ts",".tsx"])require.extensions[extension]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,file);
const React=require("react");
const {JSDOM}=require("jsdom");
const {renderToStaticMarkup}=require("react-dom/server");
const {createRoot}=require("react-dom/client");
const dom=new JSDOM('<div id="root"></div>',{url:"https://test.parari.app/?lang=ja"});
for(const key of ["window","document","Node","HTMLElement","Element","Event","KeyboardEvent"])global[key]=dom.window[key];
global.IS_REACT_ACT_ENVIRONMENT=true;
const {default:SoloGamePanel}=require("../src/components/parari/panels/game/SoloGamePanel.tsx");
const {GamePanelEditor}=require("../src/components/parari/panels/game/GamePanelBindings.tsx");
const {soloGameCopy}=require("../src/components/parari/panels/game/soloGameCopy.ts");
const {normalizeGameConfig,parseGamePanel,GAME_IDS}=require("../src/components/parari/panels/game/gameConfig.ts");
const {newMemory,newMerge,seededRandom,shiftBoard}=require("../src/components/parari/panels/game/soloGames.mjs");
const root=createRoot(document.getElementById("root"));
const scope=document.getElementById("root");
const config=game=>normalizeGameConfig({game,id:"ui-test",difficulty:"normal",mode:"local"});
const status=()=>scope.querySelector('[role=status]').textContent;
const btn=label=>[...scope.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")===label||b.textContent===label);
const click=async b=>{assert.ok(b&&!b.disabled);await React.act(async()=>b.click());};
const render=async(game,locale="ja")=>React.act(async()=>root.render(React.createElement(React.StrictMode,null,React.createElement(SoloGamePanel,{config:config(game),locale}))));
(async()=>{
 for(const locale of ["ja","en","ko","zh-CN","zh-TW","es","pt-BR","de","fr","it"]){
  const c=soloGameCopy(locale);
  for(const [game,title] of [["slide-15",c.slide],["memory",c.memory],["number-merge",c.merge]]){
   const props={config:config(game),locale};
   const html=renderToStaticMarkup(React.createElement(SoloGamePanel,props));
   assert.ok(html.includes(title));assert.ok(html.includes(c.reset));
   assert.equal(html,renderToStaticMarkup(React.createElement(SoloGamePanel,props)));
  }
 }
 await render("slide-15");
 const tile=[...scope.querySelectorAll("button")].find(b=>/^\d+$/.test(b.textContent)&&!b.disabled);
 await click(tile);assert.match(status(),/手数: 1/);
 await render("slide-15","en");assert.match(status(),/Moves: 1/);
 await click(btn("Play again"));assert.match(status(),/Moves: 0/);
 await render("memory");
 const deck=newMemory("normal",seededRandom("ui-test:memory")).cards;
 const cards=()=>[...scope.querySelectorAll('button[aria-label^="カード"]')];
 assert.equal(cards().length,12);
 const wrong=deck.findIndex(v=>v!==deck[0]);await click(cards()[0]);await click(cards()[wrong]);
 assert.match(status(),/手数: 1/);assert.ok(cards().every(b=>b.disabled));
 await React.act(async()=>new Promise(r=>setTimeout(r,900)));
 assert.ok(cards().every(b=>!b.disabled&&b.textContent==="?"));
 const match=deck.findIndex((v,i)=>i!==0&&v===deck[0]);
 await click(cards()[0]);await click(cards()[match]);assert.match(status(),/ペア: 1\/6/);
 await click(btn("もう一度"));assert.match(status(),/ペア: 0\/6/);
 await render("number-merge");
 const initial=newMerge(seededRandom("ui-test:merge")).board;
 const direction=["left","right","up","down"].find(d=>shiftBoard(initial,d).moved);
 const key={left:"ArrowLeft",right:"ArrowRight",up:"ArrowUp",down:"ArrowDown"}[direction];
 const grid=scope.querySelector("[tabindex='0']");
 await React.act(async()=>grid.dispatchEvent(new KeyboardEvent("keydown",{key,bubbles:true,cancelable:true})));
 const cells=()=>[...grid.querySelectorAll('div[aria-label]')].map(d=>Number(d.textContent)||0);
 assert.notDeepEqual(cells(),initial);assert.equal(cells().length,16);
 await click(btn("もう一度"));assert.match(status(),/スコア: 0/);assert.equal(cells().filter(Boolean).length,2);
 const block={id:"editor",kind:"panel",tag:"GAME",raw:"",start:0,end:0,implemented:true};
 let changed=null;
 await React.act(async()=>root.render(React.createElement(GamePanelEditor,{data:config("memory"),block,onChangeRaw:raw=>changed=parseGamePanel(raw)})));
 await React.act(async()=>new Promise(r=>setTimeout(r,100)));
 const selects=[...scope.querySelectorAll("select")];assert.equal(selects.length,2);
 assert.deepEqual([...selects[0].options].map(o=>o.value),GAME_IDS);
 await React.act(async()=>{selects[0].value="number-merge";selects[0].dispatchEvent(new Event("change",{bubbles:true}));});
 assert.equal(changed.game,"number-merge");assert.equal(changed.mode,"local");
 await React.act(async()=>root.render(React.createElement(GamePanelEditor,{data:changed,block})));
 assert.equal(scope.querySelectorAll("select").length,1);
 await React.act(async()=>root.unmount());dom.window.close();
 console.log("Solo GAME UI: ten locales, deterministic SSR, tile moves, mismatch timer, reset, keyboard and editor selection passed.");
})().catch(err=>{console.error(err);process.exit(1);});
