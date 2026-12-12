const directions=[[-1,-1],[-1,0],[-1,1],[0,-1],[0,1],[1,-1],[1,0],[1,1]];
const weights=[100,-25,10,5,5,10,-25,100,-25,-45,1,1,1,1,-45,-25,10,1,5,2,2,5,1,10,5,1,2,1,1,2,1,5,5,1,2,1,1,2,1,5,10,1,5,2,2,5,1,10,-25,-45,1,1,1,1,-45,-25,100,-25,10,5,5,10,-25,100];
export const opposite=color=>color==="B"?"W":"B";
export function initialBoard(){const b=Array(64).fill(null);b[27]=b[36]="W";b[28]=b[35]="B";return b;}
export function flips(board,index,color){
 if(!Number.isInteger(index)||index<0||index>=64||board[index]!==null||(color!=="B"&&color!=="W"))return [];
 const row=Math.floor(index/8),col=index%8,enemy=opposite(color),all=[];
 for(const [dr,dc] of directions){
  let r=row+dr,c=col+dc,line=[];
  while(r>=0&&r<8&&c>=0&&c<8&&board[r*8+c]===enemy){line.push(r*8+c);r+=dr;c+=dc;}
  if(line.length&&r>=0&&r<8&&c>=0&&c<8&&board[r*8+c]===color)all.push(...line);
 }
 return all;
}
export function legalMoves(board,color){const moves=[];for(let i=0;i<64;i++)if(board[i]===null&&flips(board,i,color).length)moves.push(i);return moves;}
export function play(board,index,color){const changed=flips(board,index,color);if(!changed.length)return board;const next=board.slice();next[index]=color;for(const i of changed)next[i]=color;return next;}
export function count(board){let B=0,W=0;for(const cell of board){if(cell==="B")B++;else if(cell==="W")W++;}return {B,W};}
export function initialState(){return {board:initialBoard(),turn:"B",passed:null,last:null};}
export function advance(state,index){
 if(!state.turn)return state;
 const board=play(state.board,index,state.turn);if(board===state.board)return state;
 const enemy=opposite(state.turn);
 if(legalMoves(board,enemy).length)return {board,turn:enemy,passed:null,last:index};
 if(legalMoves(board,state.turn).length)return {board,turn:state.turn,passed:enemy,last:index};
 return {board,turn:null,passed:null,last:index};
}
function value(board,ai){const other=opposite(ai),c=count(board),mine=legalMoves(board,ai).length,theirs=legalMoves(board,other).length,diff=c[ai]-c[other];if(!mine&&!theirs)return Math.sign(diff)*10000+diff;let positional=0;for(let i=0;i<64;i++){if(board[i]===ai)positional+=weights[i];else if(board[i]===other)positional-=weights[i];}return positional+7*(mine-theirs)+(c.B+c.W>48?4:0.2)*diff;}
function search(board,turn,ai,depth,alpha,beta){
 const moves=legalMoves(board,turn);
 if(!moves.length){const other=opposite(turn);return legalMoves(board,other).length?search(board,other,ai,depth,alpha,beta):value(board,ai);}
 if(depth===0)return value(board,ai);
 const max=turn===ai;let best=max?-Infinity:Infinity;
 moves.sort((a,b)=>weights[b]-weights[a]);
 for(const i of moves){const n=search(play(board,i,turn),opposite(turn),ai,depth-1,alpha,beta);if(max){best=Math.max(best,n);alpha=Math.max(alpha,best);}else{best=Math.min(best,n);beta=Math.min(beta,best);}if(beta<=alpha)break;}
 return best;
}
export function computerMove(board,color,difficulty="normal",random=Math.random){
 const moves=legalMoves(board,color);if(!moves.length)return null;
 if(difficulty==="easy")return moves[Math.min(moves.length-1,Math.max(0,Math.floor(random()*moves.length)))];
 let best=-Infinity,chosen=moves[0];const depth=difficulty==="hard"?3:1;
 for(const i of moves){const score=search(play(board,i,color),opposite(color),color,depth-1,best,Infinity);if(score>best){best=score;chosen=i;}}
 return chosen;
}
