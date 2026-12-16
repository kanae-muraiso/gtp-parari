import assert from "node:assert/strict";
import {seededRandom} from "../src/components/parari/panels/game/soloGames.mjs";
import {countSudokuSolutions,newSudoku,sudokuSet,sudokuHint,sudokuWon,sudokuConflicts,mineNeighbors,newMines,toggleMineFlag,revealMineCell,newWordSearch,wordPath,selectWordCell,wordSearchWon} from "../src/components/parari/panels/game/puzzleGames.mjs";
const levels=["easy","normal","hard"];
assert.equal(countSudokuSolutions(Array(81).fill(0)),2);
assert.equal(countSudokuSolutions(Array(81).fill(1)),0);
assert.equal(countSudokuSolutions([1]),0);
assert.deepEqual(mineNeighbors(0,8),[1,8,9]);
assert.equal(mineNeighbors(10,8).length,8);
assert.equal(wordPath(0,11,9),null);
assert.deepEqual(wordPath(0,20,9),[0,10,20]);
assert.deepEqual(wordPath(20,0,9),[20,10,0]);
let sudokuTests=0,mineTests=0,wordTests=0;
for(const level of levels){
 for(let seed=0;seed<100;seed++){
  const puzzle=newSudoku(level,seededRandom(seed));
  assert.equal(countSudokuSolutions(puzzle.givens),1);
  assert.equal(countSudokuSolutions(puzzle.solution),1);
  assert.ok(puzzle.givens.every((v,i)=>!v||v===puzzle.solution[i]));
  assert.ok(puzzle.givens.filter(Boolean).length<=(level==="easy"?43:level==="normal"?37:31));
  assert.ok(puzzle.givens.filter(Boolean).length>=(level==="easy"?40:level==="normal"?34:28));
  const blank=puzzle.givens.indexOf(0),given=puzzle.givens.findIndex(Boolean);
  assert.strictEqual(sudokuSet(puzzle,given,0),puzzle);
  assert.strictEqual(sudokuSet(puzzle,blank,10),puzzle);
  const wrong=puzzle.solution[Math.floor(blank/9)*9+(blank%9+1)%9];
  const trial=sudokuSet(puzzle,blank,wrong);
  assert.equal(trial.board[blank],wrong);assert.equal(puzzle.board[blank],0);
  assert.equal(sudokuSet(trial,blank,0).board[blank],0);
  const hint=sudokuHint(trial,blank);
  assert.equal(hint.hints,1);assert.equal(hint.board[blank],puzzle.solution[blank]);
  let solved=puzzle;
  for(let i=0;i<81;i++)solved=sudokuSet(solved,i,puzzle.solution[i]);
  assert.ok(sudokuWon(solved));assert.equal(sudokuConflicts(solved.board).size,0);
  assert.strictEqual(sudokuHint(solved,0),solved);
  const duplicate=solved.board.slice();duplicate[0]=duplicate[1];assert.ok(sudokuConflicts(duplicate).has(0));
  sudokuTests++;

  let mineState=newMines(level,String(seed));
  const first=seed%(mineState.size**2),flag=(first+1)%(mineState.size**2);
  assert.equal(mineState.mines,null);
  const flagged=toggleMineFlag(mineState,first);assert.strictEqual(revealMineCell(flagged,first),flagged);
  assert.deepEqual(toggleMineFlag(flagged,first).flags,[]);
  mineState=toggleMineFlag(mineState,flag);
  const started=revealMineCell(mineState,first);
  assert.equal(started.mines.length,mineState.mineCount);
  assert.equal(new Set(started.mines).size,started.mineCount);
  assert.ok([first,...mineNeighbors(first,started.size)].every(i=>!started.mines.includes(i)));
  assert.ok(started.revealed.includes(first));assert.ok(!started.revealed.includes(flag));
  assert.ok(started.revealed.every(i=>!started.mines.includes(i)));
  assert.equal(started.counts[first],0);
  for(let i=0;i<started.counts.length;i++)assert.equal(started.counts[i],mineNeighbors(i,started.size).filter(j=>started.mines.includes(j)).length);
  if(started.outcome==="playing"){
   assert.strictEqual(toggleMineFlag(started,first),started);
   const hit=started.mines.find(i=>!started.flags.includes(i));const lost=revealMineCell(started,hit);
   assert.equal(lost.outcome,"lost");assert.strictEqual(revealMineCell(lost,first),lost);assert.strictEqual(toggleMineFlag(lost,hit),lost);
  }
  let complete=toggleMineFlag(started,flag);
  for(let i=0;i<complete.size**2;i++)if(!complete.mines.includes(i))complete=revealMineCell(complete,i);
  assert.equal(complete.outcome,"won");assert.equal(complete.revealed.length,complete.size**2-complete.mineCount);
  mineTests++;

  const wordGame=newWordSearch(level,seededRandom(seed));
  assert.equal(wordGame.words.length,level==="easy"?5:level==="normal"?7:9);
  assert.equal(wordGame.grid.length,wordGame.size**2);assert.ok(wordGame.grid.every(c=>/^[A-Z]$/.test(c)));
  assert.equal(new Set(wordGame.words).size,wordGame.words.length);
  assert.strictEqual(selectWordCell(wordGame,-1),wordGame);
  let words=wordGame;
  for(const word of wordGame.words){
   const path=wordGame.paths[word];assert.equal(path.map(i=>words.grid[i]).join(""),word);
   assert.deepEqual(wordPath(path[0],path.at(-1),words.size),path);
   // Each word may be selected in either order, with no duplicate points.
   words=selectWordCell(selectWordCell(words,path.at(-1)),path[0]);
   assert.ok(words.found.some(f=>f.word===word));
   const count=words.found.length;
   words=selectWordCell(selectWordCell(words,path[0]),path.at(-1));
   assert.equal(words.found.length,count);
  }
  assert.ok(wordSearchWon(words));assert.equal(words.found.length,wordGame.words.length);assert.equal(wordGame.found.length,0);
  wordTests++;
 }
}
const cancel=newWordSearch("hard",()=>0);
assert.equal(cancel.words.length,Object.keys(cancel.paths).length);
assert.equal(selectWordCell(selectWordCell(cancel,0),0).anchor,null);
console.log(`PUZZLES: ${sudokuTests} unique Sudoku, hint/input rules; ${mineTests} mine sessions, safe opening/flags/flood/win/loss; ${wordTests} word searches, complete placement and both endpoint orders passed.`);
