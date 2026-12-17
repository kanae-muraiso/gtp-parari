// 2026-12-16 JST — owner-only newsletter operation controls / reader test list.
import {NextRequest,NextResponse} from "next/server";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {authorOperation,IssueOperationError,listTestIssues,mutateOperation,preparePublication,requireDraft,requireOwnedBook,resolveTestRecipients,validId,validRevision} from "@/lib/parari/newsletter/issueOperationsServer";
import {readNewsletterIssueSchedule} from "@/lib/parari/newsletter/issues";
export const runtime="nodejs";
const json=(value:unknown,status=200)=>NextResponse.json(value,{status,headers:{"Cache-Control":"private, no-store",Vary:"Authorization"}});
async function actor(req:NextRequest){
  const token=req.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if(!token)return null;
  const {data,error}=await supabaseAdmin.auth.getUser(token);
  return error?null:data.user?.id??null;
}
export async function GET(req:NextRequest){
  try{
    const user=await actor(req);if(!user)return json({ok:false},401);
    const bookId=req.nextUrl.searchParams.get("bookId");
    if(!bookId)return json({tests:await listTestIssues(user)});
    if(!validId(bookId))return json({ok:false},400);
    const book=await requireOwnedBook(bookId,user);
    return json(await authorOperation(book));
  }catch(e){return json({ok:false,message:e instanceof IssueOperationError?e.message:"発行情報を取得できません。"},e instanceof IssueOperationError?404:503);}
}
export async function POST(req:NextRequest){
  try {
    const user=await actor(req);if(!user)return json({ok:false},401);
    const b=await req.json().catch(()=>null);
    if(!validId(b?.bookId)||!validId(b?.issueId)||!validRevision(b?.bookRevision)||!validRevision(b?.issueRevision)||!["test","stop-test","schedule","cancel"].includes(b?.action))return json({ok:false,message:"発行設定が正しくありません。"},400);
    const book=await requireOwnedBook(b.bookId,user);
    if(book.revision!==b.bookRevision)throw new IssueOperationError("BOOKが変更されました。再読み込みしてください。");
    const issue=await requireDraft(book,b.issueId,b.issueRevision);
    let due:string|null=null, recipients:string[]=[];
    if(b.action==="test")recipients=await resolveTestRecipients(user,b.recipients);
    if(b.action==="schedule"){
      // Exact approved timestamp comes from the saved PAGE SSOT, never a second
      // independently editable date in the execution record.
      const policy=readNewsletterIssueSchedule(issue.content??"");
      if(!policy.valid||policy.legacy||policy.mode!=="scheduled"||policy.due===null||policy.due<=Date.now()||
        (b.dueJst!==undefined&&b.dueJst!==policy.dueJst))throw new IssueOperationError("PAGEに保存した未来の発行日時を確認してください。");
      due=new Date(policy.due).toISOString();
      await preparePublication(book,issue,due);
    }
    await mutateOperation(book,issue,b.action,recipients,due);
    return json(await authorOperation(book));
  }catch(e){return json({ok:false,message:e instanceof IssueOperationError?e.message:"発行設定を保存できませんでした。"},e instanceof IssueOperationError?409:503);}
}
