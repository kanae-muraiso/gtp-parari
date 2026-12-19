// 2026-12-19 JST — server-only STEPBOOK access, strictly scoped by actual BOOK/PAGE_REF.
import "server-only";
import {learningCanRead} from "@/lib/parari/learning/access";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {parseBlocks} from "@/lib/parari/ssot-v2/parseBlocks";
import {parseBookPageRefs} from "@/lib/parari/book/pageRefs";
import {pageTranslationSourceOnly} from "@/lib/parari/i18n/pageTranslationSsot";
import {filterPanelAudience} from "@/lib/parari/reader/filterPanelAudience";
import {isStepbookBook,validStepbookBook,stepbookParent,readStepPolicy,stepStates,hasStepRule,type StepReaderState,type StepReceipt} from "./policy";
import {explicitStepTest} from "@/lib/parari/test/ssot";
import {prepareQuiz,gradeQuiz} from "./quiz";
const fields="id,owner,title,content,visibility,is_deleted,expires_at,revision";
export const enrollmentTable="parari_stepbook_enrollments",progressTable="parari_stepbook_progress";
export type CourseWork={id:string;owner:string;title:string|null;content:string|null;visibility:string|null;is_deleted:boolean|null;expires_at:string|null;revision:number};
type Enrollment={book_id:string;user_id:string;started_at:string;cancelled_at:string|null;notify:boolean};
const active=(w:CourseWork)=>!w.is_deleted&&(!w.expires_at||Date.parse(w.expires_at)>Date.now());
export const publiclyEnrollable=(w:CourseWork)=>active(w)&&(w.visibility==="public"||w.visibility==="unlisted");
export async function courseAccessible(w:CourseWork,userId:string|null){return publiclyEnrollable(w)||(active(w)&&await learningCanRead(w,userId));}
export async function courseWork(id:string):Promise<CourseWork|null>{
 const {data,error}=await db.from("parari_books").select(fields).eq("id",id).maybeSingle();
 if(error)throw error;return data as CourseWork|null;
}
export async function loadCourse(book:CourseWork){
 if(!active(book)||!validStepbookBook(book.content??""))return null;
 const policy=readStepPolicy(book.content??"");if(!policy)return null;
 const refs=parseBookPageRefs(book.content??"");
 const ids=refs.map(ref=>ref.id),allIds=[book.id,...ids];
 // Never implicitly grant access to separately sold works.
 const {data:sales,error:saleError}=await db.from("commerce_products").select("work_id").in("work_id",allIds).eq("active",true);
 if(saleError)throw saleError;if(sales?.length)return null;
 if(!ids.length)return {book,pages:[],steps:[]};
 const {data,error}=await db.from("parari_books").select(fields).in("id",ids).eq("owner",book.owner);
 if(error)throw error;
 const rows=new Map((data as CourseWork[]??[]).map(row=>[row.id,row]));
 const pages:CourseWork[]=[],steps:{pageId:string;policy:NonNullable<ReturnType<typeof readStepPolicy>>}[]=[];
 for(const id of ids){
   const page=rows.get(id);
   // Only dedicated private copies with this exact origin may be released.
   if(!page||!active(page)||page.visibility!=="private"||stepbookParent(page.content??"")!==book.id)return null;
   const blocks=parseBlocks(pageTranslationSourceOnly(page.content??""));
   if(blocks.filter(b=>b.kind==="panel"&&["PAGE","PAGEINFO"].includes(b.tag)).length!==1||blocks.some(b=>b.kind==="panel"&&["BOOK","BOOKINFO","CHAPTER","CHAPTERINFO","WEB","WEBINFO","WEBPAGE","PAGE_REF"].includes(b.tag)))return null;
   const rule=readStepPolicy(page.content??"",policy);if(!rule)return null;
   pages.push(page);steps.push({pageId:id,policy:rule});
 }
 return {book,pages,steps};
}
type Course=NonNullable<Awaited<ReturnType<typeof loadCourse>>>;
export async function courseState(course:Course,userId:string|null):Promise<StepReaderState>{
 const owner=userId===course.book.owner;
 let enrollment:Enrollment|null=null,receipts:StepReceipt[]=[];
 const accessible=await courseAccessible(course.book,userId);
 if(userId&&!owner&&accessible){
   const {data,error}=await db.from(enrollmentTable).select("book_id,user_id,started_at,cancelled_at,notify").eq("book_id",course.book.id).eq("user_id",userId).maybeSingle();
   if(error)throw error;enrollment=data as Enrollment|null;
   if(enrollment&&!enrollment.cancelled_at){
     const r=await db.from(progressTable).select("page_id,confirmed_at,passed_at").eq("book_id",course.book.id).eq("user_id",userId);
     if(r.error)throw r.error;receipts=(r.data??[]) as StepReceipt[];
   }
 }
 const enrolled=!!enrollment&&!enrollment.cancelled_at;
 const states=stepStates(course.steps,receipts,enrolled?enrollment!.started_at:null);
 return {owner,enrolled,...(course.book.visibility==="private"?{notificationsAvailable:false}:{}),notifications:enrolled&&!!enrollment?.notify&&publiclyEnrollable(course.book),canEnroll:!owner&&accessible&&course.pages.length>0&&courseReady(course),
   steps:states.map((state,i)=>({...state,unlocked:owner||state.unlocked,title:course.pages[i].title??"STEP "+(i+1),
   ...(owner||state.unlocked?{revision:course.pages[i].revision}:{} )}))};
}
function visibleSource(page:CourseWork){return filterPanelAudience(pageTranslationSourceOnly(page.content??""),"subscriber");}
export function courseReady(course:Course){
 return course.pages.length>0&&course.steps.every((step,i)=>!hasStepRule(step.policy,"test")||(explicitStepTest(visibleSource(course.pages[i]))??!!prepareQuiz(visibleSource(course.pages[i])) ));
}
export function stepReaderSource(page:CourseWork,state:StepReaderState["steps"][number],owner:boolean){
 if(owner)return {body:pageTranslationSourceOnly(page.content??""),quiz:undefined};
 const source=visibleSource(page);
 if(!hasStepRule(state.policy,"test"))return {body:source,quiz:undefined};
 const explicit=explicitStepTest(source);
 if(explicit!==null)return explicit?{body:source,quiz:undefined}:null;
 const quiz=prepareQuiz(source);
 // Removed graded QA blocks never traverse the normal reader's answer-bearing QA projection.
 if(!quiz)return null;
 return {body:quiz.body,quiz:quiz.questions};
}
export async function joinCourse(course:Course,userId:string){
 if(!(await courseAccessible(course.book,userId))||course.book.owner===userId||!courseReady(course))return false;
 const {data,error}=await db.rpc("parari_stepbook_join",{p_book:course.book.id,p_user:userId,p_revision:course.book.revision});
 if(error)throw error;return data===true;
}
export async function recordStep(course:Course,userId:string,body:{pageId:string;revision:number;action:string;answers?:unknown}){
 const state=await courseState(course,userId),step=state.steps.find(s=>s.pageId===body.pageId),page=course.pages.find(p=>p.id===body.pageId);
 if(!state.enrolled||!step?.unlocked||!page||page.revision!==body.revision)return {ok:false,status:409};
 let score:number|null=null,passed=false;
 if(body.action==="test"){
   if(!hasStepRule(step.policy,"test"))return {ok:false,status:400};
   if(explicitStepTest(visibleSource(page))!==null)return {ok:false,status:409};
   const quiz=prepareQuiz(visibleSource(page));if(!quiz)return {ok:false,status:409};
   score=gradeQuiz(quiz.items,body.answers);if(score===null)return {ok:false,status:400};
   passed=score>=step.policy.pass;
 }else if(body.action!=="confirm")return {ok:false,status:400};
 const {data,error}=await db.rpc("parari_stepbook_record",{p_book:course.book.id,p_user:userId,p_page:page.id,p_book_revision:course.book.revision,p_page_revision:page.revision,p_confirm:body.action==="confirm",p_score:score,p_pass:passed});
 if(error)throw error;if(data!==true)return {ok:false,status:409};
 return {ok:true,status:200,score,passed,progress:await courseState(course,userId)};
}
export async function listCourses(userId:string){
 const {data,error}=await db.from(enrollmentTable).select("book_id,started_at").eq("user_id",userId).is("cancelled_at",null).limit(200);
 if(error)throw error;
 const result:{id:string;title:string;completed:number;total:number;nextAt:string|null}[]=[];
 for(const row of data??[]){
   const book=await courseWork(row.book_id);if(!book||!(await courseAccessible(book,userId)))continue;
   const course=await loadCourse(book);if(!course)continue;
   const state=await courseState(course,userId);
   result.push({id:book.id,title:book.title??"STEPBOOK",completed:state.steps.filter(s=>s.complete).length,total:state.steps.length,nextAt:state.steps.find(s=>!s.unlocked)?.dueAt??null});
 }
 return result;
}
export async function setCourseNotifications(id:string,userId:string,enabled:boolean){
 if(enabled){const book=await courseWork(id);if(!book||!publiclyEnrollable(book))return false;}
 const {data,error}=await db.from(enrollmentTable).update({notify:enabled,next_scan_at:new Date().toISOString()}).eq("book_id",id).eq("user_id",userId).is("cancelled_at",null).select("book_id");
 if(error)throw error;return (data??[]).length===1;
}
export async function cancelCourse(id:string,userId:string){
 const {error}=await db.from(enrollmentTable).update({cancelled_at:new Date().toISOString(),notify:false}).eq("book_id",id).eq("user_id",userId).is("cancelled_at",null);
 if(error)throw error;
}
export async function courseAnalytics(course:Course,userId:string){
 if(course.book.owner!==userId)return null;
 const {data,error}=await db.from(enrollmentTable).select("user_id,started_at,cancelled_at").eq("book_id",course.book.id).limit(1000);
 if(error)throw error;
 const enrolled=(data??[]).filter(row=>!row.cancelled_at);
 const {data:receipts,error:progressError}=await db.from(progressTable).select("user_id,page_id,confirmed_at,passed_at").eq("book_id",course.book.id).limit(10000);
 if(progressError)throw progressError;
 const byUser=new Map<string,StepReceipt[]>();
 for(const row of receipts??[]){const current=byUser.get(row.user_id)??[];current.push(row);byUser.set(row.user_id,current);}
 const states=enrolled.map(r=>stepStates(course.steps,byUser.get(r.user_id)??[],r.started_at));
 return {enrolled:enrolled.length,totalEnrollments:(data??[]).length,completed:states.filter(s=>s.length>0&&s.every(step=>step.complete)).length,truncated:(data??[]).length===1000||(receipts??[]).length===10000,
   steps:course.pages.map((p,i)=>({pageId:p.id,number:i+1,title:p.title,complete:states.filter(s=>s[i]?.complete).length,unlocked:states.filter(s=>s[i]?.unlocked).length}))};
}
