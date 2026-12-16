import assert from "node:assert/strict";
import {seededRandom,adjacent,solvedSlide,slideWon,slideTile,newSlide,newMemory,flipCard,hideMismatch,memoryWon,collapse,shiftBoard,newMerge,moveMerge,mergeWon,mergeOver} from "../src/components/parari/panels/game/soloGames.mjs";
function isSolvable(board){
 const values=board.filter(Boolean);let inversions=0;
 for(let i=0;i<values.length;i++)for(let j=i+1;j<values.length;j++)if(values[i]>values[j])inversions++;
 return (inversions+4-Math.floor(board.indexOf(0)/4))%2===1;
}
for(const difficulty of ["easy","normal","hard"]){
 for(let i=0;i<100;i++){
  const b=newSlide(difficulty,seededRandom(i));
  assert.deepEqual([...b].sort((a,b)=>a-b),Array.from({length:16},(_,i)=>i));
  assert.ok(isSolvable(b));assert.ok(!slideWon(b));
  const blank=b.indexOf(0);assert.strictEqual(slideTile(b,blank),b);
  const valid=b.findIndex((_,i)=>adjacent(i,blank));
  const next=slideTile(b,valid);assert.equal(next[valid],0);assert.equal(next[blank],b[valid]);assert.deepEqual(slideTile(next,blank),b);
 }
 const m=newMemory(difficulty,seededRandom("test"+difficulty));let state=m;
 const pairs=difficulty==="easy"?4:difficulty==="normal"?6:8;
 assert.equal(state.cards.length,pairs*2);
 for(let v=0;v<pairs;v++)assert.equal(state.cards.filter(x=>x===v).length,2);
 const first=0,wrong=state.cards.findIndex(v=>v!==state.cards[first]);
 state=flipCard(state,first);assert.equal(state.open.length,1);assert.strictEqual(flipCard(state,first),state);
 state=flipCard(state,wrong);assert.equal(state.attempts,1);assert.strictEqual(flipCard(state,2),state);
 state=hideMismatch(state);assert.deepEqual(state.open,[]);
 for(let v=0;v<pairs;v++){
  const indexes=state.cards.map((x,i)=>x===v?i:-1).filter(i=>i>=0);
  state=flipCard(flipCard(state,indexes[0]),indexes[1]);
  assert.strictEqual(flipCard(state,indexes[0]),state);
 }
 assert.ok(memoryWon(state));assert.equal(state.attempts,pairs+1);assert.deepEqual(m.matched,[]);
}
assert.ok(slideWon(slideTile(slideTile(solvedSlide(),14),15)));
assert.deepEqual(collapse([2,2,2,2]),{line:[4,4,0,0],score:8});
assert.deepEqual(collapse([2,2,4,0]),{line:[4,4,0,0],score:4});
assert.deepEqual(collapse([4,0,4,4]),{line:[8,4,0,0],score:8});
const board=[2,0,2,0, 2,0,2,0, 0,0,0,0, 0,0,0,0];
assert.deepEqual(shiftBoard(board,"left").board,[4,0,0,0,4,0,0,0,0,0,0,0,0,0,0,0]);
assert.deepEqual(shiftBoard(board,"right").board,[0,0,0,4,0,0,0,4,0,0,0,0,0,0,0,0]);
assert.deepEqual(shiftBoard(board,"up").board,[4,0,4,0,0,0,0,0,0,0,0,0,0,0,0,0]);
assert.deepEqual(shiftBoard(board,"down").board,[0,0,0,0,0,0,0,0,0,0,0,0,4,0,4,0]);
const blocked=[2,4,2,4,4,2,4,2,2,4,2,4,4,2,4,2];
assert.ok(mergeOver(blocked));assert.ok(!mergeOver(board));assert.ok(mergeWon([2048]));
const end={board:blocked,score:0};assert.strictEqual(moveMerge(end,"left"),end);
const next=moveMerge({board,score:4},"left",()=>0);
assert.equal(next.score,12);assert.equal(next.board.filter(Boolean).length,3);
for(let i=0;i<100;i++){
 const rng=seededRandom("merge"+i);let s=newMerge(rng);
 assert.equal(s.board.filter(Boolean).length,2);
 for(let j=0;j<1000&&!mergeOver(s.board);j++){
  const d=["left","right","up","down"][Math.floor(rng()*4)];
  const n=moveMerge(s,d,rng);assert.ok(n.score>=s.score);
  if(n!==s){const sum=b=>b.reduce((a,v)=>a+v,0);assert.ok([2,4].includes(sum(n.board)-sum(s.board)));}
  assert.ok(n.board.every(v=>v===0||Number.isInteger(Math.log2(v))));
  s=n;
 }
}
console.log("Solo GAME: 300 solvable slide boards, memory matching/lock/reset rules and 100 number-merge sessions passed.");
