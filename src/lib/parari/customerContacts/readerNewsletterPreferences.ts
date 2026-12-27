// src/lib/parari/customerContacts/readerNewsletterPreferences.ts
// 2026-12-27 JST — PART: reader's own NEWSLETTER consent management.
import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {SUBSCRIBER_PAGE_SIZE as PAGE} from "@/lib/parari/workSubscriptions/managementConfig";
import {subscriptionTable} from "@/lib/parari/newsletter/subscriptionsServer";
import {newsletterConsentOffer} from "./newsletterConsentServer";
import type {ReaderNewsletterPreference} from "./contactsTypes";
export async function readerNewsletterPreferences(token:string,offset:number){
 const actor=await subscriptionActor(token);if(!actor)return null;
 const {data,error,count}=await db.from(subscriptionTable).select("book_id,created_at,share_consented_at",{count:"exact"})
  .eq("user_id",actor.id).order("created_at",{ascending:false}).order("book_id").range(offset,offset+PAGE-1);
 if(error||typeof count!=="number")throw error??Error("count unavailable");
 const rows:ReaderNewsletterPreference[]=[];
 const records=data??[];
 for(let i=0;i<records.length;i+=5){
  const group=await Promise.all(records.slice(i,i+5).map(async row=>{
   const result=await newsletterConsentOffer(token,row.book_id);
   if(result.status!=="ok")return null;
   const offer=result.offer;
   if(!offer.available&&!row.share_consented_at&&!offer.canRevoke)return null;
   return {bookId:row.book_id,authorId:"authorId" in offer?offer.authorId??null:null,subscribed:offer.subscribed===true,title:"title" in offer?offer.title??null:null,authorName:"authorName" in offer?offer.authorName??null:null,registeredAt:row.created_at,shareValid:offer.share,paid:offer.paid===true};
  }));
  for(const row of group)if(row)rows.push(row);
 }
 return {scope:"newsletter" as const,rows,total:count,offset};
}
