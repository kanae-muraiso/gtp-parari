// 2026-12-29 JST — PART: one authoring picker, existing two reader link types.
// These choices are transient projections, never a new SSOT format.
import {registrationHref,WORK_ID} from "@/lib/parari/workSubscriptions/links";

export const ACCESS_BUTTON_PAGE_SIZE=25;
export type AccessButtonChoice=
 |{kind:"subscription";workId:string;title:string}
 |{kind:"purchase";workId:string;title:string;productId:string};

// A private work can be discoverable before it has an offer. Setup is a
// navigation action only: it never creates a BUTTON URL or changes access.
export type AccessButtonSetup={workId:string;title:string;subscription:boolean;purchase:boolean};
export function parseAccessButtonSetup(value:unknown):AccessButtonSetup|null{
 if(!value||typeof value!=="object")return null;
 const v=value as Record<string,unknown>;
 if(typeof v.workId!=="string"||!WORK_ID.test(v.workId)||typeof v.title!=="string"||
  typeof v.subscription!=="boolean"||typeof v.purchase!=="boolean"||(!v.subscription&&!v.purchase))return null;
 return {workId:v.workId,title:v.title,subscription:v.subscription,purchase:v.purchase};
}

export function parseAccessButtonChoice(value:unknown):AccessButtonChoice|null{
 if(!value||typeof value!=="object")return null;
 const v=value as Record<string,unknown>;
 if(typeof v.workId!=="string"||!WORK_ID.test(v.workId)||typeof v.title!=="string")return null;
 if(v.kind==="subscription")return {kind:v.kind,workId:v.workId,title:v.title};
 if(v.kind==="purchase"&&typeof v.productId==="string"&&WORK_ID.test(v.productId))return {kind:v.kind,workId:v.workId,title:v.title,productId:v.productId};
 return null;
}
export function accessButtonHref(choice:AccessButtonChoice,continueReading=false):string|null{
 const v=parseAccessButtonChoice(choice);
 if(!v)return null;
 if(v.kind==="subscription")return registrationHref(continueReading?"continue":"subscribe",v.workId);
 return continueReading?null:"/buy/"+v.productId;
}
