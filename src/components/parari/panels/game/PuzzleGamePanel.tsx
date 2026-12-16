"use client";
import {useRef,useState,type ReactNode} from "react";
import type {GameConfig} from "./gameConfig";
import {puzzleGameCopy} from "./puzzleGameCopy";
import {seededRandom} from "./soloGames.mjs";
import {newSudoku,sudokuSet,sudokuHint,sudokuWon,sudokuConflicts,newMines,revealMineCell,toggleMineFlag,newWordSearch,selectWordCell,wordSearchWon} from "./puzzleGames.mjs";
type Props={config:GameConfig;locale:string};
type Copy=ReturnType<typeof puzzleGameCopy>;
const cell="relative flex aspect-square min-w-0 items-center justify-center font-semibold focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-sky-600";
const control="rounded-lg border border-current/25 px-2 py-2 text-sm font-medium enabled:hover:bg-current/5 disabled:opacity-40";
function Frame({title,help,status,reset,onReset,children}:{title:string;help:string;status:string;reset:string;onReset:()=>void;children:ReactNode}){
 return <section aria-label={title} className="mx-auto w-full max-w-md rounded-xl border border-current/20 p-2 sm:p-3">
  <h3 className="text-center text-lg font-semibold">{title}</h3><p className="mt-1 text-center text-sm opacity-80">{help}</p>
  <p role="status" aria-live="polite" className="my-3 text-center text-sm font-medium">{status}</p>
  {children}
  <button type="button" onClick={onReset} className={control+" mt-4 w-full"}>{reset}</button>
 </section>;
}
const location=(c:Copy,i:number,size:number)=>c.row+" "+(Math.floor(i/size)+1)+" · "+c.column+" "+(i%size+1);
function Sudoku({config,locale}:Props){
 const c=puzzleGameCopy(locale);
 const init=()=>newSudoku(config.difficulty,seededRandom(config.id+":sudoku"));
 const [s,set]=useState(init),[selected,select]=useState(()=>s.givens.indexOf(0));
 const refs=useRef<Array<HTMLButtonElement|null>>([]);
 const won=sudokuWon(s),conflicts=sudokuConflicts(s.board),editable=selected>=0&&!s.givens[selected]&&!won;
 function setNumber(i:number,n:number){set(prev=>sudokuSet(prev,i,n));}
 function reset(){const next=newSudoku(config.difficulty);set(next);select(next.givens.indexOf(0));}
 return <Frame title={config.title||c.sudoku} help={c.sudokuHelp} status={(won?c.won+" · ":"")+c.filled+": "+s.board.filter(Boolean).length+"/81 · "+c.hint+": "+s.hints} reset={c.reset} onReset={reset}>
 <div className="grid grid-cols-9 overflow-hidden rounded border-2 border-slate-600 bg-white text-slate-900">
 {s.board.map((n,i)=>{
 const given=!!s.givens[i],active=selected===i,conflict=conflicts.has(i),r=Math.floor(i/9),col=i%9;
 return <button key={i} ref={el=>{refs.current[i]=el;}} type="button" aria-pressed={active} aria-label={location(c,i,9)+": "+(n||c.empty)+(given?" · "+c.given:"")+(conflict?" · "+c.conflict:"")} tabIndex={active?0:-1} onClick={()=>select(i)}
 onKeyDown={e=>{
  let next=i;
  if(e.key==="ArrowLeft")next=col>0?i-1:i;else if(e.key==="ArrowRight")next=col<8?i+1:i;else if(e.key==="ArrowUp")next=r>0?i-9:i;else if(e.key==="ArrowDown")next=r<8?i+9:i;
  else if(/^[1-9]$/.test(e.key)){setNumber(i,Number(e.key));e.preventDefault();e.stopPropagation();return;}
  else if(e.key==="Backspace"||e.key==="Delete"||e.key==="0"){setNumber(i,0);e.preventDefault();e.stopPropagation();return;}else return;
  e.preventDefault();e.stopPropagation();select(next);refs.current[next]?.focus();
 }}
 className={cell+" leading-none text-sm sm:text-base "+(col===8?"":col%3===2?"border-r-2 border-r-slate-600":"border-r border-r-slate-300")+" "+(r===8?"":r%3===2?"border-b-2 border-b-slate-600":"border-b border-b-slate-300")+" "+(conflict?"bg-red-100 text-red-700":active?"bg-sky-200 text-sky-950":given?"bg-slate-100 text-slate-900":"bg-white text-blue-700")+" "+(active?"ring-2 ring-inset ring-sky-600":"")}>{n||""}</button>;
 })}
 </div>
 <div className="mt-3 grid grid-cols-9 gap-0.5">
 {Array.from({length:9},(_,i)=><button key={i} type="button" disabled={!editable} onClick={()=>setNumber(selected,i+1)} className="aspect-square min-w-0 rounded border border-blue-200 bg-blue-50 text-sm font-semibold text-blue-800 enabled:hover:bg-blue-100 disabled:opacity-40">{i+1}</button>)}
 </div>
 <div className="mt-2 grid grid-cols-2 gap-2"><button type="button" disabled={!editable||!s.board[selected]} onClick={()=>setNumber(selected,0)} className={control}>{c.erase}</button><button type="button" disabled={won} onClick={()=>{const i=editable&&s.board[selected]!==s.solution[selected]?selected:s.board.findIndex((n,j)=>n!==s.solution[j]);if(i>=0){select(i);set(prev=>sudokuHint(prev,i));}}} className={control}>{c.hint}</button></div>
 </Frame>;
}
const numberInks=["","#164b9d","#237344","#a22727","#553e9c","#8c292e","#117476","#242c35","#505962"];
function Mines({config,locale}:Props){
 const c=puzzleGameCopy(locale);
 const [s,set]=useState(()=>newMines(config.difficulty,config.id+":mines")),[flagMode,setFlagMode]=useState(false);
 const done=s.outcome!=="playing",visible=new Set(s.revealed),flagged=new Set(s.flags),mines=new Set(s.mines??[]);
 const status=(s.outcome==="won"?c.won+" · ":s.outcome==="lost"?c.over+" · ":"")+c.flagsLeft+": "+(s.mineCount-s.flags.length);
 return <Frame title={config.title||c.mines} help={c.mineHelp} status={status} reset={c.reset} onReset={()=>{set(newMines(config.difficulty));setFlagMode(false);}}>
 <div className="mb-2 grid grid-cols-2 gap-1 rounded-lg border border-slate-300 p-1">
 <button type="button" aria-pressed={!flagMode} disabled={done} onClick={()=>setFlagMode(false)} className={control+(!flagMode?" bg-blue-700 text-white enabled:hover:bg-blue-800":"")}>{c.reveal}</button>
 <button type="button" aria-pressed={flagMode} disabled={done} onClick={()=>setFlagMode(true)} className={control+(flagMode?" bg-blue-700 text-white enabled:hover:bg-blue-800":"")}>⚑ {c.flag}</button>
 </div>
 <div className="grid gap-0.5 rounded-lg bg-slate-300 p-1" style={{gridTemplateColumns:"repeat("+s.size+",minmax(0,1fr))"}}>
 {Array.from({length:s.size*s.size},(_,i)=>{
 const open=visible.has(i),mine=done&&mines.has(i),flag=flagged.has(i),wrong=done&&flag&&!mine,n=s.counts?.[i]??0;
 const label=mine?c.mine:wrong?c.flagged+" · "+c.conflict:flag?c.flagged:open?c.revealed+(n?" "+n:""):c.hidden;
 return <button key={i} type="button" aria-label={location(c,i,s.size)+": "+label} disabled={done||open} onClick={()=>set(prev=>flagMode?toggleMineFlag(prev,i):revealMineCell(prev,i))} onContextMenu={e=>{e.preventDefault();e.stopPropagation();set(prev=>toggleMineFlag(prev,i));}} className={cell+" rounded-sm text-xs sm:text-sm "+(mine?"bg-red-200 text-red-800":wrong?"bg-amber-100 text-amber-800":open?"bg-slate-100":flag?"bg-sky-100 text-rose-700":"bg-[#41658b] text-white enabled:hover:bg-[#305172]")} style={open&&!mine&&!flag?{color:numberInks[n]}:undefined}>{mine?"✹":wrong?"×":flag?"⚑":open&&n?n:""}</button>;
 })}
 </div>
 </Frame>;
}
function Words({config,locale}:Props){
 const c=puzzleGameCopy(locale);
 const [s,set]=useState(()=>newWordSearch(config.difficulty,seededRandom(config.id+":words")));
 const won=wordSearchWon(s),foundWords=new Set(s.found.map(f=>f.word)),foundCells=new Set(s.found.flatMap(f=>f.path));
 const status=(won?c.won+" · ":"")+c.found+": "+s.found.length+"/"+s.words.length+(s.anchor!==null?" · "+c.selected:s.feedback==="miss"?" · "+c.miss:"");
 return <Frame title={config.title||c.wordSearch} help={c.wordHelp} status={status} reset={c.reset} onReset={()=>set(newWordSearch(config.difficulty))}>
 <div className="grid gap-px rounded-lg border border-slate-300 bg-slate-200 p-1" style={{gridTemplateColumns:"repeat("+s.size+",minmax(0,1fr))"}}>
 {s.grid.map((letter,i)=>{const active=s.anchor===i,found=foundCells.has(i);return <button key={i} type="button" disabled={won} aria-pressed={active} aria-label={location(c,i,s.size)+": "+letter+(found?" · "+c.found:"")} onClick={()=>set(prev=>selectWordCell(prev,i))} className={cell+" rounded-sm font-mono text-xs sm:text-sm "+(active?"bg-sky-200 text-sky-900 ring-2 ring-inset ring-sky-600":found?"bg-emerald-200 text-emerald-900":"bg-white text-slate-800 enabled:hover:bg-sky-50")}>{letter}</button>;})}
 </div>
 <ul className="mt-3 flex flex-wrap justify-center gap-x-3 gap-y-1 text-xs font-semibold">
 {s.words.map(word=><li key={word} className={foundWords.has(word)?"text-emerald-700 line-through":""} aria-label={word+(foundWords.has(word)?" · "+c.found:"")}>{word}</li>)}
 </ul>
 </Frame>;
}
export default function PuzzleGamePanel({config,locale="ja"}:{config:GameConfig;locale?:string}){
 const Game=config.game==="sudoku"?Sudoku:config.game==="minesweeper"?Mines:Words;
 return <Game key={JSON.stringify([config.id,config.game,config.difficulty])} config={config} locale={locale}/>;
}
