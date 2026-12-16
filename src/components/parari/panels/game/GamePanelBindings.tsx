"use client";
import { lazy, Suspense } from "react";
import type { PanelEditorProps, PanelRendererProps } from "../panelDefinitionTypes";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { GAME_IDS, isSoloGame, isPuzzleGame, serializeGamePanel, type GameConfig } from "./gameConfig";
import {soloGameCopy} from "./soloGameCopy";
import {puzzleGameCopy} from "./puzzleGameCopy";
const GamePanel = lazy(() => import("./GamePanel"));
const ReversiPanel = lazy(() => import("./ReversiPanel"));
const GomokuPanel = lazy(() => import("./GomokuPanel"));
const SoloGamePanel = lazy(() => import("./SoloGamePanel"));
const PuzzleGamePanel = lazy(() => import("./PuzzleGamePanel"));
const gomokuNames={ja:"五目並べ",en:"Gomoku",ko:"오목","zh-CN":"五子棋","zh-TW":"五子棋",es:"Gomoku","pt-BR":"Gomoku",de:"Gomoku",fr:"Gomoku",it:"Gomoku"};
const localModeNames={ja:"同じ端末で2人対戦",en:"Two players (same device)",ko:"같은 기기에서 2인 대전","zh-CN":"同设备双人对战","zh-TW":"同裝置雙人對戰",es:"Dos jugadores (mismo dispositivo)","pt-BR":"Dois jogadores (mesmo dispositivo)",de:"Zwei Spieler (ein Gerät)",fr:"Deux joueurs (même appareil)",it:"Due giocatori (stesso dispositivo)"};
const reversiNames={ja:"リバーシ",en:"Reversi",ko:"리버시","zh-CN":"黑白棋","zh-TW":"黑白棋",es:"Reversi","pt-BR":"Reversi",de:"Reversi",fr:"Reversi",it:"Reversi"};
const gameLabels={ja:"ゲーム",en:"Game",ko:"게임","zh-CN":"游戏","zh-TW":"遊戲",es:"Juego","pt-BR":"Jogo",de:"Spiel",fr:"Jeu",it:"Gioco"};
const labels = {
 ja:["三目並べ","タイトル","対戦方式","コンピューター","2人対戦","難易度","やさしい","普通","難しい","読み込み中"],
 en:["Tic-tac-toe","Title","Mode","Computer","Two players","Difficulty","Easy","Normal","Hard","Loading"],
 ko:["틱택토","제목","대전 방식","컴퓨터","2인 대전","난이도","쉬움","보통","어려움","로딩 중"],
 "zh-CN":["井字棋","标题","对战方式","电脑","双人对战","难度","简单","普通","困难","加载中"],
 "zh-TW":["井字棋","標題","對戰方式","電腦","雙人對戰","難度","簡單","普通","困難","載入中"],
 es:["Tres en raya","Título","Modo","Computadora","Dos jugadores","Dificultad","Fácil","Normal","Difícil","Cargando"],
 "pt-BR":["Jogo da velha","Título","Modo","Computador","Dois jogadores","Dificuldade","Fácil","Normal","Difícil","Carregando"],
 de:["Tic-Tac-Toe","Titel","Modus","Computer","Zwei Spieler","Schwierigkeit","Leicht","Normal","Schwer","Lädt"],
 fr:["Morpion","Titre","Mode","Ordinateur","Deux joueurs","Difficulté","Facile","Normal","Difficile","Chargement"],
 it:["Tris","Titolo","Modalità","Computer","Due giocatori","Difficoltà","Facile","Normale","Difficile","Caricamento"],
};
export function GamePanelRenderer({data}: PanelRendererProps<GameConfig>) {
 const {locale}=usePreferredUiLocale(), c=labels[locale]??labels.en;
 const Component=isPuzzleGame(data.game)?PuzzleGamePanel:isSoloGame(data.game)?SoloGamePanel:data.game==="gomoku"?GomokuPanel:data.game==="reversi"?ReversiPanel:GamePanel;
 return <Suspense fallback={<p role="status" className="py-4 text-center text-sm">{c[9]}</p>}><Component config={data} locale={locale}/></Suspense>;
}
export function GamePanelEditor({data,block,onChangeRaw}: PanelEditorProps<GameConfig>) {
 const {locale}=usePreferredUiLocale(), c=labels[locale]??labels.en;
 const change=(patch:Partial<GameConfig>)=>onChangeRaw?.(serializeGamePanel({...data,...patch}));
 const solo=isSoloGame(data.game), soloCopy=soloGameCopy(locale), puzzleCopy=puzzleGameCopy(locale);
 const input="w-full rounded-lg border border-current/25 bg-transparent px-3 py-2";
 return <div className="space-y-3">
  <label className="block text-sm">{gameLabels[locale]??gameLabels.en}<select className={input} value={data.game} onChange={e=>change({game:e.target.value as GameConfig["game"]})}>{GAME_IDS.map(id=><option key={id} value={id}>{id==="sudoku"?puzzleCopy.sudoku:id==="minesweeper"?puzzleCopy.mines:id==="word-search"?puzzleCopy.wordSearch:id==="slide-15"?soloCopy.slide:id==="memory"?soloCopy.memory:id==="number-merge"?soloCopy.merge:id==="gomoku"?gomokuNames[locale]??gomokuNames.en:id==="reversi"?reversiNames[locale]??reversiNames.en:c[0]}</option>)}</select></label>
  <label className="block text-sm">{c[1]}<input className={input} maxLength={120} value={data.title} onChange={e=>change({title:e.target.value})}/></label>
  {!solo&&<label className="block text-sm">{c[2]}<select className={input} value={data.mode} onChange={e=>change({mode:e.target.value as GameConfig["mode"]})}><option value="computer">{c[3]}</option><option value="local">{localModeNames[locale]??localModeNames.en}</option></select></label>}
  {(solo?data.game!=="number-merge":data.mode==="computer")&&<label className="block text-sm">{c[5]}<select className={input} value={data.difficulty} onChange={e=>change({difficulty:e.target.value as GameConfig["difficulty"]})}><option value="easy">{c[6]}</option><option value="normal">{c[7]}</option><option value="hard">{c[8]}</option></select></label>}
  <GamePanelRenderer block={block} data={data}/>
 </div>;
}
