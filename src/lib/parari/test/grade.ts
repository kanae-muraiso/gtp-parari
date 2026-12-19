import {createHash,randomInt} from "node:crypto";
import {gradeQuiz} from "@/lib/parari/stepbook/quiz";
import {testBank,type TestData} from "./ssot";
type Bank=NonNullable<ReturnType<typeof testBank>>;
export type Selection={index:number;order:number[]}[];
export function testHash(test:TestData,pass:number){return createHash("sha256").update(JSON.stringify([test.id,test.title,pass,test.count,test.retry,test.random,test.shuffle,test.feedback,testBank(test)])).digest("hex");}
function shuffled<T>(values:T[]){const copy=[...values];for(let i=copy.length-1;i>0;i--){const j=randomInt(i+1);[copy[i],copy[j]]=[copy[j],copy[i]];}return copy;}
export function makeSelection(test:TestData,bank:Bank):Selection{
 const indexes=bank.map((_,i)=>i);
 return (test.random?shuffled(indexes):indexes).slice(0,test.count||bank.length).map(index=>{
  const item=bank[index];const order=item.public.options.map((_,i)=>i);
  let display=test.shuffle?shuffled(order):order;
  if(item.public.type==="order"&&JSON.stringify(display.map(i=>item.public.options[i].normalize("NFKC").trim().replace(/\s+/g," ").toLocaleLowerCase()))===JSON.stringify(item.expected))display=[...display.slice(1),display[0]];
  return {index,order:display};
 });
}
export function selectedItems(bank:Bank,selection:Selection){
 if(!Array.isArray(selection)||!selection.length||selection.length>50||new Set(selection.map(s=>s.index)).size!==selection.length)return null;
 const items=[];
 for(const s of selection){
  const item=bank[s.index];if(!item||!Array.isArray(s.order)||s.order.length!==item.public.options.length||new Set(s.order).size!==s.order.length||s.order.some(i=>!Number.isInteger(i)||i<0||i>=item.public.options.length))return null;
  items.push({...item,public:{...item.public,options:s.order.map(i=>item.public.options[i])},expected:item.public.type==="choice"?String(s.order.indexOf(Number(item.expected))):item.expected});
 }
 return items;
}
export function gradeTest(items:NonNullable<ReturnType<typeof selectedItems>>,answers:unknown){
 if(!Array.isArray(answers)||answers.length!==items.length)return null;
 const scores=items.map((item,i)=>gradeQuiz([item],[answers[i]]));
 if(scores.some(s=>s===null))return null;
 return {score:Math.floor(scores.reduce<number>((sum,s)=>sum+(s??0),0)/items.length),correct:scores.map(s=>s===100)};
}
