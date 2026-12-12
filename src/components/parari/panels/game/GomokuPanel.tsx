"use client";
import {useEffect,useState} from "react";
import type {GameConfig} from "./gameConfig";
import {initialState,advance,computerMove} from "./gomoku.mjs";
const copy={
 ja:["五目並べ","黒","白","の番","の勝ち","引き分け","もう一度","コンピューター思考中","コンピューター対戦","同じ端末で2人対戦"],
 en:["Gomoku","Black","White"," to play"," wins","Draw","Play again","Computer thinking","Computer","Two players · same device"],
 ko:["오목","흑","백"," 차례"," 승리","무승부","다시 하기","컴퓨터 생각 중","컴퓨터 대전","같은 기기에서 2인 대전"],
 "zh-CN":["五子棋","黑","白"," 的回合"," 获胜","平局","再玩一次","电脑思考中","人机对战","同设备双人对战"],
 "zh-TW":["五子棋","黑","白"," 的回合"," 獲勝","平手","再玩一次","電腦思考中","人機對戰","同裝置雙人對戰"],
 es:["Gomoku","Negras","Blancas",": turno",": victoria","Empate","Volver a jugar","Pensando","Computadora","Dos jugadores · mismo dispositivo"],
 "pt-BR":["Gomoku","Pretas","Brancas",": vez",": vitória","Empate","Jogar de novo","Computador pensando","Computador","Dois jogadores · mesmo dispositivo"],
 de:["Gomoku","Schwarz","Weiß"," ist dran"," gewinnt","Unentschieden","Noch einmal","Computer denkt","Computer","Zwei Spieler · ein Gerät"],
 fr:["Gomoku","Noir","Blanc"," à jouer"," gagne","Match nul","Rejouer","L’ordinateur réfléchit","Ordinateur","Deux joueurs · même appareil"],
 it:["Gomoku","Nero","Bianco",": turno",": vittoria","Pareggio","Gioca ancora","Computer in azione","Computer","Due giocatori · stesso dispositivo"],
};
function Board({config,locale}:{config:GameConfig;locale:string}){
 const [s,set]=useState(initialState),c=copy[locale as keyof typeof copy]??copy.en;
 const thinking=!s.winner&&config.mode==="computer"&&s.turn==="W", color=(v:string)=>v==="B"?c[1]:c[2];
 const status=s.winner==="draw"?c[5]:s.winner?color(s.winner)+c[4]:thinking?c[7]:color(s.turn)+c[3];
 useEffect(()=>{if(!thinking)return;const timer=setTimeout(()=>{const i=computerMove(s,config.difficulty);if(i!==null)set(prev=>prev===s?advance(prev,i):prev);},180);return()=>clearTimeout(timer);},[s,thinking,config.difficulty]);
 return <section aria-label={config.title||c[0]} className="mx-auto w-full max-w-lg rounded-xl border border-current/20 p-2 sm:p-4">
 <h3 className="text-center text-lg font-semibold">{config.title||c[0]}</h3><p className="mt-1 text-center text-sm opacity-70">{config.mode==="computer"?c[8]:c[9]}</p><p role="status" aria-live="polite" className="my-3 text-center font-medium">{status}</p>
 <div className="grid w-full rounded bg-[#dcb579] p-1" style={{gridTemplateColumns:"repeat(15,minmax(0,1fr))"}} onKeyDown={e=>{if(["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"," "].includes(e.key))e.stopPropagation();}}>
 {s.board.map((mark,i)=>{const row=Math.floor(i/15),col=i%15;return <button key={i} type="button" aria-label={String.fromCharCode(65+col)+(row+1)+(mark?": "+color(mark):"")} disabled={!!mark||!!s.winner||thinking} onClick={()=>set(prev=>config.mode==="computer"&&prev.turn==="W"?prev:advance(prev,i))} className="relative flex aspect-square min-w-0 items-center justify-center p-[8%] focus-visible:z-10 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-800 enabled:hover:bg-black/10">
 <span aria-hidden="true" className="pointer-events-none absolute top-1/2 h-px bg-[#684a27]" style={{left:col===0?"50%":0,right:col===14?"50%":0}}/><span aria-hidden="true" className="pointer-events-none absolute left-1/2 w-px bg-[#684a27]" style={{top:row===0?"50%":0,bottom:row===14?"50%":0}}/>
 {mark?<span aria-hidden="true" className={"relative aspect-square w-full rounded-full border "+(mark==="B"?"bg-neutral-900 border-neutral-700":"bg-white border-neutral-300")+(s.line.includes(i)?" ring-2 ring-red-500":s.last===i?" ring-1 ring-orange-600":"")}/>:i===112?<span aria-hidden="true" className="relative size-1 rounded-full bg-[#684a27]"/>:null}</button>;})}</div>
 <button type="button" onClick={()=>set(initialState())} className="mt-4 w-full rounded-lg border border-current/25 px-4 py-2 text-sm font-medium">{c[6]}</button></section>;
}
export default function GomokuPanel({config,locale="ja"}:{config:GameConfig;locale?:string}){return <Board key={JSON.stringify([config.id,config.game,config.mode,config.difficulty])} config={config} locale={locale}/>;}
