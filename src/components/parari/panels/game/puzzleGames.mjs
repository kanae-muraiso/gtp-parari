// Pure solo puzzle engines. Reader play state is never part of GAME SSOT.
import {seededRandom} from "./soloGames.mjs";
const shuffled=(items,rng)=>{const a=[...items];for(let i=a.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;};
const range=n=>Array.from({length:n},(_,i)=>i);
const validIndex=(i,n)=>Number.isInteger(i)&&i>=0&&i<n;

// Sudoku: count solutions using bit masks and minimum remaining values.
const FULL=0x1ff, box=i=>Math.floor(i/27)*3+Math.floor((i%9)/3);
export function countSudokuSolutions(input,limit=2){
 if(!Array.isArray(input)||input.length!==81||input.some(n=>!Number.isInteger(n)||n<0||n>9)||limit<1)return 0;
 const board=input.slice(),rows=Array(9).fill(0),cols=Array(9).fill(0),boxes=Array(9).fill(0);
 for(let i=0;i<81;i++){const n=board[i];if(!n)continue;const r=Math.floor(i/9),c=i%9,b=box(i),bit=1<<(n-1);if((rows[r]|cols[c]|boxes[b])&bit)return 0;rows[r]|=bit;cols[c]|=bit;boxes[b]|=bit;}
 let count=0;
 function solve(){
  let best=-1,mask=0,bestN=10;
  for(let i=0;i<81;i++){
   if(board[i])continue;
   const choices=FULL&~(rows[Math.floor(i/9)]|cols[i%9]|boxes[box(i)]);
   if(!choices)return;
   let n=0;for(let bits=choices;bits;bits&=bits-1)n++;
   if(n<bestN){best=i;mask=choices;bestN=n;if(n===1)break;}
  }
  if(best<0){count++;return;}
  const r=Math.floor(best/9),c=best%9,b=box(best);
  for(let choices=mask;choices&&count<limit;choices&=choices-1){
   const bit=choices&-choices;
   board[best]=32-Math.clz32(bit);rows[r]|=bit;cols[c]|=bit;boxes[b]|=bit;
   solve();
   board[best]=0;rows[r]^=bit;cols[c]^=bit;boxes[b]^=bit;
  }
 }
 solve();return count;
}
export function newSudoku(difficulty,rng=Math.random){
 // A valid solved grid permuted across bands, stacks, rows, columns and digits.
 const group=()=>shuffled([0,1,2],rng).flatMap(g=>shuffled([0,1,2],rng).map(i=>g*3+i));
 const rows=group(),cols=group(),digits=shuffled([1,2,3,4,5,6,7,8,9],rng);
 const solution=rows.flatMap(r=>cols.map(c=>digits[(3*r+Math.floor(r/3)+c)%9]));
 const givens=solution.slice(),target=difficulty==="easy"?40:difficulty==="hard"?28:34;
 let clues=81;
 for(const i of shuffled(range(81),rng)){
  if(clues<=target)break;
  const original=givens[i];givens[i]=0;
  if(countSudokuSolutions(givens)===1)clues--;else givens[i]=original;
 }
 return {givens,solution,board:givens.slice(),hints:0};
}
export const sudokuWon=s=>s.board.every((n,i)=>n===s.solution[i]);
export function sudokuSet(s,index,value){
 if(!validIndex(index,81)||!Number.isInteger(value)||value<0||value>9||s.givens[index]||sudokuWon(s)||s.board[index]===value)return s;
 const board=s.board.slice();board[index]=value;return {...s,board};
}
export function sudokuHint(s,index){
 if(sudokuWon(s))return s;
 const i=validIndex(index,81)&&!s.givens[index]&&s.board[index]!==s.solution[index]?index:s.board.findIndex((n,j)=>n!==s.solution[j]);
 if(i<0)return s;
 return {...sudokuSet(s,i,s.solution[i]),hints:s.hints+1};
}
export function sudokuConflicts(board){
 const conflicts=new Set();
 for(let i=0;i<81;i++)if(board[i])for(let j=i+1;j<81;j++)if(board[i]===board[j]&&(Math.floor(i/9)===Math.floor(j/9)||i%9===j%9||box(i)===box(j))){conflicts.add(i);conflicts.add(j);}
 return conflicts;
}

// Mine puzzle: the first revealed square and its neighbors are always safe.
export function mineNeighbors(index,size){
 if(!validIndex(index,size*size))return [];
 const row=Math.floor(index/size),col=index%size,result=[];
 for(let dr=-1;dr<=1;dr++)for(let dc=-1;dc<=1;dc++){const r=row+dr,c=col+dc;if((dr||dc)&&r>=0&&r<size&&c>=0&&c<size)result.push(r*size+c);}
 return result;
}
export function newMines(difficulty,seed=String(Math.random())){
 const size=difficulty==="easy"?8:difficulty==="hard"?10:9,mineCount=difficulty==="easy"?8:difficulty==="hard"?18:12;
 return {size,mineCount,seed,mines:null,counts:null,revealed:[],flags:[],outcome:"playing"};
}
export function toggleMineFlag(state,index){
 if(!validIndex(index,state.size*state.size)||state.outcome!=="playing"||state.revealed.includes(index))return state;
 if(state.flags.includes(index))return {...state,flags:state.flags.filter(i=>i!==index)};
 if(state.flags.length>=state.mineCount)return state;
 return {...state,flags:[...state.flags,index]};
}
export function revealMineCell(state,index){
 if(!validIndex(index,state.size*state.size)||state.outcome!=="playing"||state.flags.includes(index)||state.revealed.includes(index))return state;
 const {size,mineCount}=state;
 let {mines,counts}=state;
 if(!mines){
  const safe=new Set([index,...mineNeighbors(index,size)]);
  mines=shuffled(range(size*size).filter(i=>!safe.has(i)),seededRandom(state.seed)).slice(0,mineCount);
  const mineSet=new Set(mines);
  counts=range(size*size).map(i=>mineNeighbors(i,size).filter(j=>mineSet.has(j)).length);
 }
 const mineSet=new Set(mines),base={...state,mines,counts};
 if(mineSet.has(index))return {...base,revealed:[...state.revealed,index],outcome:"lost"};
 const revealed=new Set(state.revealed),flags=new Set(state.flags),queue=[index];
 for(let q=0;q<queue.length;q++){
  const i=queue[q];if(revealed.has(i)||flags.has(i)||mineSet.has(i))continue;
  revealed.add(i);
  if(counts[i]===0)for(const j of mineNeighbors(i,size))if(!revealed.has(j))queue.push(j);
 }
 return {...base,revealed:[...revealed],outcome:revealed.size===size*size-mineCount?"won":"playing"};
}

// Word search: standard English vocabulary, selected endpoints form one straight line.
// The generator may share matching letters but never overwrites a conflicting word.
const WORD_BANKS={
 easy:["APPLE","BEAR","BIRD","BOOK","CAKE","CLOUD","FISH","FLOWER","HOUSE","LEAF","MOON","OCEAN","RAIN","STAR","TREE"],
 normal:["BRIDGE","CAMERA","CASTLE","DESERT","FOREST","GARDEN","HARBOR","ISLAND","JOURNEY","MARKET","MUSEUM","PLANET","RIVER","SCHOOL","SUNSET","WINDOW"],
 hard:["ADVENTURE","BALANCE","CULTURE","DIAMOND","DISCOVER","HORIZON","LIBRARY","MOUNTAIN","NOTEBOOK","ORCHESTRA","PAINTER","RAINBOW","SCIENCE","TREASURE","UNIVERSE","WATERFALL"]
};
const directions=[[0,1],[1,0],[1,1],[1,-1],[0,-1],[-1,0],[-1,-1],[-1,1]];
function placement(start,dr,dc,length,size){
 const r=Math.floor(start/size),c=start%size,endR=r+(length-1)*dr,endC=c+(length-1)*dc;
 if(endR<0||endR>=size||endC<0||endC>=size)return null;
 return range(length).map(i=>(r+i*dr)*size+c+i*dc);
}
export function wordPath(a,b,size){
 if(!validIndex(a,size*size)||!validIndex(b,size*size)||a===b)return null;
 const dr=Math.floor(b/size)-Math.floor(a/size),dc=b%size-a%size;
 if(dr&&dc&&Math.abs(dr)!==Math.abs(dc))return null;
 return placement(a,Math.sign(dr),Math.sign(dc),Math.max(Math.abs(dr),Math.abs(dc))+1,size);
}
export function newWordSearch(difficulty,rng=Math.random){
 const level=difficulty==="easy"||difficulty==="hard"?difficulty:"normal";
 const size=level==="easy"?8:level==="hard"?11:9,count=level==="easy"?5:level==="hard"?9:7;
 const words=shuffled(WORD_BANKS[level],rng).slice(0,count).sort((a,b)=>b.length-a.length),dirs=level==="easy"?directions.slice(0,4):directions;
 let grid,paths;
 for(let attempt=0;attempt<8;attempt++){
  grid=Array(size*size).fill("");paths={};
  for(const word of words){
   const possible=[];
   for(let i=0;i<grid.length;i++)for(const [dr,dc] of dirs){
    const path=placement(i,dr,dc,word.length,size);
    if(path&&path.every((p,k)=>!grid[p]||grid[p]===word[k]))possible.push(path);
   }
   if(!possible.length)break;
   const chosen=possible[Math.floor(rng()*possible.length)];
   paths[word]=chosen;chosen.forEach((p,k)=>{grid[p]=word[k];});
  }
  if(Object.keys(paths).length===words.length)break;
 }
 // Guaranteed bounded fallback; all words fit in separate rows.
 if(Object.keys(paths).length!==words.length){
  grid=Array(size*size).fill("");paths={};
  words.forEach((word,row)=>{const start=row*size;const path=range(word.length).map(i=>start+i);paths[word]=path;path.forEach((p,k)=>{grid[p]=word[k];});});
 }
 grid=grid.map(letter=>letter||String.fromCharCode(65+Math.floor(rng()*26)));
 return {size,grid,words:words.slice().sort(),paths,anchor:null,found:[],feedback:""};
}
export const wordSearchWon=s=>s.found.length===s.words.length;
export function selectWordCell(s,index){
 if(!validIndex(index,s.grid.length)||wordSearchWon(s))return s;
 if(s.anchor===null)return {...s,anchor:index,feedback:""};
 if(s.anchor===index)return {...s,anchor:null,feedback:""};
 const path=wordPath(s.anchor,index,s.size);
 if(!path)return {...s,anchor:null,feedback:"miss"};
 const text=path.map(i=>s.grid[i]).join(""),reverse=[...text].reverse().join("");
 const word=s.words.find(w=>w===text||w===reverse);
 if(!word)return {...s,anchor:null,feedback:"miss"};
 if(s.found.some(f=>f.word===word))return {...s,anchor:null,feedback:""};
 return {...s,anchor:null,feedback:"",found:[...s.found,{word,path}]};
}
