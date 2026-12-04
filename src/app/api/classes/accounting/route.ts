import { NextRequest,NextResponse } from "next/server";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { classBusinessId,canManageClassStudio } from "@/lib/classBusinessScope";

export const runtime="nodejs";
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
const fail=(message:string,status=400)=>reply({ok:false,message},status);
const monthPattern=/^\d{4}-(0[1-9]|1[0-2])$/;
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

async function authorize(request:NextRequest){
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  const auth=token?await db.auth.getUser(token):null;
  const user=auth?.data.user;
  const scope=request.nextUrl.searchParams.get("business");
  if(!user||auth?.error||!scope||!await canManageClassStudio(user.id))return null;
  const school=await classBusinessId(user.id,scope);
  return school?{user,school}:null;
}

export async function GET(request:NextRequest){
  try{
    const access=await authorize(request);
    if(!access)return fail("事業を確認してください。",404);
    const month=request.nextUrl.searchParams.get("month")??new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Tokyo"}).slice(0,7);
    if(!monthPattern.test(month))return fail("対象月を確認してください。");
    const serviceMonth=month+"-01";
    const [dues,enrollments]=await Promise.all([
      db.from("school_class_monthly_dues").select("id,enrollment_id,service_month,amount_yen,payment_method,status,due_on,paid_at")
        .eq("school_id",access.school).eq("service_month",serviceMonth).order("due_on").limit(1000),
      db.from("school_enrollments").select("id,name,contract_fee_yen,contract_payment_method")
        .eq("school_id",access.school).eq("status","active").limit(1000),
    ]);
    if(dues.error||enrollments.error)throw dues.error??enrollments.error;
    if(dues.data.length>=1000||enrollments.data.length>=1000)return fail("対象者の件数が上限を超えています。",409);
    const members=new Map(enrollments.data.map(row=>[row.id,row]));
    const unconfigured=enrollments.data.filter(row=>Number(row.contract_fee_yen??0)>0&&!row.contract_payment_method).length;
    return reply({ok:true,serviceMonth,unconfigured,dues:dues.data.map(row=>({
      ...row,memberName:members.get(row.enrollment_id)?.name??"在籍情報なし",
    }))});
  }catch(error){
    console.error("[class accounting] read failed",error instanceof Error?error.name:"database error");
    return fail("月謝台帳を取得できませんでした。",500);
  }
}

export async function POST(request:NextRequest){
  try{
    const access=await authorize(request);
    if(!access)return fail("事業を確認してください。",404);
    const input=await request.json().catch(()=>null);
    if(input?.action==="createMonth"){
      if(typeof input.month!=="string"||!monthPattern.test(input.month))return fail("対象月を確認してください。");
      const result=await db.rpc("create_class_monthly_dues",{
        p_owner:access.user.id,p_school:access.school,p_service_month:input.month+"-01",
      });
      if(result.error?.code==="22023")return fail("対象月を確認してください。");
      if(result.error?.code==="P0002")return fail("事業を確認してください。",404);
      if(result.error)throw result.error;
      return reply({ok:true,result:result.data});
    }
    if(input?.action==="recordPayment"&&typeof input.id==="string"&&idPattern.test(input.id)){
      const result=await db.rpc("record_class_monthly_due_payment",{
        p_owner:access.user.id,p_school:access.school,p_due:input.id,
      });
      if(result.error?.code==="22023")return fail("この入金は手動で記録できません。支払方法と状態を確認してください。",409);
      if(result.error?.code==="P0002")return fail("入金記録が見つかりません。",404);
      if(result.error)throw result.error;
      return reply({ok:true});
    }
    return fail("会計操作を確認してください。");
  }catch(error){
    console.error("[class accounting] update failed",error instanceof Error?error.name:"database error");
    return fail("会計情報を保存できませんでした。",500);
  }
}
