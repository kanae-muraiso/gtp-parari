"use client";
import { useEffect, useState } from "react";
import type { GameConfig } from "./gameConfig";
import { initialState, advance, count, computerMove, legalMoves } from "./reversi.mjs";
const copy={
 ja:["リバーシ","黒","白","の番","の勝ち","引き分け","もう一度","パス","コンピューター思考中","コンピューター対戦","2人対戦","置けるマス"],
 en:["Reversi","Black","White"," to play"," wins","Draw","Play again","Pass","Computer thinking","Computer","Two players","Legal move"],
 ko:["리버시","흑","백"," 차례"," 승리","무승부","다시 하기","패스","컴퓨터 생각 중","컴퓨터 대전","2인 대전","놓을 수 있는 칸"],
 "zh-CN":["黑白棋","黑","白"," 的回合"," 获胜","平局","再玩一次","跳过","电脑思考中","人机对战","双人对战","可落子"],
 "zh-TW":["黑白棋","黑","白"," 的回合"," 獲勝","平手","再玩一次","跳過","電腦思考中","人機對戰","雙人對戰","可落子"],
 es:["Reversi","Negras","Blancas",": turno",": victoria","Empate","Volver a jugar","Pase","Pensando","Computadora","Dos jugadores","Jugada válida"],
 "pt-BR":["Reversi","Pretas","Brancas",": vez",": vitória","Empate","Jogar de novo","Passe","Computador pensando","Computador","Dois jogadores","Jogada válida"],
 de:["Reversi","Schwarz","Weiß"," ist dran"," gewinnt","Unentschieden","Noch einmal","Aussetzen","Computer denkt","Computer","Zwei Spieler","Gültiger Zug"],
 fr:["Reversi","Noir","Blanc"," à jouer"," gagne","Match nul","Rejouer","Passe","L’ordinateur réfléchit","Ordinateur","Deux joueurs","Coup valide"],
 it:["Reversi","Nero","Bianco",": turno",": vittoria","Pareggio","Gioca ancora","Passa","Computer in azione","Computer","Due giocatori","Mossa valida"],
};
function Board({config,locale}:{config:GameConfig;locale:string}){
 const [state,setState]=useState(initialState);
 const c=copy[locale as keyof typeof copy]??copy.en;
 const score=count(state.board),color=(v:string)=>v==="B"?c[1]:c[2];
 const thinking=config.mode==="computer"&&state.turn==="W";
 const legal=state.turn?legalMoves(state.board,state.turn):[];
 const status=state.turn?(thinking?c[8]:color(state.turn)+c[3]):score.B===score.W?c[5]:color(score.B>score.W?"B":"W")+c[4];
 useEffect(()=>{
  if(!thinking)return;
  const timer=setTimeout(()=>{
   const index=computerMove(state.board,"W",config.difficulty);
   if(index!==null)setState(current=>current===state?advance(current,index):current);
  },180);
  return ()=>clearTimeout(timer);
 },[state,thinking,config.difficulty]);
 return <section aria-label={config.title||c[0]} className="mx-auto w-full max-w-md rounded-xl border border-current/20 p-3 sm:p-4">
  <h3 className="text-center text-lg font-semibold">{config.title||c[0]}</h3>
  <p className="mt-1 text-center text-sm opacity-70">{config.mode==="computer"?c[9]:c[10]}</p>
  <div className="my-3 flex justify-center gap-6 text-sm font-semibold">
   <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-5 rounded-full border border-white/50 bg-neutral-900"/>{c[1]} {score.B}</span>
   <span className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-5 rounded-full border border-neutral-400 bg-white"/>{c[2]} {score.W}</span>
  </div>
  <p role="status" aria-live="polite" className="mb-3 text-center font-medium">{state.passed&&<span className="block text-sm opacity-75">{color(state.passed)}: {c[7]}</span>}{status}</p>
  <div className="grid grid-cols-8 gap-px rounded-md border-2 border-emerald-950 bg-emerald-950 p-px" onKeyDown={e=>{if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.stopPropagation();}}>
   {state.board.map((mark,index)=>{
    const available=!thinking&&legal.includes(index);
    const position=String.fromCharCode(65+index%8)+(Math.floor(index/8)+1);
    return <button key={index} type="button" aria-label={position+(mark?": "+color(mark):available?": "+c[11]:"")} disabled={!available}
      onClick={()=>setState(s=>s.turn&&!(config.mode==="computer"&&s.turn==="W")?advance(s,index):s)}
      className={"flex aspect-square min-w-0 items-center justify-center bg-emerald-700 p-[10%] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-white enabled:hover:bg-emerald-600 "+(state.last===index?"ring-1 ring-inset ring-amber-300":"")}>
     {mark?<span aria-hidden="true" className={"aspect-square w-full rounded-full border shadow-sm "+(mark==="B"?"border-neutral-700 bg-neutral-900":"border-neutral-200 bg-white")}/>:available?<span aria-hidden="true" className="aspect-square w-1/4 rounded-full bg-white/65"/>:null}
    </button>;
   })}
  </div>
  <button type="button" onClick={()=>setState(initialState())} className="mt-4 w-full rounded-lg border border-current/25 px-4 py-2 text-sm font-medium">{c[6]}</button>
 </section>;
}
export default function ReversiPanel({config,locale="ja"}:{config:GameConfig;locale?:string}){
 return <Board key={JSON.stringify([config.id,config.game,config.mode,config.difficulty])} config={config} locale={locale}/>;
}
