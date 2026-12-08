import "server-only";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {isContributionBook,isContributionUuid,isValidContributionPage} from "./contributions";
import {readCalendarStamp,type CalendarStamp} from "@/lib/parari/page/calendarPage";
import {parseBookPageRefs} from "./pageRefs";

type Entry={id:string;authorId:string;title:string;content:string;createdAt:string;deliveredAt?:string|null;authorName:string;stamp:CalendarStamp};
export type ContributionSnapshot={bookId:string;owner:string;title:string;source:string;entries:Entry[]};
export async function loadContributionSnapshot(bookId:string,actorId:string):Promise<ContributionSnapshot|null>{
 if(!isContributionUuid(bookId)||!isContributionUuid(actorId))return null;
 const {data,error}=await supabaseAdmin.rpc("parari_contribution_snapshot",{p_book:bookId,p_actor:actorId});
 if(error||!data||data.bookId!==bookId||!isContributionUuid(data.owner)||typeof data.source!=="string"||!isContributionBook(data.source)||!Array.isArray(data.entries))return null;
 const refs=new Set(parseBookPageRefs(data.source).map(ref=>ref.id));
 if(refs.size>300||data.entries.length>300)return null;
 const valid=data.entries.filter((e:any)=>e&&isContributionUuid(e.id)&&isContributionUuid(e.authorId)&&refs.has(e.id)&&typeof e.content==="string"&&isValidContributionPage(e.content)) as Omit<Entry,"authorName"|"stamp">[];
 const authorIds=[...new Set(valid.map(e=>e.authorId))];
 const names=new Map<string,string>();
 if(authorIds.length){
  const {data:profiles,error:profileError}=await supabaseAdmin.from("profiles").select("user_id,username,display_name").in("user_id",authorIds);
  if(profileError)return null;
  for(const p of profiles??[])names.set(p.user_id,String(p.display_name||p.username||"Author").trim().slice(0,80)||"Author");
 }
 return {bookId,owner:data.owner,title:String(data.title??""),source:data.source,entries:valid.map(e=>({...e,authorName:names.get(e.authorId)??"Author",stamp:readCalendarStamp(e.content)!}))};
}
