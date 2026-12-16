// 2026-12-16 JST — PART: read-only author statistics from the STEP 3 cohort.
import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {parseBookPageRefs} from "@/lib/parari/book/pageRefs";
import {requireOwnedBook,validId,IssueOperationError} from "./issueOperationsServer";
import {analyticsPageSize,type NewsletterAnalytics,type IssueMetrics} from "./analytics";

export async function loadNewsletterAnalytics(bookId:string,actor:string,requestedPage:number):Promise<NewsletterAnalytics>{
  // Authorization precedes every privileged aggregate query. No reader identifiers leave this function.
  const book=await requireOwnedBook(bookId,actor);
  const ids=[...new Set(parseBookPageRefs(book.content??"").map(ref=>ref.id).filter(validId))];
  const page=Math.min(requestedPage,Math.max(0,Math.ceil(ids.length/analyticsPageSize)-1));
  const selected=ids.slice(page*analyticsPageSize,(page+1)*analyticsPageSize);
  const {count,error}=await db.from("parari_newsletter_subscriptions").select("book_id",{count:"exact",head:true}).eq("book_id",book.id);
  if(error||count===null)throw error??new Error("Subscriber count unavailable");
  const result:NewsletterAnalytics={subscribers:count,totalIssues:ids.length,page,pageSize:analyticsPageSize,rows:[],asOf:new Date().toISOString()};
  if(!selected.length)return result;
  const [pages,pubs]=await Promise.all([
    db.from("parari_books").select("id,title,is_deleted,expires_at").eq("owner",actor).in("id",selected),
    db.from("parari_newsletter_issue_publications").select("issue_id,published_at,recipient_count").eq("book_id",book.id).in("issue_id",selected),
  ]);
  if(pages.error||pubs.error)throw pages.error??pubs.error;
  const titles=new Map((pages.data??[]).filter(p=>!p.is_deleted&&(!p.expires_at||Date.parse(p.expires_at)>Date.now())).map(p=>[p.id,p.title||""]));
  const metrics=new Map<string,IssueMetrics>((pubs.data??[]).filter(p=>titles.has(p.issue_id)).map(p=>[p.issue_id,{publishedAt:p.published_at,recipients:p.recipient_count,opened:0,confirmed:0}]));
  // Read only the immutable publication cohort. Late subscriptions and test viewers are excluded.
  // Pagination is stable by the receipt primary key; timestamps on a row are read together.
  const tracked=[...metrics.keys()];
  if(tracked.length)for(let offset=0;;offset+=500){
    const {data,error}=await db.from("parari_newsletter_issue_receipts").select("issue_id,opened_at,confirmed_at")
      .eq("book_id",book.id).eq("counted_at_publication",true).in("issue_id",tracked)
      .order("issue_id").order("user_id").range(offset,offset+499);
    if(error)throw error;
    for(const row of data??[]){
      const m=metrics.get(row.issue_id);
      if(m){if(row.opened_at)m.opened++;if(row.confirmed_at)m.confirmed++;}
    }
    if((data??[]).length<500)break;
  }
  // Do not invent percentages for issues published before receipt tracking began.
  result.rows=selected.map(issueId=>({issueId,title:titles.get(issueId)??"",metrics:metrics.get(issueId)??null}));
  for(const {metrics:m} of result.rows)if(m&&(m.opened>m.recipients||m.confirmed>m.opened))throw new Error("Inconsistent publication cohort");
  result.asOf=new Date().toISOString();
  // Recheck ownership and NEWSLETTER status just before returning.
  const current=await requireOwnedBook(bookId,actor);
  if(current.revision!==book.revision)throw new IssueOperationError("NEWSLETTERが更新されました。再取得してください。");
  return result;
}
