// 2026-12-16 JST — PART: NEWSLETTER test/dated publication operations.
// SSOT stays in parari_books. Operations hold only revision-bound grants/IDs.
import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {getEffectivePlan,getPlanLimits} from "@/lib/billing/plan";
import {getUserBillingByUserId} from "@/lib/billing/supabaseBilling";
import {parseBookPageRefs} from "@/lib/parari/book/pageRefs";
import {isNewsletterBook,isNewsletterDraft,nextNewsletterIssueNumber,publishedNewsletterBook,readNewsletterIssueSchedule,stampNewsletterIssue} from "./issues";
import {newsletterUuid} from "./subscribeSsot";
import {protectedSaleWorkIds} from "@/lib/parari/sales/server";
import {characterGrowthIssue,pageCount} from "@/lib/parari/limits/workLimits";
import {reconcilePageTranslationSource} from "@/lib/parari/i18n/pageTranslationSource";
import {pageTranslationSourceOnly} from "@/lib/parari/i18n/pageTranslationSsot";
import {parseBlocks} from "@/lib/parari/ssot-v2/parseBlocks";

export const opsTable="parari_newsletter_issue_operations";
const workFields="id,owner,title,content,revision,visibility,is_deleted,expires_at,created_at";
const opsFields="book_id,issue_id,owner_id,test_recipients,test_revision,test_sent_at,scheduled_at,scheduled_book_revision,scheduled_issue_revision,schedule_error";
export type Operation={book_id:string;issue_id:string;owner_id:string;test_recipients:string[];test_revision:number|null;test_sent_at:string|null;scheduled_at:string|null;scheduled_book_revision:number|null;scheduled_issue_revision:number|null;schedule_error:string|null;schedule_token?:string|null};
export type Work={id:string;owner:string;title:string|null;content:string|null;revision:number;visibility:string|null;is_deleted:boolean|null;expires_at:string|null;created_at:string|null};
export class IssueOperationError extends Error {}
export const validId=(id:unknown):id is string=>typeof id==="string"&&newsletterUuid.test(id);
export const validRevision=(n:unknown):n is number=>typeof n==="number"&&Number.isSafeInteger(n)&&n>0;
const available=(w:Work|null):w is Work=>!!w&&!w.is_deleted&&(!w.expires_at||Date.parse(w.expires_at)>Date.now());
const titleOf=(source:string,fallback:string|null)=>source.match(/^title:[ \t]*(.*)$/im)?.[1]?.trim()||fallback||"NEWSLETTER";
export function jstDate(value:string):string {
  return new Date(Date.parse(value)+9*3600_000).toISOString().slice(0,10);
}
export async function loadWork(id:string):Promise<Work|null>{
  const {data,error}=await db.from("parari_books").select(workFields).eq("id",id).maybeSingle();
  if(error)throw error;
  return data;
}
export async function loadOperation(bookId:string):Promise<Operation|null>{
  const {data,error}=await db.from(opsTable).select(opsFields).eq("book_id",bookId).maybeSingle();
  if(error)throw error;
  return data;
}
export async function requireOwnedBook(bookId:string,actor:string):Promise<Work>{
  const book=await loadWork(bookId);
  if(!available(book)||book.owner!==actor||!isNewsletterBook(book.content??""))throw new IssueOperationError("NEWSLETTERが見つかりません。");
  return book;
}
export async function requireDraft(book:Work,id:string,revision?:number):Promise<Work>{
  const issue=await loadWork(id);
  if(!available(issue)||issue.owner!==book.owner||(revision!==undefined&&issue.revision!==revision)||
      !isNewsletterDraft(issue,book.id,new Set(parseBookPageRefs(book.content??"").map(r=>r.id))))
    throw new IssueOperationError("下書きが変更されたか、発行済みです。再読み込みしてください。");
  if((await protectedSaleWorkIds([book.id,id])).size)throw new IssueOperationError("販売対象の作品には利用できません。");
  return issue;
}
export async function preparePublication(book:Work,issue:Work,due:string){
  // Same COVER and outline helper as immediate publication.
  const ids=parseBookPageRefs(book.content??"").map(r=>r.id);
  if(ids.length>=300)throw new IssueOperationError("BOOKの参照上限に達しました。");
  const {data:prior,error}=ids.length?await db.from("parari_books").select("id,content,visibility,owner").eq("owner",book.owner).in("id",ids):{data:[],error:null};
  if(error)throw error;
  if((prior??[]).length!==ids.length)throw new IssueOperationError("発行済みの参照PAGEを確認できません。");
  let next:string,nextBook:string;
  try{
    next=stampNewsletterIssue(issue.content??"",nextNewsletterIssueNumber(prior??[]),jstDate(due));
    nextBook=publishedNewsletterBook(book.content??"",{...issue,content:next});
  }catch(e){throw new IssueOperationError(e instanceof Error?e.message:"原稿を確認してください。");}
  if(parseBlocks(next).some(b=>b.kind==="panel"&&b.tag==="VIDEO_MIXER"))throw new IssueOperationError("VIDEO MIXERの非公開作品は発行できません。");
  const {data:profile,error:profileError}=await db.from("profiles").select("is_monitor").eq("user_id",book.owner).maybeSingle();
  if(profileError)throw profileError;
  if(!profile?.is_monitor){
    const limits=getPlanLimits(getEffectivePlan(await getUserBillingByUserId(book.owner)));
    const issueLimit=characterGrowthIssue(pageTranslationSourceOnly(issue.content??""),next,limits);
    const bookLimit=characterGrowthIssue(pageTranslationSourceOnly(book.content??""),nextBook,limits);
    if(issueLimit||bookLimit)throw new IssueOperationError(issueLimit||bookLimit||"文字数制限");
    if(limits.pageLimitPerWork!==null&&pageCount(nextBook)>limits.pageLimitPerWork&&pageCount(nextBook)>pageCount(book.content??""))throw new IssueOperationError("BOOKのPAGE数上限に達しました。");
  }
  // Use the normal save's translation reconciliation (preserves edition history).
  return {issueSsot:reconcilePageTranslationSource(issue.content??"",next,issue.created_at),
    bookSsot:reconcilePageTranslationSource(book.content??"",nextBook,book.created_at),
    issueTitle:titleOf(next,issue.title)};
}
export async function authorOperation(book:Work){
  const row=await loadOperation(book.id);
  if(!row||row.owner_id!==book.owner)return {recipients:[],issueId:null,testSentAt:null,scheduledAt:null,scheduledIssueRevision:null,testRevision:null,scheduleError:null,bookRevision:book.revision};
  const ids=row.test_recipients.filter(id=>id!==book.owner);
  const {data,error}=ids.length?await db.from("profiles").select("user_id,username").in("user_id",ids):{data:[],error:null};
  if(error)throw error;
  // No token returned. Recipients are exact existing usernames (not emails).
  return {recipients:(data??[]).map(p=>p.username).filter(Boolean),issueId:row.issue_id,
    testSentAt:row.test_revision?row.test_sent_at:null,testRevision:row.test_revision,scheduledAt:row.scheduled_at,scheduledIssueRevision:row.scheduled_issue_revision,scheduleError:row.schedule_error,bookRevision:book.revision};
}
export async function resolveTestRecipients(owner:string,values:unknown):Promise<string[]> {
  if(!Array.isArray(values)||values.length>10||values.some(v=>typeof v!=="string"||!v.trim()||v.length>100))throw new IssueOperationError("宛先はPARARIユーザー名で最大10人です。");
  const names=[...new Set(values.map(v=>v.trim().replace(/^@/,"")))].filter(Boolean);
  if(!names.length)return [owner];
  const {data,error}=await db.from("profiles").select("user_id,username").in("username",names);
  if(error)throw error;
  if(names.some(name=>!data?.some(p=>p.username===name)))throw new IssueOperationError("指定されたユーザー名を確認できません。");
  return [...new Set([owner,...(data??[]).map(p=>p.user_id)])];
}
export async function mutateOperation(book:Work,issue:Work,action:string,recipients:string[]=[],due:string|null=null) {
  const {data,error}=await db.rpc("parari_set_newsletter_operation",{p_book:book.id,p_issue:issue.id,p_owner:book.owner,p_book_revision:book.revision,p_issue_revision:issue.revision,p_action:action,p_recipients:recipients,p_due:due});
  if(error)throw error;
  if(data!==true)throw new IssueOperationError("作品が変更されました。再読み込みしてください。");
}
async function validTest(row:Operation,actor:string,issue?:Work|null){
  if(!row.test_revision||!row.test_sent_at||!row.test_recipients.includes(actor))return null;
  const book=await loadWork(row.book_id);
  if(!available(book)||book.owner!==row.owner_id||!isNewsletterBook(book.content??""))return null;
  try {
    const page=issue??await requireDraft(book,row.issue_id,row.test_revision);
    if(!available(page)||page.id!==row.issue_id||page.owner!==book.owner||page.revision!==row.test_revision||
      !isNewsletterDraft(page,book.id,new Set(parseBookPageRefs(book.content??"").map(r=>r.id)))||
      (await protectedSaleWorkIds([book.id,page.id])).size)return null;
    return {book,page};
  } catch {return null;}
}
export async function hasNewsletterTestGrant(issue:Work,actor:string|null):Promise<boolean>{
  if(!actor||issue.visibility!=="private")return false;
  try{
    const {data,error}=await db.from(opsTable).select(opsFields).eq("issue_id",issue.id).contains("test_recipients",[actor]).not("test_revision","is",null);
    if(error)return false;
    for(const row of (data??[]) as Operation[])if(await validTest(row,actor,issue))return true;
  }catch{/* fail closed */}
  return false;
}
export async function listTestIssues(actor:string){
  const {data,error}=await db.from(opsTable).select(opsFields).contains("test_recipients",[actor]).not("test_revision","is",null).order("test_sent_at",{ascending:false}).limit(100);
  if(error)throw error;
  const result=[];
  for(const row of (data??[]) as Operation[]){
    const valid=await validTest(row,actor);
    if(valid)result.push({id:valid.page.id,title:valid.book.title||"NEWSLETTER",issueTitle:valid.page.title||"",sentAt:row.test_sent_at});
  }
  return result;
}
export async function runScheduled(row:Operation){
  if(!row.schedule_token||!row.scheduled_at||Date.parse(row.scheduled_at)>Date.now())return false;
  const token=row.schedule_token;
  try {
    const book=await requireOwnedBook(row.book_id,row.owner_id);
    if(book.revision!==row.scheduled_book_revision)throw new IssueOperationError("BOOKが変更されたため予約を解除しました。");
    const issue=await requireDraft(book,row.issue_id,row.scheduled_issue_revision??undefined);
    const policy=readNewsletterIssueSchedule(issue.content??"");
    // Previously confirmed legacy rows had no policy keys. Keep their revision-
    // bound execution; all new reservations must match the saved SSOT exactly.
    if(!policy.legacy&&(!policy.valid||policy.mode!=="scheduled"||policy.due!==Date.parse(row.scheduled_at)))
      throw new IssueOperationError("SSOTの発行日時が予約と一致しないため発行しませんでした。");
    const prepared=await preparePublication(book,issue,row.scheduled_at);
    const {data,error}=await db.rpc("parari_publish_scheduled_newsletter",{p_book:book.id,p_token:token,p_owner:book.owner,p_issue:issue.id,p_book_revision:book.revision,p_issue_revision:issue.revision,p_book_ssot:prepared.bookSsot,p_issue_ssot:prepared.issueSsot,p_issue_title:prepared.issueTitle});
    if(error)throw error;
    if(data!==true)throw new IssueOperationError("予約または原稿が変更されたため発行しませんでした。");
    return true;
  } catch(error) {
    if(!(error instanceof IssueOperationError))throw error; // transient database failure: retry next minute
    const {error:clearError}=await db.from(opsTable).update({scheduled_at:null,scheduled_book_revision:null,scheduled_issue_revision:null,schedule_token:null,schedule_error:error.message,updated_at:new Date().toISOString()}).eq("book_id",row.book_id).eq("schedule_token",token);
    if(clearError)throw clearError;
    return false;
  }
}
export async function dueOperations(bookId?:string,token?:string):Promise<Operation[]>{
  let query=db.from(opsTable).select(opsFields+",schedule_token").not("scheduled_at","is",null).lte("scheduled_at",new Date().toISOString()).order("scheduled_at").limit(20);
  if(bookId&&token)query=query.eq("book_id",bookId).eq("schedule_token",token);
  const {data,error}=await query;
  if(error)throw error;
  return (data??[]) as unknown as Operation[];
}
