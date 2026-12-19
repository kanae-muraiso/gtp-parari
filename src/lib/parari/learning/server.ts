import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {canManageClassStudio} from "@/lib/classBusinessScope";
import {compileAuthorizedWork} from "@/lib/parari/reader/compileAuthorizedWork";
import {testBank,type TestData} from "@/lib/parari/test/ssot";
import {isStepbookBook} from "@/lib/parari/stepbook/policy";
import {courseWork,loadCourse,courseReady,courseState} from "@/lib/parari/stepbook/server";
export type Assignment={id:string;school_id:string;work_id:string;title:string;target_kind:"school"|"course"|"class"|"student";target_id:string|null;completion:"read"|"test"|"pass"|"stepbook";test_id:string|null;starts_at:string;due_at:string|null;archived_at:string|null;created_at:string};
export type Member={enrollment_id:string;user_id:string;name:string};
export type Progress={state:"未着手"|"受講中"|"完了";score:number|null;attempts:number|null;completedAt:string|null;steps?:string;late:boolean};
export const assignments="parari_learning_assignments";
export async function managedSchools(user:string){
 const {data,error}=await db.from("profiles").select("is_monitor").eq("user_id",user).maybeSingle();
 if(error)throw error;
 if(!await canManageClassStudio(user,data?.is_monitor===true))return [];
 const schools=await db.from("class_schools").select("id,name").eq("owner_user_id",user).eq("tier","a").is("archived_at",null).order("name");
 if(schools.error)throw schools.error;
 return schools.data??[];
}
export async function workOptions(school:string,id:string,user:string){
 const permitted=await db.rpc("parari_learning_work_allowed",{p_work:id,p_school:school});
 if(permitted.error)throw permitted.error;if(permitted.data!==true)return null;
 const work=await courseWork(id);if(!work||work.owner!==user)return null;
 if(isStepbookBook(work.content??"")){
  const course=await loadCourse(work);
  return course&&courseReady(course)?{kind:"stepbook" as const,tests:[]}:null;
 }
 const candidates:TestData[]=[];
 // Use the actual reader compiler; never return source or correct answers.
 const compiled=await compileAuthorizedWork(work,user,{audiencePreview:"public",collectTest:(t)=>{if(testBank(t))candidates.push(t);}});
 if(compiled.error||!compiled.reader)return null;
 const tests=candidates.filter(t=>candidates.filter(x=>x.id===t.id).length===1).map(t=>({id:t.id,title:t.title,pass:t.pass}));
 return {kind:"work" as const,tests};
}
export async function recipients(id:string):Promise<Member[]>{
 const {data,error}=await db.rpc("parari_learning_recipients",{p_assignment:id});
 if(error)throw error;return (data??[]) as Member[];
}
const noProgress:Progress={state:"未着手",score:null,attempts:null,completedAt:null,late:false};
export async function progress(a:Assignment,m:Pick<Member,"enrollment_id"|"user_id">):Promise<Progress>{
 const result={...noProgress};
 if(Date.parse(a.starts_at)>Date.now())return result;
 if(a.completion==="read"){
  const {data,error}=await db.from("parari_learning_read_receipts").select("confirmed_at").eq("assignment_id",a.id).eq("enrollment_id",m.enrollment_id).maybeSingle();
  if(error)throw error;if(data){result.state="完了";result.completedAt=data.confirmed_at;}
 }else if(a.completion==="stepbook"){
  const w=await courseWork(a.work_id),course=w&&await loadCourse(w);
  if(course){
   const state=await courseState(course,m.user_id),done=state.steps.filter(s=>s.complete).length;
   result.steps=done+"/"+state.steps.length;
   result.state=state.enrolled?(state.steps.length>0&&done===state.steps.length?"完了":"受講中"):"未着手";
   // Existing course histories retain their original dates; no invented completion timestamp.
   if(result.state==="完了"){
    const {data,error}=await db.from("parari_stepbook_progress").select("confirmed_at,passed_at").eq("book_id",a.work_id).eq("user_id",m.user_id);
    if(error)throw error;
    const dates=(data??[]).flatMap(r=>[r.confirmed_at,r.passed_at]).filter(Boolean).sort();
    result.completedAt=dates.at(-1)??null;
   }
  }
 }else{
  const q=db.from("parari_test_attempts").select("score,passed,submitted_at",{count:"exact"}).eq("work_id",a.work_id).eq("test_id",a.test_id).eq("user_id",m.user_id);
  const [latest,completion]=await Promise.all([
   q.not("submitted_at","is",null).gte("submitted_at",a.starts_at).order("submitted_at",{ascending:false}).limit(1),
   (()=>{const q=db.from("parari_test_attempts").select("submitted_at").eq("work_id",a.work_id).eq("test_id",a.test_id).eq("user_id",m.user_id).gte("submitted_at",a.starts_at);return (a.completion==="pass"?q.eq("passed",true):q).order("submitted_at").limit(1);})()
  ]);
  if(latest.error||completion.error)throw latest.error??completion.error;
  result.attempts=latest.count??0;result.score=latest.data?.[0]?.score??null;
  result.completedAt=completion.data?.[0]?.submitted_at??null;
  result.state=result.completedAt?"完了":result.attempts?"受講中":"未着手";
 }
 // Deadline is advisory. Time-only course completion may have no receipt time.
 result.late=!!a.due_at&&(result.completedAt?Date.parse(result.completedAt)>Date.parse(a.due_at):result.state!=="完了"&&Date.now()>Date.parse(a.due_at));
 return result;
}
export async function parallelProgress<T,R>(items:T[],f:(item:T)=>Promise<R>):Promise<R[]>{
 const result:R[]=[];
 for(let i=0;i<items.length;i+=8)result.push(...await Promise.all(items.slice(i,i+8).map(f)));
 return result;
}
