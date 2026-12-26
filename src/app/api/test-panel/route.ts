import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {subscriptionReaderDecision} from "@/lib/parari/workSubscriptions/accessServer";
import {compileAuthorizedWork} from "@/lib/parari/reader/compileAuthorizedWork";
import {testUuid,testBank,type TestData} from "@/lib/parari/test/ssot";
import {hasStepRule} from "@/lib/parari/stepbook/policy";
import {testHash,makeSelection,selectedItems,gradeTest} from "@/lib/parari/test/grade";
export const runtime="nodejs";
const response=(data:object,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store"}});
const fail=(status:number)=>response({ok:false},status);
async function authorized(request:NextRequest,workId:unknown,testId:unknown){
 if(typeof workId!=="string"||typeof testId!=="string"||!testUuid.test(workId)||!testUuid.test(testId))return {error:400} as const;
 const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return {error:401} as const;
 const {data:auth}=await db.auth.getUser(token);const user=auth.user?.id;
 if(!user)return {error:401} as const;
 const {data:work,error}=await db.from("parari_books").select("id,owner,content,visibility,is_deleted,expires_at,revision").eq("id",workId).maybeSingle();
 if(error)throw error;
 if(!work||work.is_deleted||(work.expires_at&&Date.parse(work.expires_at)<=Date.now()))return {error:404} as const;
 const {data:sale,error:saleError}=await db.from("commerce_products").select("id").eq("work_id",workId).eq("product_type","work").eq("active",true).limit(1).maybeSingle();
 if(saleError)throw saleError;
 const subscriptionDecision=await subscriptionReaderDecision(work,user);
 if(subscriptionDecision==="locked"||subscriptionDecision==="denied")return {error:404} as const;
 const owner=work.owner===user;
 let allowed=owner||subscriptionDecision==="subscriber"||(!sale&&["public","unlisted"].includes(work.visibility));
 if(!allowed){
  const {data,error}=await db.from("parari_work_collaborators").select("role").eq("work_id",workId).eq("user_id",user).maybeSingle();
  if(error)throw error;allowed=data?.role==="editor";
 }
 if(!allowed){
  const now=new Date().toISOString();
  const {data,error}=await db.from("commerce_entitlements").select("id").eq("user_id",user).eq("work_id",workId).eq("status","active").lte("starts_at",now).or("expires_at.is.null,expires_at.gt."+now).or("remaining_uses.is.null,remaining_uses.gt.0").limit(1).maybeSingle();
  if(error)throw error;allowed=!!data;
 }
 if(!allowed)return {error:404} as const;
 const found:{test:TestData;sheetId:string}[]=[];
 const compiled=await compileAuthorizedWork(work,user,{collectTest:(test,sheetId)=>{if(test.id===testId)found.push({test,sheetId});}});
 if(compiled.error||!compiled.reader||found.length!==1)return {error:404} as const;
 const {test,sheetId}=found[0],bank=testBank(test);
 if(!bank)return {error:409} as const;
 const course=compiled.reader.stepbook;
 const step=course?.steps.find(s=>s.sheetId===sheetId);
 if(course&&!owner&&(!course.enrolled||!step?.unlocked))return {error:404} as const;
 const gate=!!step&&hasStepRule(step.policy,"test");
 const pass=gate?Math.max(test.pass,step.policy.pass):test.pass;
 return {work,user,owner,test,bank,pass,hash:testHash(test,pass),step:gate&&!owner?step:null};
}
export async function GET(request:NextRequest){
 try{
  const ctx=await authorized(request,request.nextUrl.searchParams.get("workId"),request.nextUrl.searchParams.get("testId"));if("error" in ctx)return fail(ctx.error!);
  const {work,test,user,owner,pass}=ctx;
  const {data,error,count}=await db.from("parari_test_attempts").select("score,passed,submitted_at",{count:"exact"}).eq("work_id",work.id).eq("test_id",test.id).eq("user_id",user).not("submitted_at","is",null).order("submitted_at",{ascending:false}).limit(20);
  if(error)throw error;
  let analytics;
  if(owner){
   const {data:rows,error,count:total}=await db.from("parari_test_attempts").select("score,passed,user_id",{count:"exact"}).eq("work_id",work.id).eq("test_id",test.id).neq("user_id",user).not("submitted_at","is",null).limit(1000);
   if(error)throw error;
   analytics={attempts:total??0,participants:new Set(rows?.map(r=>r.user_id)).size,passed:rows?.filter(r=>r.passed).length??0,average:rows?.length?Math.round(rows.reduce((n,r)=>n+r.score,0)/rows.length):null,truncated:(total??0)>(rows?.length??0)};
  }
  return response({ok:true,history:data,count,pass,analytics});
 }catch{return fail(503);}
}
export async function POST(request:NextRequest){
 try{
  const body=await request.json();
  const ctx=await authorized(request,body.workId,body.testId);if("error" in ctx)return fail(ctx.error!);
  const {work,user,test,bank,pass,hash,step}=ctx;
  if(body.action==="start"){
   const {data,error}=await db.rpc("parari_test_start",{p_work:work.id,p_test:test.id,p_user:user,p_hash:hash,p_selection:makeSelection(test,bank),p_retry:test.retry,p_revision:work.revision});
   if(error)throw error;if(data?.limited)return response({ok:false,limited:true},409);if(!data)return fail(409);
   const items=selectedItems(bank,data.selection);if(!items)return fail(409);
   return response({ok:true,id:data.id,pass,questions:items.map(i=>i.public)});
  }
  if(body.action!=="submit"||typeof body.attemptId!=="string"||!testUuid.test(body.attemptId))return fail(400);
  const {data:attempt,error}=await db.from("parari_test_attempts").select("selection").eq("id",body.attemptId).eq("work_id",work.id).eq("test_id",test.id).eq("user_id",user).eq("source_hash",hash).maybeSingle();
  if(error)throw error;if(!attempt)return fail(409);
  const items=selectedItems(bank,attempt.selection);if(!items)return fail(409);
  const grade=gradeTest(items,body.answers);if(!grade)return fail(400);
  const {data,error:saveError}=await db.rpc("parari_test_submit",{p_work:work.id,p_test:test.id,p_user:user,p_attempt:body.attemptId,p_hash:hash,p_score:grade.score,p_pass:grade.score>=pass,p_correct:grade.correct,p_retry:test.retry,p_revision:work.revision,p_step:step?.pageId??null,p_step_revision:step?.revision??null});
  if(saveError)throw saveError;if(!data)return fail(409);
  return response({ok:true,score:data.score,passed:data.passed,pass,correct:data.correct,stepbook:!!step,...(test.feedback?{feedback:items.map(i=>({answer:i.answer,guide:i.guide}))}:{})});
 }catch{return fail(503);}
}
