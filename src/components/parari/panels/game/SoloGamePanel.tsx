"use client";
import {useEffect,useState,type ReactNode} from "react";
import type {GameConfig} from "./gameConfig";
import {soloGameCopy} from "./soloGameCopy";
import {seededRandom,adjacent,newSlide,slideWon,slideTile,newMemory,flipCard,hideMismatch,memoryWon,newMerge,moveMerge,mergeWon,mergeOver} from "./soloGames.mjs";

type Props={config:GameConfig;locale:string};
const cell="flex aspect-square min-w-0 items-center justify-center rounded-md font-bold focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2";
const button="rounded-lg border border-current/25 px-3 py-2 text-sm font-medium enabled:hover:bg-current/5 disabled:opacity-40";
function Frame({title,hint,status,reset,onReset,children}:{title:string;hint:string;status:string;reset:string;onReset:()=>void;children:ReactNode}){
 return <section aria-label={title} className="mx-auto w-full max-w-sm rounded-xl border border-current/20 p-3 sm:p-4">
 <h3 className="text-center text-lg font-semibold">{title}</h3>
 <p className="mt-1 text-center text-sm opacity-80">{hint}</p>
 <p role="status" aria-live="polite" className="my-3 text-center text-sm font-medium">{status}</p>
 {children}
 <button type="button" onClick={onReset} className={button+" mt-4 w-full"}>{reset}</button>
 </section>;
}
function Slide({config,locale}:Props){
 const c=soloGameCopy(locale);
 const [state,set]=useState(()=>({board:newSlide(config.difficulty,seededRandom(config.id+":slide")),moves:0}));
 const {board,moves}=state,won=slideWon(board);
 return <Frame title={config.title||c.slide} hint={c.slideHint} status={(won?c.won+" · ":"")+c.moves+": "+moves} reset={c.reset} onReset={()=>set({board:newSlide(config.difficulty),moves:0})}>
 <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#dae5ed] p-2">
 {board.map((v,i)=>v===0?<div key={i} className={cell+" bg-[#bccbd7]"} aria-label={c.empty}/>:<button key={i} type="button" aria-label={String(v)} disabled={won||!adjacent(i,board.indexOf(0))} onClick={()=>set(prev=>{if(slideWon(prev.board))return prev;const next=slideTile(prev.board,i);return next===prev.board?prev:{board:next,moves:prev.moves+1};})} className={cell+" bg-white text-xl text-[#183b56] shadow-sm enabled:bg-[#e9f8ff] enabled:ring-2 enabled:ring-inset enabled:ring-[#678ea5] enabled:hover:bg-[#c9e8f4] sm:text-2xl"}>{v}</button>)}
 </div>
 </Frame>;
}
const symbols=["★","●","◆","▲","♥","☀","✿","☾"];
const inks=["#91550d","#195b86","#774c9e","#2c6b48","#b1395c","#845b17","#98497e","#465b9a"];
function Memory({config,locale}:Props){
 const c=soloGameCopy(locale);
 const [state,set]=useState(()=>newMemory(config.difficulty,seededRandom(config.id+":memory")));
 const locked=state.open.length===2,won=memoryWon(state);
 useEffect(()=>{if(!locked)return;const timer=setTimeout(()=>set(prev=>prev===state?hideMismatch(prev):prev),850);return()=>clearTimeout(timer);},[state,locked]);
 return <Frame title={config.title||c.memory} hint={c.memHint} status={(won?c.won+" · ":"")+c.pairs+": "+state.matched.length/2+"/"+state.cards.length/2+" · "+c.moves+": "+state.attempts} reset={c.reset} onReset={()=>set(newMemory(config.difficulty))}>
 <div className="grid grid-cols-4 gap-1.5">
 {state.cards.map((value,i)=>{const matched=state.matched.includes(i),open=matched||state.open.includes(i);
 return <button key={i} type="button" aria-label={c.card+" "+(i+1)+(open?": "+symbols[value]:"")+(matched?" · "+c.matched:"")} disabled={matched||open||locked} onClick={()=>set(prev=>flipCard(prev,i))} className={cell+" border text-2xl sm:text-3xl "+(matched?"border-[#34845d] bg-[#d9f3e2]":open?"border-[#9db4ce] bg-[#f3f8ff]":"border-[#294d79] bg-[#355b8a] text-[#f1f5fb] enabled:hover:bg-[#2a476c]")} style={open?{color:inks[value]}:undefined}>{open?symbols[value]:"?"}</button>;})}
 </div>
 </Frame>;
}
type Direction="left"|"right"|"up"|"down";
const arrowKeys:Record<string,Direction>={ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down"};
const mergeColors=["#edf0f3","#dcecf1","#c2e3ec","#a7d6df","#87cbd0","#66bbb1","#3b9d94","#247b7e","#215d77","#244d71","#3e4277","#544176"];
function Merge({config,locale}:Props){
 const c=soloGameCopy(locale);
 const [state,set]=useState(()=>newMerge(seededRandom(config.id+":merge")));
 const over=mergeOver(state.board),won=mergeWon(state.board);
 function move(direction:Direction){
  // Sample outside state updater: React may replay the updater in Strict Mode.
  const samples=[Math.random(),Math.random()];
  set(prev=>{let i=0;return moveMerge(prev,direction,()=>samples[i++]??samples[1]);});
 }
 return <Frame title={config.title||c.merge} hint={c.mergeHint} status={c.score+": "+state.score+(over?" · "+c.over:"")+(won?" · "+c.target:"")} reset={c.reset} onReset={()=>set(newMerge())}>
 <div tabIndex={0} aria-label={c.mergeHint} className="space-y-2 focus-visible:outline focus-visible:outline-2" onKeyDown={e=>{const dir=arrowKeys[e.key];if(dir){e.preventDefault();e.stopPropagation();move(dir);}}}>
 <div className="grid grid-cols-4 gap-1.5 rounded-xl bg-[#cdd8df] p-2">
 {state.board.map((v,i)=>{const level=v===0?0:Math.min(mergeColors.length-1,Math.log2(v));return <div key={i} aria-label={v?String(v):c.empty} className={cell+" "+(v>=1024?"text-sm sm:text-base":"text-lg sm:text-xl")} style={{background:mergeColors[level],color:level>=7?"#fff":"#16364d"}}>{v||""}</div>;})}
 </div>
 <div className="grid grid-cols-3 gap-1.5 max-w-[180px] mx-auto">
 <span/><button type="button" aria-label={c.up} disabled={over} onClick={()=>move("up")} className={button+" text-lg"}>↑</button><span/>
 <button type="button" aria-label={c.left} disabled={over} onClick={()=>move("left")} className={button+" text-lg"}>←</button>
 <button type="button" aria-label={c.down} disabled={over} onClick={()=>move("down")} className={button+" text-lg"}>↓</button>
 <button type="button" aria-label={c.right} disabled={over} onClick={()=>move("right")} className={button+" text-lg"}>→</button>
 </div>
 </div>
 </Frame>;
}
export default function SoloGamePanel({config,locale="ja"}:{config:GameConfig;locale?:string}){
 const Game=config.game==="slide-15"?Slide:config.game==="memory"?Memory:Merge;
 // Changing the author title/locale does not reset a reader's play state.
 const key=JSON.stringify([config.id,config.game,config.game==="number-merge"?"":config.difficulty]);
 return <Game key={key} config={config} locale={locale}/>;
}
