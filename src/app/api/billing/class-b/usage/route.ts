import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {classBBlocksRequired,classBMonthlyPrice} from "@/lib/classBPolicy";
import {generateClassDays} from "@/lib/classCalendar";
import type {SchoolClass} from "@/lib/classes";
import {eventSessions} from "@/lib/classOperationSchedule";
import type {ClassEvent} from "@/lib/classEvents";

export const runtime="nodejs";
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
const fail=(message:string,status=400)=>reply({ok:false,message},status);
const monthPattern=/^\d{4}-(0[1-9]|1[0-2])$/;
const monthInTokyo=(value:string)=>new Date(Date.parse(value)+9*3600000).toISOString().slice(0,7);
const shiftMonth=(month:string,offset:number)=>{const [year,index]=month.split("-").map(Number);return new Date(Date.UTC(year,index-1+offset,1)).toISOString().slice(0,7);};

export async function GET(request:NextRequest){
 const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return fail("ログインしてください。",401);
 const {data:{user},error:authError}=await db.auth.getUser(token);
 if(authError||!user)return fail("ログインしてください。",401);
 const month=request.nextUrl.searchParams.get("month")??monthInTokyo(new Date().toISOString());
 if(!monthPattern.test(month))return fail("対象月を確認してください。");
 const currentMonth=monthInTokyo(new Date().toISOString());
 if(month<currentMonth||month>shiftMonth(currentMonth,12))return fail("開催予定は今月から12か月先まで確認できます。");
 try{
  const businesses=await db.from("class_schools").select("id,name").eq("owner_user_id",user.id).is("archived_at",null);
  if(businesses.error)throw businesses.error;
  const ids=businesses.data.map(row=>row.id);
  if(!ids.length)return reply({ok:true,month,sessionCount:0,blocks:0,monthlyPrice:0,businesses:[]});
  const [classes,events,occurrences]=await Promise.all([
   db.from("school_classes").select("id,school_id,product_id,name,starts_on,starts_at,cadence,location,delivery,duration_minutes,schedule_rules").in("school_id",ids).limit(1000),
   db.from("applications").select("id,title,description,status,class_event_school_id,class_event,definition,payment_method,payment_amount,payment_url").in("class_event_school_id",ids).is("archived_at",null).in("status",["open","closed"]).limit(1000),
   db.from("school_class_occurrences").select("school_id,session_on,status").in("school_id",ids).gte("session_on",`${month}-01`).lt("session_on",`${shiftMonth(month,1)}-01`).is("legacy_schedule_id",null).is("legacy_event_session_at",null).neq("status","cancelled").limit(1000),
  ]);
  const occurrenceTableUnavailable=occurrences.error?.code==="42P01"||occurrences.error?.code==="PGRST205";
  if(classes.error||events.error||occurrences.error&&!occurrenceTableUnavailable)throw classes.error??events.error??occurrences.error;
  if(classes.data.length>=1000||events.data.length>=1000)return fail("開催数の集計対象が上限を超えています。",409);
  if(occurrences.data?.length>=1000)return fail("日付ごとの開催クラスが集計上限を超えています。",409);
  const classIds=classes.data.map(row=>row.id);
  const firstDay=`${month}-01`;
  const overrides=classIds.length?await db.from("school_class_monthly_schedules").select("class_id,days").in("class_id",classIds).eq("month",firstDay):null;
  if(overrides?.error)throw overrides.error;
  const overrideByClass=new Map((overrides?.data??[]).map(row=>[row.class_id,row.days as string[]]));
  const businessCounts=new Map(ids.map(id=>[id,0]));
  for(const item of classes.data){
   const explicit=overrideByClass.get(item.id);
   let dates:string[];
   if(explicit){
    dates=[...new Set(explicit.filter(date=>typeof date==="string"&&date.startsWith(month+"-")))];
   }else{
    dates=generateClassDays(item as unknown as SchoolClass,month,false);
   }
   businessCounts.set(item.school_id,(businessCounts.get(item.school_id)??0)+dates.length);
  }
  for(const row of events.data){
   const event=row as unknown as ClassEvent & {class_event_school_id:string};
   const count=event.class_event?eventSessions(event).filter(session=>session.day.startsWith(month+"-")).length:0;
   businessCounts.set(event.class_event_school_id,(businessCounts.get(event.class_event_school_id)??0)+count);
  }
  for(const occurrence of occurrences.data??[])businessCounts.set(occurrence.school_id,(businessCounts.get(occurrence.school_id)??0)+1);
  const sessionCount=[...businessCounts.values()].reduce((sum,count)=>sum+count,0);
  const blocks=classBBlocksRequired(sessionCount);
  return reply({ok:true,month,sessionCount,blocks,monthlyPrice:classBMonthlyPrice(blocks),businesses:businesses.data.map(row=>({id:row.id,name:row.name,sessionCount:businessCounts.get(row.id)??0}))});
 }catch(error){console.error("[class-b usage] failed",error);return fail("月ごとの開催クラス数を集計できませんでした。",503);}
}
