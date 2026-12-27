// src/lib/parari/workSubscriptions/readerCombinedPreferences.ts
// 2026-12-28 JST — PART: one derived reader list; no new persistent state.
import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {readerNewsletterPreferences} from "@/lib/parari/customerContacts/readerNewsletterPreferences";
import {validAuthorMarketingGrant} from "@/lib/parari/customerContacts/permissions";
import {subscriptionActor} from "./offerServer";
import {readerPreferences, type ReaderMarketingPreference, type ReaderWorkPreference} from "./managementServer";
import {SUBSCRIBER_PAGE_SIZE} from "./managementConfig";

export type ReaderSubscriptionRow={
 kind:"work"|"newsletter";workId:string;authorId:string|null;title:string|null;authorName:string|null;
 registeredAt:string;shareValid:boolean;paid:boolean;subscribed:boolean;marketingGranted:boolean;
};
export type ReaderCombinedPreferences={
 scope:"combined";rows:ReaderSubscriptionRow[];authorGrants:ReaderMarketingPreference[];
 offset:number;more:boolean;
};

export async function readerCombinedPreferences(token:string,offset:number):Promise<ReaderCombinedPreferences|null>{
 const actor=await subscriptionActor(token);if(!actor)return null;
 const [works,news,marketing]=await Promise.all([
  readerPreferences(token,"works",offset),readerNewsletterPreferences(token,offset),readerPreferences(token,"marketing",offset),
 ]);
 if(!works||!news||!marketing)return null;
 const rows:ReaderSubscriptionRow[]=[
  ...(works.rows as ReaderWorkPreference[]).map(row=>({...row,kind:"work" as const,paid:false,subscribed:true,marketingGranted:false})),
  ...news.rows.map(row=>({kind:"newsletter" as const,workId:row.bookId,authorId:row.authorId,title:row.title,authorName:row.authorName,
   registeredAt:row.registeredAt,shareValid:row.shareValid,paid:row.paid,subscribed:row.subscribed,marketingGranted:false})),
 ];
 // Consult the canonical author-wide permission once for all authors displayed
 // in this batch; never infer permission from subscription or from the page of grants.
 const authors=[...new Set(rows.flatMap(row=>row.authorId?[row.authorId]:[]))];
 const grants=new Set<string>();
 if(authors.length){
  const {data,error}=await db.from("parari_author_contact_permissions")
   .select("author_id,reader_id,state,channel,purpose,notice_version,email_fingerprint")
   .eq("reader_id",actor.id).eq("channel","email").eq("purpose","marketing").in("author_id",authors);
  if(error)throw error;
  for(const grant of data??[])if(validAuthorMarketingGrant(grant.author_id,actor,grant))grants.add(grant.author_id);
 }
 for(const row of rows)row.marketingGranted=!!row.authorId&&grants.has(row.authorId);
 rows.sort((a,b)=>b.registeredAt.localeCompare(a.registeredAt)||a.workId.localeCompare(b.workId));
 return {scope:"combined",rows,authorGrants:marketing.rows as ReaderMarketingPreference[],offset,
  more:Math.max(works.total,news.total,marketing.total)>offset+SUBSCRIBER_PAGE_SIZE};
}
