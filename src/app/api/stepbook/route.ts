// 2026-12-19 JST — STEPBOOK enroll/read/test; no client can set pass or release state.
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {stepUuid} from "@/lib/parari/stepbook/policy";
import {courseWork,loadCourse,courseState,joinCourse,recordStep,listCourses,cancelCourse,courseAnalytics,courseAccessible,setCourseNotifications} from "@/lib/parari/stepbook/server";
export const runtime="nodejs",dynamic="force-dynamic";
const json=(data:unknown,status=200)=>NextResponse.json(data,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
async function actor(req:NextRequest){const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];if(!token)return null;const {data,error}=await db.auth.getUser(token);return error?null:data.user?.id??null;}
export async function GET(req:NextRequest){
 try{
  const user=await actor(req),bookId=req.nextUrl.searchParams.get("bookId");
  if(!bookId)return user?json({ok:true,books:await listCourses(user)}):json({ok:false},401);
  if(!stepUuid.test(bookId))return json({ok:false},400);
  const book=await courseWork(bookId);
  if(!book||(!(await courseAccessible(book,user))&&book.owner!==user))return json({ok:false},404);
  const course=await loadCourse(book);if(!course)return json({ok:false},404);
  if(req.nextUrl.searchParams.get("author")==="1")return user===book.owner?json({ok:true,analytics:await courseAnalytics(course,user)}):json({ok:false},403);
  return json({ok:true,book:{id:book.id,title:book.title},progress:await courseState(course,user)});
 }catch{return json({ok:false},503);}
}
export async function POST(req:NextRequest){
 try{
  const user=await actor(req);if(!user)return json({ok:false},401);
  const body=await req.json().catch(()=>null);
  if(typeof body?.bookId!=="string"||!stepUuid.test(body.bookId))return json({ok:false},400);
  const book=await courseWork(body.bookId);if(!book||!(await courseAccessible(book,user)))return json({ok:false},404);
  const course=await loadCourse(book);if(!course)return json({ok:false},404);
  if(body.action==="join")return await joinCourse(course,user)?json({ok:true,progress:await courseState(course,user)}):json({ok:false},409);
  if(body.action==="notifications"&&typeof body.enabled==="boolean")return await setCourseNotifications(book.id,user,body.enabled)?json({ok:true}):json({ok:false},409);
  if(typeof body.pageId!=="string"||!stepUuid.test(body.pageId)||!Number.isInteger(body.revision))return json({ok:false},400);
  const result=await recordStep(course,user,body);return json(result,result.status);
 }catch{return json({ok:false},503);}
}
export async function DELETE(req:NextRequest){
 try{const user=await actor(req);if(!user)return json({ok:false},401);const body=await req.json().catch(()=>null);
 if(typeof body?.bookId!=="string"||!stepUuid.test(body.bookId))return json({ok:false},400);
 await cancelCourse(body.bookId,user);return json({ok:true});}catch{return json({ok:false},503);}
}
