import assert from "node:assert/strict";
import { initialBoard, result, nextPlayer, play, computerMove } from "../src/components/parari/panels/game/ticTacToe.mjs";
let leaves = 0;
function walk(board) {
  const {winner} = result(board);
  if (winner !== null) {
    assert.notEqual(winner, "X", "hard computer must never lose");
    leaves++;
    return;
  }
  if (nextPlayer(board) === "O") {
    walk(play(board, computerMove(board, "hard")));
    return;
  }
  for (let i = 0; i < 9; i++) if (board[i] === null) walk(play(board, i));
}
walk(initialBoard());
assert.ok(leaves > 0);
let board = initialBoard();
assert.equal(play(board,-1),board);
assert.equal(play(board,1.5),board);
assert.equal(computerMove(board,"easy",()=>0),0);
for (const i of [0,3,1,4,2]) board = play(board,i);
assert.deepEqual(result(board),{winner:"X",line:[0,1,2]});
assert.equal(play(board,8),board);
assert.equal(computerMove(board,"hard"),null);
board = initialBoard();
for (const i of [0,1,2,4,3,5,7,6,8]) board = play(board,i);
assert.equal(result(board).winner,"draw");
assert.equal(computerMove(board),null);
console.log("GAME: tic-tac-toe rules and "+leaves+" hard-AI terminal paths passed.");
