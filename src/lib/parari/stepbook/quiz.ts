// 2026-12-19 JST — use existing top-level QA blocks; never return correct answers.
import {parseBlocks} from "@/lib/parari/ssot-v2/parseBlocks";
import {parseQaPanel} from "@/components/parari/panels/qa/parseQaPanel";
import type {QuizQuestion} from "./policy";
const normalize=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase();
type Graded={public:QuizQuestion;expected:string|string[]};
export function prepareQuiz(source:string){
 const blocks=parseBlocks(source),items:Graded[]=[];
 const qa=blocks.filter(b=>b.kind==="panel"&&b.tag==="QA");
 for(const block of qa){
   const data=parseQaPanel(block.raw);
   if(!data.question||items.length>=50)return null;
   const options=data.options.map(o=>o.text);
   if(data.type==="select"||data.type==="yesno"){
     const correct=data.options.flatMap((o,i)=>o.correct?[String(i)]:[]);
     if(options.length<2||options.length>30||correct.length!==1)return null;
     items.push({public:{type:"choice",question:data.question,options},expected:correct[0]});
   }else if(data.type==="text"){
     if(!data.answer.trim())return null;
     items.push({public:{type:"text",question:data.question,options:[]},expected:normalize(data.answer)});
   }else{
     // Order uses a list of selectable tokens; expected order stays server-side.
     const expected=data.answer.trim().split(/\s+/).map(normalize);
     if(expected.length<2||new Set(expected).size<2||expected.length>30||options.length!==expected.length||JSON.stringify(options.map(normalize).sort())!==JSON.stringify([...expected].sort()))return null;
     // Avoid sending an already-correct sequence when the stored candidates are ordered.
     const rotated=options.length>1?[...options.slice(1),options[0]]:options;
     const display=JSON.stringify(options.map(normalize))===JSON.stringify(expected)?rotated:options;
     items.push({public:{type:"order",question:data.question,options:display},expected});
   }
 }
 if(!items.length)return null;
 let body=source;
 for(const block of [...qa].reverse())body=body.slice(0,block.start)+body.slice(block.end);
 return {body,items,questions:items.map(item=>item.public)};
}
export function gradeQuiz(items:Graded[],answers:unknown):number|null{
 if(!Array.isArray(answers)||answers.length!==items.length)return null;
 let correct=0;
 for(let i=0;i<items.length;i++){
   const item=items[i],a=answers[i];
   if(item.public.type==="order"){
     if(!Array.isArray(a)||a.length!==item.public.options.length||new Set(a).size!==a.length||a.some(v=>!Number.isInteger(v)||v<0||v>=item.public.options.length))return null;
     if(JSON.stringify(a.map(v=>normalize(item.public.options[v])))===JSON.stringify(item.expected))correct++;
   }else{
     if(typeof a!=="string"||a.length>4000)return null;
     if((item.public.type==="text"?normalize(a):a)===item.expected)correct++;
   }
 }
 return Math.floor(correct*100/items.length);
}
