import assert from "node:assert/strict";
import {initialState,advance,computerMove,winningLine} from "../src/components/parari/panels/game/gomoku.mjs";
let s=initialState();assert.equal(computerMove(s,"hard"),112);assert.equal(advance(s,-1),s);
for(const i of [0,15,1,16,2,17,3,18,4])s=advance(s,i);
assert.equal(s.winner,"B");assert.equal(s.line.length,5);assert.equal(advance(s,5),s);
for(const line of [[0,15,30,45,60],[0,16,32,48,64],[14,28,42,56,70],[2,3,4,5,6,7]]){const b=Array(225).fill(null);line.forEach(i=>b[i]="W");assert.equal(winningLine(b,line[2],"W").length,line.length);}
const wrap=Array(225).fill(null);[13,14,15,16,17].forEach(i=>wrap[i]="B");assert.equal(winningLine(wrap,15,"B").length,0);
const b=Array(225).fill(null);[110,111,112,113].forEach(i=>b[i]="B");s={...initialState(),board:b,turn:"W"};for(const d of ["easy","normal","hard"])assert.ok([109,114].includes(computerMove(s,d,()=>0)));
s={...s,turn:"B"};assert.ok([109,114].includes(computerMove(s,"hard")));
let games=0;for(let seed=1;seed<=12;seed++){let x=seed;const rand=()=>((x=(Math.imul(x,1664525)+1013904223)>>>0)/4294967296);s=initialState();let moves=0;while(!s.winner){const i=computerMove(s,"easy",rand);assert.ok(Number.isInteger(i)&&s.board[i]===null);const next=advance(s,i);assert.notEqual(next,s);s=next;assert.ok(++moves<=225);}games++;}
console.log("GOMOKU: four directions, overline, boundaries, AI win/block and "+games+" complete games passed.");
