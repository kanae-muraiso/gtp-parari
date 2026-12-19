import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {testUuid as uuid} from "@/lib/parari/test/ssot";
import {assignments,managedSchools,workOptions,recipients,progress,parallelProgress,type Assignment,type Member} from "@/lib/parari/learning/server";
export const runtime="nodejs",dynamic="force-dynamic";
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
const fail=(message:string,status=400)=>reply({ok:false,message},status);
const valid=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
async function actor(req:NextRequest){
 const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return null;
 const {data,error}=await db.auth.getUser(token);return error?null:data.user?.id??null;
}
async function owned(user:string,school:string){return valid(school)&&(await managedSchools(user)).some(s=>s.id===school);}
async function lookup(id:string,school:string){
 const {data,error}=await db.from(assignments).select("*").eq("id",id).eq("school_id",school).maybeSingle();
 if(error)throw error;return data as Assignment|null;
}
async function teacherOptions(school:string,user:string){
 const [catalog,members,classes,courses,list]=await Promise.all([
  db.rpc("parari_learning_catalog",{p_school:school,p_owner:user}),
  db.rpc("parari_learning_members",{p_school:school}),
  db.from("school_classes").select("id,name,product_id").eq("school_id",school).order("name"),
  db.from("school_class_products").select("id,name").eq("school_id",school).order("name"),
  db.from(assignments).select("*").eq("school_id",school).is("archived_at",null).order("created_at",{ascending:false}).limit(201)
 ]);
 for(const r of [catalog,members,classes,courses,list])if(r.error)throw r.error;
 return {works:(catalog.data??[]).slice(0,500),members:((members.data??[]) as Member[]).map(m=>({id:m.enrollment_id,name:m.name})),classes:classes.data??[],courses:courses.data??[],assignments:(list.data??[]).slice(0,200),truncated:(catalog.data??[]).length>500||(list.data??[]).length>200};
}
export async function GET(req:NextRequest){
 try{
  const user=await actor(req);if(!user)return fail("ログインが必要です。",401);
  const params=req.nextUrl.searchParams,school=params.get("school");
  if(params.get("teacher")==="1"){
   const schools=await managedSchools(user);
   if(!school)return reply({ok:true,schools});
   if(!valid(school)||!schools.some(s=>s.id===school))return fail("教室を管理する権限がありません。",403);
   const work=params.get("work"),assignment=params.get("assignment");
   if(work){
    if(!valid(work))return fail("教材を選択してください。");
    const options=await workOptions(school,work,user);
    return options?reply({ok:true,options}):fail("この教材は割り当てできません。",409);
   }
   if(assignment){
    if(!valid(assignment))return fail("課題を選択してください。");
    const a=await lookup(assignment,school);if(!a||a.archived_at)return fail("課題がありません。",404);
    const page=Math.max(0,Math.min(1000,Number(params.get("page"))||0));
    if(!Number.isInteger(page))return fail("無効なページです。");
    const members=(await recipients(a.id)).sort((a,b)=>a.name.localeCompare(b.name,"ja")||a.enrollment_id.localeCompare(b.enrollment_id));
    const rows=await parallelProgress(members.slice(page*30,page*30+30),async m=>({id:m.enrollment_id,name:m.name,...await progress(a,m)}));
    return reply({ok:true,rows,total:members.length,page});
   }
   return reply({ok:true,schools,...await teacherOptions(school,user)});
  }
  // Only the DB's current, direct-learner assignments are returned.
  const {data:mine,error}=await db.rpc("parari_learning_my",{p_user:user});if(error)throw error;
  const mappings=(mine??[]) as {assignment_id:string;enrollment_id:string}[];
  if(!mappings.length)return reply({ok:true,items:[],truncated:false});
  const maps=new Map(mappings.slice(0,100).map(r=>[r.assignment_id,r.enrollment_id]));
  let q=db.from(assignments).select("*,school:class_schools(name)").in("id",[...maps.keys()]).is("archived_at",null).order("created_at",{ascending:false});
  if(school){if(!valid(school))return fail("教室が見つかりません。",404);q=q.eq("school_id",school);}
  const {data,error:err}=await q;if(err)throw err;
  const items=await parallelProgress(data??[],async(row)=>{
   const a=row as Assignment&{school:{name:string}|null};
   return {id:a.id,workId:a.work_id,title:a.title,school:a.school?.name??"",completion:a.completion,startsAt:a.starts_at,dueAt:a.due_at,...await progress(a,{user_id:user,enrollment_id:maps.get(a.id)!})};
  });
  return reply({ok:true,items,truncated:mappings.length>100});
 }catch(e){console.error("[learning] GET failed",e instanceof Error?e.message:"database error");return fail("学習情報を取得できませんでした。",503);}
}
export async function POST(req:NextRequest){
 try{
  const user=await actor(req);if(!user)return fail("ログインが必要です。",401);
  const b=await req.json().catch(()=>null);if(!b)return fail("無効な入力です。");
  if(b.action==="confirm"){
   if(!valid(b.id))return fail("課題がありません。");
   const {data,error}=await db.rpc("parari_learning_confirm",{p_assignment:b.id,p_user:user});
   if(error)throw error;return data===true?reply({ok:true}):fail("課題を確認できません。",403);
  }
  if(!valid(b.school)||!await owned(user,b.school))return fail("教室を管理する権限がありません。",403);
  if(b.action==="archive"){
   if(!valid(b.id))return fail("課題を選択してください。");
   const {data,error}=await db.from(assignments).update({archived_at:new Date().toISOString()}).eq("id",b.id).eq("school_id",b.school).is("archived_at",null).select("id").maybeSingle();
   if(error)throw error;return data?reply({ok:true}):fail("課題がありません。",404);
  }
  if(b.action!=="create"||!valid(b.work)||typeof b.title!=="string"||!b.title.trim()||b.title.trim().length>200||!["school","course","class","student"].includes(b.target)||!["read","test","pass","stepbook"].includes(b.completion))return fail("課題の設定を確認してください。");
  const options=await workOptions(b.school,b.work,user);
  if(!options)return fail("この教材は割り当てできません。",409);
  if((options.kind==="stepbook")!==(b.completion==="stepbook"))return fail("STEPBOOKは受講完了を条件にしてください。");
  const needsTest=["test","pass"].includes(b.completion);
  if(needsTest&&(!valid(b.testId)||!options.tests.some(t=>t.id===b.testId)))return fail("有効なTESTを選んでください。");
  const target=b.target==="school"?null:b.targetId;
  if(b.target!=="school"){
   if(!valid(target))return fail("対象を指定してください。");
   if(b.target==="student"){
    const {data,error}=await db.rpc("parari_learning_members",{p_school:b.school});if(error)throw error;
    if(!((data??[]) as Member[]).some(m=>m.enrollment_id===target))return fail("本人アカウントに紐づく在籍生徒を選択してください。");
   }else{
    const {data,error}=await db.from(b.target==="class"?"school_classes":"school_class_products").select("id").eq("school_id",b.school).eq("id",target).maybeSingle();
    if(error)throw error;if(!data)return fail("対象が見つかりません。");
   }
  }
  const starts=b.startsAt?Date.parse(b.startsAt):Date.now(),due=b.dueAt?Date.parse(b.dueAt):null;
  if(!Number.isFinite(starts)||(due!==null&&(!Number.isFinite(due)||due<starts)))return fail("開始日時と期限を確認してください。");
  const {data,error}=await db.from(assignments).insert({school_id:b.school,work_id:b.work,title:b.title.trim(),target_kind:b.target,target_id:target,completion:b.completion,test_id:needsTest?b.testId:null,starts_at:new Date(starts).toISOString(),due_at:due===null?null:new Date(due).toISOString()}).select("id").single();
  if(error?.code==="23505")return fail("同じ教材・対象の有効な課題が既にあります。先に割当を解除してください。",409);
  if(error)throw error;return reply({ok:true,id:data.id});
 }catch(e){console.error("[learning] POST failed",e instanceof Error?e.message:"database error");return fail("課題を更新できませんでした。",503);}
}
