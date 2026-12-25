import "server-only";
import { filterPanelAudience } from "../reader/filterPanelAudience";
import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { parseBookPageRefs } from "@/lib/parari/book/pageRefs";
import { protectedSubscriptionWorkIds } from "@/lib/parari/workSubscriptions/policyStore";
import { protectedSaleWorkIds } from "@/lib/parari/sales/server";
import { readCalendarStamp } from "@/lib/parari/page/calendarPage";
import { calendarOgUrl, deriveCalendarOg, isCalendarBook, isOgUuid, isOgVisible, type CalendarOgData, type OgVisibility } from "./calendarOg";

export type OgWork = OgVisibility & {id:string;owner:string|null;title:string|null;content:string|null};
export async function fetchOgWorkByIdentifier(identifier:string):Promise<OgWork|null> {
 if(!identifier || identifier.length>128 || !/^[A-Za-z0-9_-]+$/.test(identifier)) return null;
 let query=supabaseAdmin.from("parari_books").select("id,owner,title,content,visibility,is_public,is_deleted,expires_at");
 query=isOgUuid(identifier)?query.eq("id",identifier):query.or(["slug","stable_slug","custom_slug"].map(field=>field+".eq."+identifier).join(","));
 const {data,error}=await query.limit(2);
 if(error||data?.length!==1||!isOgVisible(data[0])) return null;
 const row=data[0] as OgWork;
 try { if((await protectedSubscriptionWorkIds([row.id])).has(row.id))return null; } catch {return null;}
 if(!(await isFreeOgWork(row.id))) return null;
 return row;
}
async function isFreeOgWork(id:string):Promise<boolean> {
 const {data,error}=await supabaseAdmin.from("commerce_products").select("id").eq("work_id",id).eq("product_type","work").eq("active",true).limit(1).maybeSingle();
 return !error&&!data;
}
export async function getCalendarOgData(work:OgWork):Promise<CalendarOgData|null> {
 if(!isOgVisible(work)) return null;
 const content=filterPanelAudience(work.content??"");
 const direct=deriveCalendarOg(content,work.title);
 if(direct) return direct;
 if(!isCalendarBook(content)||!work.owner) return null;
 const ids=[...new Set(parseBookPageRefs(content).map(ref=>ref.id))].filter(isOgUuid);
 if(!ids.length||ids.length>300) return null;
 try {
  const [{data,error},protectedIds]=await Promise.all([
   supabaseAdmin.from("parari_books").select("id,owner,content,is_deleted,expires_at").eq("owner",work.owner).in("id",ids),
   Promise.all([protectedSaleWorkIds(ids),protectedSubscriptionWorkIds(ids)]).then(sets=>new Set(sets.flatMap(set=>[...set]))),
  ]);
  if(error) return null;
  // The public BOOK reader allows its same-owner referenced PAGEs even when a PAGE's
  // direct share URL is private. Only the presence of a dated PAGE contributes here;
  // no child title, timestamp, text or image is ever included in the BOOK OGP.
  const hasDated=Boolean(data?.some(row=>!row.is_deleted&&(!row.expires_at||Date.parse(row.expires_at)>Date.now())&&!protectedIds.has(row.id)&&!!readCalendarStamp(filterPanelAudience(row.content??""))));
  return deriveCalendarOg(content,work.title,hasDated);
 } catch { return null; }
}
export async function calendarOgImageFor(work:OgWork):Promise<string|null> {
 const data=await getCalendarOgData(work);
 if(!data||!isOgUuid(work.id)) return null;
 const host=process.env.VERCEL_URL;
 const origin=process.env.VERCEL_ENV==="preview"&&host&&/^[a-z0-9-]+\.vercel\.app$/i.test(host)?"https://"+host:"https://www.parari.app";
 return calendarOgUrl(work.id,origin);
}
