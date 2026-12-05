import {createHash} from "node:crypto";
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {classBusinessId,canManageClassStudio} from "@/lib/classBusinessScope";
import {classIdPattern,type SchoolClass} from "@/lib/classes";
import {generateClassDays,shiftCalendarMonth,classCalendarToday} from "@/lib/classCalendar";
import {classSession,eventSessions,operationPeople,type OperationMember,type OperationSession} from "@/lib/classOperationSchedule";
import type {ClassEvent} from "@/lib/classEvents";
import {classAdmissionMail} from "@/lib/classAdmissionMail";
export const runtime="nodejs";
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
const fail=(message:string,status=400)=>reply({ok:false,message},status);
const columns="id,product_id,name,starts_on,starts_at,cadence,location,delivery,duration_minutes,schedule_rules";
const dateShift=(day:string,n:number)=>new Date(Date.parse(day)+n*86400000).toISOString().slice(0,10);
export async function GET(request:NextRequest){
 try{
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const auth=token?await db.auth.getUser(token):null,user=auth?.data.user;
  const scope=request.nextUrl.searchParams.get("business");
  if(!user||auth?.error||!scope||!await canManageClassStudio(user.id))return fail("事業を確認してください。",404);
  const school=await classBusinessId(user.id,scope);
  if(!school)return fail("事業を確認してください。",404);
  const today=classCalendarToday(),start=dateShift(today,-30),end=dateShift(today,90);
  const [classRows,products]=await Promise.all([
   db.from("school_classes").select(columns).eq("school_id",school).limit(1000),
   db.from("school_class_products").select("id,name").eq("school_id",school).limit(1000)
  ]);
  if(classRows.error||products.error)throw classRows.error??products.error;
  if(classRows.data.length>=1000||products.data.length>=1000)return fail("開催枠の件数が上限を超えています。",409);
  const names=new Map(products.data.map(p=>[p.id,p.name]));
  const classes=(classRows.data as unknown as SchoolClass[]).map(c=>({...c,productName:names.get(c.product_id??"")}));
  const id=request.nextUrl.searchParams.get("class"),day=request.nextUrl.searchParams.get("day");
  if(id||day){
   if(!id||!classIdPattern.test(id)||!day||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||new Date(Date.parse(day)).toISOString().slice(0,10)!==day||day<start||day>end)return fail("開催日を確認してください。");
   const item=classes.find(c=>c.id===id);
   if(!item)return fail("開催枠を確認してください。",404);
   const schedule=await db.from("school_class_monthly_schedules").select("days,confirmed").eq("class_id",id).eq("month",day.slice(0,7)+"-01").maybeSingle();
   if(schedule.error)throw schedule.error;
   const scheduled=schedule.data?.days??generateClassDays(item,day.slice(0,7),false);
   if(!scheduled.includes(day))return fail("開催日ではありません。",409);
   const [members,bookings,reports,admissions,note]=await Promise.all([
    db.from("school_enrollments").select("id,name,status,ends_on,class_participation,participation_mode,assignments:school_class_assignments(class_id,self_selected)").eq("school_id",school).eq("status","active").or("ends_on.is.null,ends_on.gte."+day).limit(1000),
    db.from("school_class_visit_reservations").select("enrollment_id,makeup_id,surcharge_yen,surcharge_paid_at").eq("school_id",school).eq("class_id",id).eq("visit_on",day).limit(1000),
    db.from("school_attendance").select("enrollment_id,absence_reported,actual").eq("school_id",school).eq("class_id",id).eq("lesson_date",day).limit(1000),
    db.from("school_admission_cases").select("enrollment_id,starts_on").eq("school_id",school).not("enrollment_id","is",null).not("starts_on","is",null).limit(1000),
    db.from("school_class_operation_notes").select("memo").eq("school_id",school).eq("class_id",id).eq("session_on",day).maybeSingle()
   ]);
   const noteTableUnavailable=note.error?.code==="42P01"||note.error?.code==="PGRST205";
   for(const result of [members,bookings,reports,admissions]){if(result.error)throw result.error;if(result.data.length>=1000)return fail("対象者の件数が上限を超えています。",409);}
   if(note.error&&!noteTableUnavailable)throw note.error;
   const starts:Record<string,string>={};
   for(const a of admissions.data){if(a.enrollment_id&&a.starts_on&&(!starts[a.enrollment_id]||a.starts_on<starts[a.enrollment_id]))starts[a.enrollment_id]=a.starts_on;}
   const session=classSession(item,day,schedule.data?.confirmed===true);
   return reply({ok:true,session,people:operationPeople(item,classes,members.data as OperationMember[],bookings.data,reports.data,starts,day,day<today),historical:day<today,memo:noteTableUnavailable?"":note.data?.memo??""});
  }
  const [schedules,events]=await Promise.all([
   classes.length?db.from("school_class_monthly_schedules").select("class_id,month,days,confirmed").in("class_id",classes.map(c=>c.id)).gte("month",start.slice(0,7)+"-01").lte("month",end.slice(0,7)+"-01").limit(1000):Promise.resolve({data:[],error:null}),
   db.from("applications").select("id,title,description,status,class_event,definition,payment_method,payment_amount,payment_url").eq("class_event_school_id",school).is("archived_at",null).in("status",["open","closed"]).limit(1000)
  ]);
  if(schedules.error||events.error)throw schedules.error??events.error;
  if(schedules.data.length>=1000||events.data.length>=1000)return fail("開催予定の件数が上限を超えています。",409);
  const byKey=new Map<string,{class_id:string;month:string;days:string[];confirmed:boolean}>((schedules.data as {class_id:string;month:string;days:string[];confirmed:boolean}[]).map(s=>[s.class_id+":"+s.month.slice(0,7),s] as const));
  const sessions:OperationSession[]=[];
  for(const item of classes)for(let month=start.slice(0,7);month<=end.slice(0,7);month=shiftCalendarMonth(month,1)){
   const saved=byKey.get(item.id+":"+month);
   for(const d of saved?.days??generateClassDays(item,month,false))if(d>=start&&d<=end)sessions.push(classSession(item,d,saved?.confirmed===true));
  }
  for(const event of events.data as unknown as ClassEvent[])if(event.class_event)for(const s of eventSessions(event))if(s.day>=start&&s.day<=end)sessions.push(s);
  sessions.sort((a,b)=>Date.parse(a.startsAt)-Date.parse(b.startsAt)||a.id.localeCompare(b.id));
  return reply({ok:true,sessions,start,end});
 }catch{return fail("開催予定・参加者を取得できませんでした。",500);}
}

