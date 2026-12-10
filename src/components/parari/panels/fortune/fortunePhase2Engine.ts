import {dayKey,hash,zodiac, type Day} from "./fortuneEngine";
export const TAROT_COUNT=22;
// Rider–Waite–Smith major arcana sequence, upright only.
export const tarotThemes=[0,4,3,1,1,5,2,4,4,3,0,5,3,0,1,3,0,4,3,4,5,1] as const;
export function tarotReading(seed:string,choice:number){
 if(!Number.isInteger(choice)||choice<0||choice>2)throw new Error("Invalid card");
 const deck=Array.from({length:TAROT_COUNT},(_,i)=>i);
 // A partial Fisher–Yates shuffle, so the three choices are distinct.
 for(let i=0;i<3;i++){const j=i+hash(seed+"|"+i)%(deck.length-i);[deck[i],deck[j]]=[deck[j],deck[i]];}
 const card=deck[choice];return {card,theme:tarotThemes[card],variant:hash(seed+"|advice|"+card)%4};
}
// Approximate zodiac element compatibility: fire/earth/air/water; symmetric, no predictive score.
export function compatibilityReading(a:Day,b:Day,today:Day,panelId:string){
 if(dayKey(a)>dayKey(today)||dayKey(b)>dayKey(today))return null;
 const signs=[zodiac(a),zodiac(b)],elements=signs.map(s=>s%4);
 const relation=elements[0]===elements[1]?0:(elements[0]+elements[1]===2||elements[0]+elements[1]===4)?1:2;
 const pair=[dayKey(a),dayKey(b)].sort().join("|");
 return {signs,relation,theme:[1,2,3][relation],variant:hash(panelId+"|"+pair)%4};
}
// King Wen matrix: rows lower, columns upper; order heaven, lake, fire, thunder, wind, water, mountain, earth.
const matrix=[
 [1,43,14,34,9,5,26,11],[10,58,38,54,61,60,41,19],
 [13,49,30,55,37,63,22,36],[25,17,21,51,42,3,27,24],
 [44,28,50,32,57,48,18,46],[6,47,64,40,59,29,4,7],
 [33,31,56,62,53,39,52,15],[12,45,35,16,20,8,23,2]
];
// Three-bit trigrams (bottom line is least-significant bit).
const trigramBits=[7,3,5,1,6,2,4,0];
export const hexagramNames="乾|坤|屯|蒙|需|訟|師|比|小畜|履|泰|否|同人|大有|謙|豫|随|蠱|臨|観|噬嗑|賁|剥|復|无妄|大畜|頤|大過|坎|離|咸|恒|遯|大壮|晋|明夷|家人|睽|蹇|解|損|益|夬|姤|萃|升|困|井|革|鼎|震|艮|漸|帰妹|豊|旅|巽|兌|渙|節|中孚|小過|既済|未済".split("|");
// Original concise theme classification, not a translation of the classical judgments.
const hexThemes=[4,1,0,5,5,3,1,2,5,3,1,3,2,4,3,0,2,5,2,5,4,4,3,0,1,5,1,3,3,4,2,1,3,4,4,3,2,3,5,0,5,4,4,2,2,4,3,1,0,4,0,3,5,2,4,5,2,2,0,1,2,3,5,0];
export function hexagramNumber(lines:number[],changed=false){
 if(lines.length!==6||lines.some(n=>![6,7,8,9].includes(n)))throw new Error("Invalid six lines");
 const bits=lines.map(n=>changed?(n===6||n===7?1:0):(n===7||n===9?1:0));
 const lower=trigramBits.indexOf(bits[0]+2*bits[1]+4*bits[2]),upper=trigramBits.indexOf(bits[3]+2*bits[4]+4*bits[5]);
 return matrix[lower][upper];
}
export function castIChing(seed:string){
 // Three independent coin bits per line (6–9), bottom to top.
 const lines=Array.from({length:6},(_,i)=>{let n=6;for(let j=0;j<3;j++)n+=(hash(seed+"|coin|"+i+"|"+j)>>>((i*3+j)%24))&1;return n;});
 return readIChing(lines,seed);
}
export function readIChing(lines:number[],seed:string){
 const primary=hexagramNumber(lines),relating=hexagramNumber(lines,true);
 return {lines,primary,relating,theme:hexThemes[primary-1],variant:hash(seed+"|"+primary)%4};
}
