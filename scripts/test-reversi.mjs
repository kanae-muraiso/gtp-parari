import assert from "node:assert/strict";
import {initialBoard,initialState,flips,legalMoves,play,advance,count,computerMove} from "../src/components/parari/panels/game/reversi.mjs";
const board=initialBoard();assert.deepEqual(count(board),{B:2,W:2});assert.deepEqual(legalMoves(board,"B"),[19,26,37,44]);assert.deepEqual(flips(board,19,"B"),[27]);assert.equal(play(board,0,"B"),board);assert.equal(play(board,64,"B"),board);assert.deepEqual(count(play(board,19,"B")),{B:4,W:1});assert.deepEqual(count(board),{B:2,W:2});
const multi=Array(64).fill(null);for(const i of [18,20,34,36,11,25,29,43])multi[i]="B";for(const i of [19,26,28,35])multi[i]="W";assert.equal(flips(multi,27,"B").length,4);
let passes=0,ends=0;
for(let seed=1;seed<=80;seed++){
 let x=seed;const rand=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296);
 let s=initialState(),steps=0;
 while(s.turn){
  const choices=legalMoves(s.board,s.turn);assert.ok(choices.length);const move=computerMove(s.board,s.turn,"easy",rand);assert.ok(choices.includes(move));
  const before=count(s.board),next=advance(s,move),after=count(next.board);assert.equal(after.B+after.W,before.B+before.W+1);if(next.passed){passes++;assert.equal(legalMoves(next.board,next.passed).length,0);assert.equal(next.turn,s.turn);}s=next;assert.ok(++steps<=60);
 }
 assert.equal(legalMoves(s.board,"B").length,0);assert.equal(legalMoves(s.board,"W").length,0);assert.equal(advance(s,0),s);ends++;
}
assert.ok(passes>0);
for(const difficulty of ["easy","normal","hard"]){const move=computerMove(board,"B",difficulty,()=>0);assert.ok(legalMoves(board,"B").includes(move));}
const corner=Array(64).fill(null);corner[1]="W";corner[2]="B";assert.equal(computerMove(corner,"B","hard"),0);
console.log("REVERSI: "+ends+" complete games, "+passes+" forced passes, multi-direction flips, legal AI and terminal state passed.");
