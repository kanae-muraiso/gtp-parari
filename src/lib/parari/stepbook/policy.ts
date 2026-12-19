// 2026-12-19 JST — STEPBOOK rules in existing BOOK/PAGE SSOT headers.
// Reader-specific state is never manuscript metadata.
import {isReferenceBookSsot,parseBookOutline} from "@/lib/parari/book/pageRefs";
export const STEPBOOK_RULES=["time","read","test","time-read","time-test","read-test","time-read-test"] as const;
export type StepRule=typeof STEPBOOK_RULES[number];
export type StepPolicy={rule:StepRule;hours:number;pass:number};
export type StepReceipt={page_id:string;confirmed_at:string|null;passed_at:string|null};
export type StepState={pageId:string;number:number;unlocked:boolean;complete:boolean;read:boolean;passed:boolean;dueAt:string|null;policy:StepPolicy};
export type QuizQuestion={question:string;type:"choice"|"text"|"order";options:string[]};
export type StepReaderState={enrolled:boolean;canEnroll:boolean;owner:boolean;notifications:boolean;notificationsAvailable?:boolean;steps:(StepState & {sheetId?:string;title?:string;quiz?:QuizQuestion[];revision?:number})[]};
export const STEP_DEFAULT:StepPolicy={rule:"time",hours:24,pass:80};
export const stepUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function header(source:string){
 const lines=source.replace(/\r\n/g,"\n").trimStart().split("\n");let end=1;
 while(end<lines.length&&/^[ \t]*[A-Za-z][A-Za-z0-9_-]*[ \t]*:/.test(lines[end]))end++;
 return {lines,end};
}
function field(source:string,name:string):string|null|undefined{
 const {lines,end}=header(source);
 const matches=lines.slice(1,end).filter(line=>line.split(":",1)[0].trim().toLowerCase()===name.toLowerCase());
 return matches.length>1?null:matches.length===1?matches[0].slice(matches[0].indexOf(":")+1).trim():undefined;
}
function writeFields(source:string,fields:Record<string,string|null>){
 const {lines,end}=header(source),keys=Object.keys(fields).map(k=>k.toLowerCase());
 return [lines[0],...lines.slice(1,end).filter(line=>!keys.includes(line.split(":",1)[0].trim().toLowerCase())),...Object.entries(fields).flatMap(([key,value])=>value===null?[]:[key+": "+value]),...lines.slice(end)].join("\n");
}
// Treat even ambiguous markers as reserved; invalid course metadata must not
// fall through to the ordinary reference BOOK reader.
export function isStepbookBook(source:string){
 const {lines,end}=header(source);
 return /^\s*\[(BOOK|BOOKINFO)(?=[:\s\]])/i.test(lines[0]??"")&&lines.slice(1,end).some(line=>/^\s*mode\s*:\s*stepbook\s*$/i.test(line));
}
export function isStepbookPage(source:string){
 const {lines,end}=header(source);
 return /^\s*\[(PAGE|PAGEINFO)(?=[:\s\]])/i.test(lines[0]??"")&&lines.slice(1,end).some(line=>/^\s*stepbookStep\s*:\s*true\s*$/i.test(line));
}
export const stepbookParent=(source:string)=>isStepbookPage(source)&&stepUuid.test(field(source,"originBookId")??"")?field(source,"originBookId")!:null;
export function validStepbookBook(source:string){
 if(!isStepbookBook(source)||field(source,"mode")!=="stepbook"||!isReferenceBookSsot(source)||field(source,"diaryMode")!==undefined||field(source,"collaborationMode")!==undefined)return false;
 const outline=parseBookOutline(source);
 return outline.length<=300&&outline.every(ref=>ref.kind==="page"&&stepUuid.test(ref.id))&&new Set(outline.map(ref=>ref.id)).size===outline.length;
}
export function readStepPolicy(source:string,fallback:StepPolicy=STEP_DEFAULT):StepPolicy|null{
 const rule=field(source,"stepRule"),hours=field(source,"stepHours"),pass=field(source,"stepPass");
 if(rule===null||hours===null||pass===null)return null;
 const r=rule??fallback.rule,h=hours===undefined?fallback.hours:Number(hours),p=pass===undefined?fallback.pass:Number(pass);
 if(!(STEPBOOK_RULES as readonly string[]).includes(r)||!Number.isInteger(h)||h<1||h>8760||!Number.isInteger(p)||p<1||p>100)return null;
 return {rule:r as StepRule,hours:h,pass:p};
}
export function writeStepPolicy(source:string,policy:StepPolicy|null){
 return writeFields(source,{stepRule:policy?.rule??null,stepHours:policy?String(policy.hours):null,stepPass:policy?String(policy.pass):null});
}
export function markStepbookPage(source:string,bookId:string){
 if(!stepUuid.test(bookId)||!/^\s*\[(PAGE|PAGEINFO)(?=[:\s\]])/i.test(source))throw new Error("Invalid STEP");
 return writeFields(source,{originBookId:bookId,stepbookStep:"true",visibility:"private",stepRule:null,stepHours:null,stepPass:null});
}
export function hasStepRule(policy:StepPolicy,condition:"time"|"read"|"test"){return policy.rule.split("-").includes(condition);}
// Each step's policy governs the transition to the next step. Time deadlines
// are relative to enrollment; a late reader can catch up after confirmation.
export function stepStates(steps:{pageId:string;policy:StepPolicy}[],receipts:StepReceipt[],startedAt:string|null,now=Date.now()):StepState[]{
 const map=new Map(receipts.map(row=>[row.page_id,row]));
 let due=startedAt?Date.parse(startedAt):NaN,prior=true;
 return steps.map(({pageId,policy},i)=>{
   const receipt=map.get(pageId),read=!!receipt?.confirmed_at,passed=!!receipt?.passed_at;
   const unlocked=Number.isFinite(due)&&prior&&now>=due;
   const needRead=hasStepRule(policy,"read"),needTest=hasStepRule(policy,"test");
   const complete=unlocked&&(needTest?passed:read)&&(!needRead||read);
   const result={pageId,number:i+1,unlocked,complete,read,passed,dueAt:Number.isFinite(due)?new Date(due).toISOString():null,policy};
   prior=prior&&(!needRead||read)&&(!needTest||passed);
   if(hasStepRule(policy,"time"))due+=policy.hours*3600000;
   return result;
 });
}
