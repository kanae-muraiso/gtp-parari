// 2026-12-19 JST — separate STEPBOOK deduplication, shared Web Push transport.
import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {devicesTable,pushConfig,sendNewsletterPush} from "@/lib/parari/newsletter/pushServer";
import {courseWork,loadCourse,courseState,enrollmentTable,publiclyEnrollable} from "./server";
const queue="parari_stepbook_push_receipts";
export async function runStepbookPush(config:NonNullable<ReturnType<typeof pushConfig>>){
 const now=new Date().toISOString();
 const {data,error}=await db.from(enrollmentTable).select("book_id,user_id,next_scan_at").eq("notify",true).is("cancelled_at",null).lte("next_scan_at",now).order("next_scan_at").limit(4);
 if(error)throw error;
 let sent=0;
 // Reserve each poll by CAS, and each device delivery by unique constraint.
 for(const row of data??[]){
  const reserved=await db.from(enrollmentTable).update({next_scan_at:new Date(Date.now()+5*60000).toISOString()}).eq("book_id",row.book_id).eq("user_id",row.user_id).eq("next_scan_at",row.next_scan_at).eq("notify",true).is("cancelled_at",null).select("book_id");
  if(reserved.error||!reserved.data?.length)continue;
  const book=await courseWork(row.book_id);if(!book||!publiclyEnrollable(book))continue;
  const course=await loadCourse(book);if(!course)continue;
  const state=await courseState(course,row.user_id);if(!state.enrolled||!state.notifications)continue;
  const current=state.steps.filter(s=>s.unlocked).at(-1);
  if(!current||current.number===1||current.complete)continue;
  const mute=await db.from("parari_notification_preferences").select("enabled").eq("user_id",row.user_id).eq("source","newsletter").maybeSingle();
  if(mute.error||mute.data?.enabled===false)continue;
  const devices=await db.from(devicesTable).select("id,endpoint,p256dh,auth").eq("user_id",row.user_id).eq("origin",config.origin).limit(5);
  if(devices.error)continue;
  await Promise.all((devices.data??[]).map(async device=>{
   const stored=await db.from(queue).upsert({book_id:row.book_id,user_id:row.user_id,page_id:current.pageId,device_id:device.id},{onConflict:"book_id,user_id,page_id,device_id",ignoreDuplicates:true}).select("page_id");
   if(stored.error||!stored.data?.length)return;
   const [active,d,preference]=await Promise.all([
     db.from(enrollmentTable).select("notify").eq("book_id",row.book_id).eq("user_id",row.user_id).is("cancelled_at",null).maybeSingle(),
     db.from(devicesTable).select("id").eq("id",device.id).eq("user_id",row.user_id).eq("origin",config.origin).maybeSingle(),
     db.from("parari_notification_preferences").select("enabled").eq("user_id",row.user_id).eq("source","newsletter").maybeSingle()
   ]);
   if(active.error||!active.data?.notify||d.error||!d.data||preference.error||preference.data?.enabled===false)return;
   const latest=await courseWork(row.book_id);if(!latest||!publiclyEnrollable(latest)||latest.revision!==book.revision)return;
   const result=await sendNewsletterPush(device,"stepbook",config,undefined,row.book_id);
   if(result==="sent")sent++;
   if(result==="expired")await db.from(devicesTable).delete().eq("id",device.id).eq("user_id",row.user_id);
  }));
 }
 return {sent};
}