export async function POST(request:NextRequest){
 try{
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const auth=token?await db.auth.getUser(token):null,user=auth?.data.user;
  const scope=request.nextUrl.searchParams.get("business");
  if(!user||auth?.error||!scope||!await canManageClassStudio(user.id))return fail("事業を確認してください。",404);
  const school=await classBusinessId(user.id,scope);
  if(!school)return fail("事業を確認してください。",404);
  const input=await request.json().catch(()=>null);
  if(input?.action==="contact"){
   if(process.env.VERCEL_ENV==="preview")return fail("開発プレビューではメールを送信できません。",409);
   const recipients=Array.isArray(input.recipients)?[...new Set<string>(input.recipients.filter((id:unknown):id is string=>typeof id==="string"))]:[];
   const subject=typeof input.subject==="string"?input.subject.trim():"";
   const body=typeof input.body==="string"?input.body.trim():"";
   if(!recipients.length||recipients.length>500||recipients.some(id=>!classIdPattern.test(id))||
    typeof input.requestId!=="string"||!classIdPattern.test(input.requestId)||!subject||subject.length>200||!body||body.length>4000)
    return fail("宛先・件名・本文を確認してください。");
   const today=classCalendarToday();
   const emailsByPerson=new Map<string,Set<string>>();
   if(typeof input.eventId==="string"){
    if(!classIdPattern.test(input.eventId))return fail("開催を確認してください。");
    const event=await db.from("applications").select("id").eq("id",input.eventId).eq("class_event_school_id",school).maybeSingle();
    if(event.error)throw event.error;
    if(!event.data)return fail("開催を確認してください。",404);
    const entries=await db.from("application_entries").select("id,user_id,applicant_email").eq("application_id",input.eventId).in("status",["submitted","confirmed"]).in("id",recipients);
    if(entries.error)throw entries.error;
    if(entries.data.length!==recipients.length)return fail("選択した参加者を確認してください。",409);
    for(const entry of entries.data)if(entry.applicant_email)emailsByPerson.set(entry.id,new Set([entry.applicant_email.toLowerCase()]));
    const userEntries=entries.data.filter(entry=>entry.user_id);
    for(let start=0;start<userEntries.length;start+=8){
     const chunk=userEntries.slice(start,start+8);
     const accounts=await Promise.all(chunk.map(entry=>db.auth.admin.getUserById(entry.user_id!)));
     accounts.forEach((account,index)=>{if(!account.error&&account.data.user?.email){const key=chunk[index].id;const list=emailsByPerson.get(key)??new Set<string>();list.add(account.data.user.email.toLowerCase());emailsByPerson.set(key,list);}});
    }
   }else{
    const classId=input.classId,day=input.day;
    if(classId!==undefined||day!==undefined){
     if(typeof classId!=="string"||!classIdPattern.test(classId)||typeof day!=="string"||!/^\d{4}-\d{2}-\d{2}$/.test(day)||
       !Number.isFinite(Date.parse(day))||new Date(Date.parse(day)).toISOString().slice(0,10)!==day||day<dateShift(today,-30)||day>dateShift(today,90))return fail("開催日を確認してください。");
     const [classResult,scheduleResult]=await Promise.all([
      db.from("school_classes").select(columns).eq("school_id",school).eq("id",classId).maybeSingle(),
      db.from("school_class_monthly_schedules").select("days").eq("class_id",classId).eq("month",day.slice(0,7)+"-01").maybeSingle()
     ]);
     if(classResult.error||scheduleResult.error)throw classResult.error??scheduleResult.error;
     if(!classResult.data)return fail("開催枠を確認してください。",404);
     const item=classResult.data as unknown as SchoolClass;
     if(!(scheduleResult.data?.days??generateClassDays(item,day.slice(0,7),false)).includes(day))return fail("開催日ではありません。",409);
     const [members,bookings,reports,admissions,allClasses]=await Promise.all([
      db.from("school_enrollments").select("id,name,status,ends_on,user_id,class_participation,participation_mode,assignments:school_class_assignments(class_id,self_selected)").eq("school_id",school).in("id",recipients).limit(500),
      db.from("school_class_visit_reservations").select("enrollment_id,makeup_id,surcharge_yen,surcharge_paid_at").eq("school_id",school).eq("class_id",classId).eq("visit_on",day).in("enrollment_id",recipients),
      db.from("school_attendance").select("enrollment_id,absence_reported,actual").eq("school_id",school).eq("class_id",classId).eq("lesson_date",day).in("enrollment_id",recipients),
      db.from("school_admission_cases").select("enrollment_id,starts_on,applicant_email,learner_email").eq("school_id",school).in("enrollment_id",recipients),
      db.from("school_classes").select(columns).eq("school_id",school).limit(1000)
     ]);
     for(const result of [members,bookings,reports,admissions,allClasses])if(result.error)throw result.error;
     const starts:Record<string,string>={};
     for(const admission of admissions.data)if(admission.enrollment_id&&admission.starts_on&&(!starts[admission.enrollment_id]||admission.starts_on<starts[admission.enrollment_id]))starts[admission.enrollment_id]=admission.starts_on;
     const people=operationPeople(item,allClasses.data as unknown as SchoolClass[],members.data as OperationMember[],bookings.data,reports.data,starts,day,day<today);
     const allowed=new Set(people.map(person=>person.id));
     if(recipients.some(id=>!allowed.has(id)))return fail("選択した開催参加者を確認してください。",409);
     for(const row of admissions.data)if(row.enrollment_id&&recipients.includes(row.enrollment_id)){
      const list=emailsByPerson.get(row.enrollment_id)??new Set<string>();
      for(const email of [row.applicant_email,row.learner_email])if(email)list.add(email.toLowerCase());
      emailsByPerson.set(row.enrollment_id,list);
     }
     const membersWithoutAccount=members.data.filter(row=>row.user_id&&(!emailsByPerson.has(row.id)||emailsByPerson.get(row.id)!.size===0));
     for(let start=0;start<membersWithoutAccount.length;start+=8){
      const chunk=membersWithoutAccount.slice(start,start+8);
      const accounts=await Promise.all(chunk.map(row=>db.auth.admin.getUserById(row.user_id!)));
      accounts.forEach((account,index)=>{if(!account.error&&account.data.user?.email)emailsByPerson.set(chunk[index].id,new Set([account.data.user.email.toLowerCase()]));});
     }
    }else{
     const members=await db.from("school_enrollments").select("id,user_id").eq("school_id",school).eq("status","active").or("ends_on.is.null,ends_on.gte."+today).in("id",recipients).limit(500);
     if(members.error)throw members.error;
     if(members.data.length!==recipients.length)return fail("選択した在籍者を確認してください。",409);
     const cases=await db.from("school_admission_cases").select("enrollment_id,applicant_email,learner_email").eq("school_id",school).in("enrollment_id",recipients);
     if(cases.error)throw cases.error;
     for(const row of cases.data){const list=emailsByPerson.get(row.enrollment_id)??new Set<string>();for(const email of [row.applicant_email,row.learner_email])if(email)list.add(email.toLowerCase());emailsByPerson.set(row.enrollment_id,list);}
     const missing=members.data.filter(row=>row.user_id&&(!emailsByPerson.has(row.id)||emailsByPerson.get(row.id)!.size===0));
     for(let start=0;start<missing.length;start+=8){const chunk=missing.slice(start,start+8);const accounts=await Promise.all(chunk.map(row=>db.auth.admin.getUserById(row.user_id!)));accounts.forEach((account,index)=>{if(!account.error&&account.data.user?.email)emailsByPerson.set(chunk[index].id,new Set([account.data.user.email.toLowerCase()]));});}
    }
   }
   const uniqueEmails=[...new Set([...emailsByPerson.values()].flatMap(set=>[...set]))].sort();
   if(!uniqueEmails.length)return reply({ok:true,sent:0,failed:0,skipped:recipients.length});
   const results:boolean[]=[];
   for(let start=0;start<uniqueEmails.length;start+=8){
    const chunk=uniqueEmails.slice(start,start+8);
    results.push(...await Promise.all(chunk.map(email=>classAdmissionMail(email,subject,body,
     "class-contact-"+input.requestId+"-"+createHash("sha256").update(email).digest("hex").slice(0,24)))));
   }
   const sent=results.filter(Boolean).length;
   const addressedPeople=[...emailsByPerson.values()].filter(set=>set.size>0).length;
   return reply({ok:true,sent,failed:results.length-sent,skipped:recipients.length-addressedPeople});
  }
  if(input?.action==="saveMemo"){
   const classId=input.classId,day=input.day,memo=typeof input.memo==="string"?input.memo.trim():null;
   if(typeof classId!=="string"||!classIdPattern.test(classId)||typeof day!=="string"||
    !/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||
    new Date(Date.parse(day)).toISOString().slice(0,10)!==day||memo===null||memo.length>5000)
    return fail("運営メモの内容を確認してください。");
   const today=classCalendarToday();
   if(day<dateShift(today,-30)||day>dateShift(today,90))return fail("開催日を確認してください。");
   const [classResult,scheduleResult]=await Promise.all([
    db.from("school_classes").select(columns).eq("school_id",school).eq("id",classId).maybeSingle(),
    db.from("school_class_monthly_schedules").select("days").eq("class_id",classId).eq("month",day.slice(0,7)+"-01").maybeSingle()
   ]);
   if(classResult.error||scheduleResult.error)throw classResult.error??scheduleResult.error;
   if(!classResult.data)return fail("開催枠を確認してください。",404);
   const item=classResult.data as unknown as SchoolClass;
   const scheduled=scheduleResult.data?.days??generateClassDays(item,day.slice(0,7),false);
   if(!scheduled.includes(day))return fail("開催日ではありません。",409);
   const saved=await db.from("school_class_operation_notes").upsert({school_id:school,class_id:classId,session_on:day,memo,updated_by:user.id,updated_at:new Date().toISOString()},
    {onConflict:"school_id,class_id,session_on"});
   if(saved.error?.code==="42P01"||saved.error?.code==="PGRST205")return fail("この環境では運営メモの保存機能がまだ有効化されていません。",503);
   if(saved.error)throw saved.error;
   return reply({ok:true,saved:true});
  }
  const classId=input?.classId,day=input?.day,rawRecords=input?.records;
  if(typeof classId!=="string"||!classIdPattern.test(classId)||typeof day!=="string"||
    !/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day))||
    new Date(Date.parse(day)).toISOString().slice(0,10)!==day||!Array.isArray(rawRecords)||
    rawRecords.length<1||rawRecords.length>1000)return fail("出欠の内容を確認してください。");
  const today=classCalendarToday();
  if(day<dateShift(today,-30)||day>dateShift(today,90))return fail("開催日を確認してください。");
  const records:{enrollment_id:string;actual:"present"|"absent"|null}[]=[];
  const seen=new Set<string>();
  for(const record of rawRecords){
   if(!record||typeof record.enrollmentId!=="string"||!classIdPattern.test(record.enrollmentId)||
      !(record.actual===null||record.actual==="present"||record.actual==="absent")||seen.has(record.enrollmentId))
    return fail("出欠の内容を確認してください。");
   seen.add(record.enrollmentId);
   records.push({enrollment_id:record.enrollmentId,actual:record.actual});
  }
  const [classResult,scheduleResult]=await Promise.all([
   db.from("school_classes").select(columns).eq("school_id",school).eq("id",classId).maybeSingle(),
   db.from("school_class_monthly_schedules").select("days").eq("class_id",classId).eq("month",day.slice(0,7)+"-01").maybeSingle()
  ]);
  if(classResult.error||scheduleResult.error)throw classResult.error??scheduleResult.error;
  if(!classResult.data)return fail("開催枠を確認してください。",404);
  const item=classResult.data as unknown as SchoolClass;
  const scheduled=scheduleResult.data?.days??generateClassDays(item,day.slice(0,7),false);
  if(!scheduled.includes(day))return fail("開催日ではありません。",409);
  const ids=records.map(record=>record.enrollment_id);
  const [members,bookings,existing,admissions]=await Promise.all([
    db.from("school_enrollments").select("id,status,ends_on,class_participation,assignments:school_class_assignments(class_id,self_selected)").eq("school_id",school).in("id",ids),
   db.from("school_class_visit_reservations").select("enrollment_id").eq("school_id",school).eq("class_id",classId).eq("visit_on",day).in("enrollment_id",ids),
   db.from("school_attendance").select("enrollment_id").eq("school_id",school).eq("class_id",classId).eq("lesson_date",day).in("enrollment_id",ids),
   db.from("school_admission_cases").select("enrollment_id,starts_on").eq("school_id",school).in("enrollment_id",ids).not("starts_on","is",null)
  ]);
  for(const result of [members,bookings,existing,admissions])if(result.error)throw result.error;
  if(members.data.length>=1000)return fail("対象者の件数が上限を超えています。",409);
  const memberById=new Map(members.data.map(member=>[member.id,member]));
  const booked=new Set(bookings.data.map(row=>row.enrollment_id));
  const recorded=new Set(existing.data.map(row=>row.enrollment_id));
  const starts=new Map<string,string>();
  for(const row of admissions.data)if(row.enrollment_id&&row.starts_on){
   const previous=starts.get(row.enrollment_id);
   if(!previous||row.starts_on<previous)starts.set(row.enrollment_id,row.starts_on);
  }
  for(const id of ids){
   const member=memberById.get(id);
   if(recorded.has(id))continue;
   const assigned=member?.assignments?.some((assignment:{class_id:string;self_selected?:boolean})=>
    assignment.class_id===classId&&(assignment.self_selected||member.class_participation!=="flexible"));
   if(!member||member.status!=="active"||(member.ends_on&&day>member.ends_on)||(!assigned&&!booked.has(id))||(starts.get(id)&&day<starts.get(id)!))
    return fail("参加対象者を確認してください。",409);
  }
  const result=await db.from("school_attendance").upsert(records.map(record=>({
   school_id:school,class_id:classId,lesson_date:day,enrollment_id:record.enrollment_id,actual:record.actual
  })),{onConflict:"school_id,class_id,lesson_date,enrollment_id"});
  if(result.error)throw result.error;
  return reply({ok:true,saved:records.length});
 }catch{return fail("出欠を保存できませんでした。",500);}
}
