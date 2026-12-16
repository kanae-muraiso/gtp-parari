// Pure engines. No browser, database or author SSOT dependencies.
export function seededRandom(seed) {
  let n=2166136261;
  for (const ch of String(seed)) n=Math.imul(n^ch.charCodeAt(0),16777619);
  return () => { n=(Math.imul(n,1664525)+1013904223)>>>0; return n/4294967296; };
}
function pick(items,rng) { return items[Math.floor(rng()*items.length)]; }
export function adjacent(a,b) {
 return Math.abs(Math.floor(a/4)-Math.floor(b/4))+Math.abs(a%4-b%4)===1;
}
export const solvedSlide=()=>Array.from({length:16},(_,i)=>(i+1)%16);
export const slideWon=board=>board.every((v,i)=>v===(i+1)%16);
export function slideTile(board,index) {
 const blank=board.indexOf(0);
 if (!Number.isInteger(index)||index<0||index>=16||!adjacent(index,blank)) return board;
 const next=board.slice(); [next[blank],next[index]]=[next[index],next[blank]]; return next;
}
export function newSlide(difficulty,rng=Math.random) {
 let board=solvedSlide(),last=-1;
 const steps=difficulty==="easy"?35:difficulty==="hard"?120:70;
 // Walk from solved using only legal moves. Every generated board is solvable.
 for(let i=0;i<steps;i++){
  const blank=board.indexOf(0),moves=board.map((_,j)=>j).filter(j=>j!==last&&adjacent(j,blank));
  board=slideTile(board,pick(moves,rng));last=blank;
 }
 if(slideWon(board)) board=slideTile(board,14);
 return board;
}
export function newMemory(difficulty,rng=Math.random) {
 const pairs=difficulty==="easy"?4:difficulty==="hard"?8:6;
 const cards=Array.from({length:pairs*2},(_,i)=>i%pairs);
 for(let i=cards.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[cards[i],cards[j]]=[cards[j],cards[i]];}
 return {cards,open:[],matched:[],attempts:0};
}
export function flipCard(state,index) {
 if(!Number.isInteger(index)||index<0||index>=state.cards.length||state.open.length>=2||state.matched.includes(index)||state.open.includes(index)) return state;
 if(state.open.length===0)return {...state,open:[index]};
 const first=state.open[0],attempts=state.attempts+1;
 return state.cards[first]===state.cards[index]
  ? {...state,open:[],matched:[...state.matched,first,index],attempts}
  : {...state,open:[first,index],attempts};
}
export const hideMismatch=state=>state.open.length===2?{...state,open:[]}:state;
export const memoryWon=state=>state.matched.length===state.cards.length;
// Collapse each line towards the movement edge, with one merge per tile per move.
export function collapse(line) {
 const values=line.filter(Boolean),out=[];let score=0;
 for(let i=0;i<values.length;i++){
  let v=values[i];if(v===values[i+1]){v*=2;i++;score+=v;}out.push(v);
 }
 while(out.length<4)out.push(0);
 return {line:out,score};
}
export function shiftBoard(board,direction) {
 if(!["left","right","up","down"].includes(direction))return {board,score:0,moved:false};
 const next=board.slice();let score=0;
 for (let i=0;i<4;i++){
  const indexes=Array.from({length:4},(_,j)=>direction==="left"?i*4+j:direction==="right"?i*4+3-j:direction==="up"?j*4+i:(3-j)*4+i);
  const row=collapse(indexes.map(j=>board[j]));score+=row.score;
  indexes.forEach((j,k)=>{next[j]=row.line[k];});
 }
 const moved=next.some((v,i)=>v!==board[i]);
 return {board:moved?next:board,score,moved};
}
export function spawnTile(board,rng=Math.random) {
 const empty=board.map((v,i)=>v===0?i:-1).filter(i=>i>=0);
 if(!empty.length)return board;
 const next=board.slice();next[pick(empty,rng)]=rng()<0.9?2:4;return next;
}
export const mergeTarget=2048;
export const mergeWon=board=>board.some(v=>v>=mergeTarget);
export const mergeOver=board=>!["left","right","up","down"].some(d=>shiftBoard(board,d).moved);
export function newMerge(rng=Math.random){
 return {board:spawnTile(spawnTile(Array(16).fill(0),rng),rng),score:0};
}
export function moveMerge(state,direction,rng=Math.random){
 const move=shiftBoard(state.board,direction);
 if(!move.moved)return state;
 return {board:spawnTile(move.board,rng),score:state.score+move.score};
}
