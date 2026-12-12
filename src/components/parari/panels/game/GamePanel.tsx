"use client";

import { useState } from "react";
import type { GameConfig } from "./gameConfig";
import { initialBoard, result, nextPlayer, play, computerMove } from "./ticTacToe.mjs";

// Kept local so importing other panels never loads game copy or game engines.
const copy = {
  ja: ["三目並べ","の番","の勝ち","引き分け","もう一度","マス","コンピューター対戦","2人対戦"],
  en: ["Tic-tac-toe"," to play"," wins","Draw","Play again","Square","Computer","Two players"],
  ko: ["틱택토"," 차례"," 승리","무승부","다시 하기","칸","컴퓨터 대전","2인 대전"],
  "zh-CN": ["井字棋"," 的回合"," 获胜","平局","再玩一次","格","人机对战","双人对战"],
  "zh-TW": ["井字棋"," 的回合"," 獲勝","平手","再玩一次","格","人機對戰","雙人對戰"],
  es: ["Tres en raya",": turno",": victoria","Empate","Volver a jugar","Casilla","Contra la computadora","Dos jugadores"],
  "pt-BR": ["Jogo da velha",": vez",": vitória","Empate","Jogar de novo","Casa","Contra o computador","Dois jogadores"],
  de: ["Tic-Tac-Toe"," ist dran"," gewinnt","Unentschieden","Noch einmal","Feld","Computer","Zwei Spieler"],
  fr: ["Morpion"," à jouer"," gagne","Match nul","Rejouer","Case","Ordinateur","Deux joueurs"],
  it: ["Tris",": turno",": vittoria","Pareggio","Gioca ancora","Casella","Computer","Due giocatori"],
};
function labels(locale: string) {
  return copy[locale as keyof typeof copy] ?? copy.en;
}
function TicTacToe({ config, locale }: { config: GameConfig; locale: string }) {
  const [board, setBoard] = useState(initialBoard);
  const [title, turn, won, draw, reset, square, computer, local] = labels(locale);
  const outcome = result(board);
  const status = outcome.winner === "draw" ? draw : outcome.winner ? outcome.winner + won : nextPlayer(board) + turn;
  function move(index: number) {
    // Keep randomness outside React state updater (Strict Mode may replay it).
    const randomValues = [Math.random(), Math.random()];
    setBoard(previous => {
      if (config.mode === "computer" && nextPlayer(previous) !== "X") return previous;
      const next = play(previous, index);
      if (next === previous || config.mode !== "computer" || result(next).winner !== null) return next;
      let randomIndex = 0;
      const aiIndex = computerMove(next, config.difficulty, () => randomValues[randomIndex++] ?? randomValues[1]);
      return aiIndex === null ? next : play(next, aiIndex);
    });
  }
  return (
    <section aria-label={config.title || title} className="mx-auto w-full max-w-sm rounded-xl border border-current/20 p-4">
      <h3 className="text-center text-lg font-semibold">{config.title || title}</h3>
      <p className="mt-1 text-center text-sm opacity-70">{config.mode === "computer" ? computer : local}</p>
      <p role="status" aria-live="polite" className="my-3 text-center font-medium">{status}</p>
      <div className="grid grid-cols-3 gap-2">
        {board.map((mark, index) => (
          <button key={index} type="button"
            aria-label={square + " " + (index+1) + (mark ? ": " + mark : "")}
            disabled={mark !== null || outcome.winner !== null}
            onClick={() => move(index)}
            className={"aspect-square min-h-11 rounded-lg border border-current/25 text-3xl font-bold focus-visible:outline focus-visible:outline-2 " + (outcome.line.includes(index) ? "bg-emerald-500/20" : "hover:bg-current/5")}>
            {mark}
          </button>
        ))}
      </div>
      <button type="button" onClick={() => setBoard(initialBoard())} className="mt-4 w-full rounded-lg border border-current/25 px-4 py-2 text-sm font-medium">{reset}</button>
    </section>
  );
}
export default function GamePanel({config, locale="ja"}: { config: GameConfig; locale?: string }) {
  // Remount only this game's transient state when author changes rules or panel ID.
  return <TicTacToe key={JSON.stringify([config.id,config.game,config.mode,config.difficulty])} config={config} locale={locale}/>;
}
