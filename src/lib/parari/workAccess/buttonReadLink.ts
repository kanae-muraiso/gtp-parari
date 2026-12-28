// 2026-12-29 JST — PART: reader-only link projection; no new saved BUTTON fields.
import {registrationLink,WORK_ID} from "@/lib/parari/workSubscriptions/links";
export type AccessButtonTarget={kind:"subscription"|"purchase";id:string};
export function accessButtonTarget(href:string):AccessButtonTarget|null{
 const registration=registrationLink(href);
 if(registration?.workId)return {kind:"subscription",id:registration.workId};
 const match=/^\/buy\/([0-9a-f-]+)$/i.exec(href);
 return match&&WORK_ID.test(match[1])?{kind:"purchase",id:match[1]}:null;
}
export function accessButtonReadHref(workId:unknown):string|null{
 return typeof workId==="string"&&WORK_ID.test(workId)?"/p/"+workId:null;
}
export async function fetchAccessButtonReadHref(href:string,token:string,signal?:AbortSignal):Promise<string|null>{
 const target=accessButtonTarget(href);
 if(!target)return null;
 const response=await fetch("/api/works/access-link-read?"+new URLSearchParams(target),{
  headers:{Authorization:"Bearer "+token},cache:"no-store",signal,
 });
 if(!response.ok)return null;
 const data=await response.json();
 return data?.ok===true&&(target.kind!=="subscription"||data.workId===target.id)?accessButtonReadHref(data.workId):null;
}
