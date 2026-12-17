// 2026-12-16 JST — status projections from stored receipts and current SSOT references.
import "server-only";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {parseBookPageRefs} from "@/lib/parari/book/pageRefs";
import {isNewsletterBook,newsletterAllowsFreeSubscription,newsletterSubscriptionVisibility,readNewsletterReaderPolicy} from "./issues";
import {newsletterUuid} from "./subscribeSsot";
import {issueStatus,publicationSignal,type ReadingReceipt,type IssueReadStatus} from "./readingStatus";
import {protectedSaleWorkIds} from "@/lib/parari/sales/server";
const table="parari_newsletter_issue_receipts";
type Book={id:string;owner:string;content:string|null;visibility?:string|null;is_deleted?:boolean|null;expires_at?:string|null};
const active=(w:Book)=>!w.is_deleted&&(!w.expires_at||Date.parse(w.expires_at)>Date.now());
const eligibleBook=(w:Book)=>active(w)&&isNewsletterBook(w.content??"")&&newsletterSubscriptionVisibility(w.content??"",w.visibility)&&newsletterAllowsFreeSubscription(w.content??"");
function refsOf(book:Book){return [...new Set(parseBookPageRefs(book.content??"").map(r=>r.id).filter(id=>newsletterUuid.test(id)))];}
export async function readerReceipts(bookId:string,userId:string){
 const {data,error}=await db.from(table).select("issue_id,opened_at,confirmed_at").eq("book_id",bookId).eq("user_id",userId);
 if(error)throw error;
 return new Map(((data??[]) as ReadingReceipt[]).map(r=>[r.issue_id,r]));
}
export async function shelfReadingSignals(userId:string,bookIds:string[]):Promise<Map<string,IssueReadStatus>>{
 const result=new Map<string,IssueReadStatus>();
 for(let offset=0;offset<bookIds.length;offset+=50){
   const ids=bookIds.slice(offset,offset+50);
   const {data:books,error}=await db.from("parari_books").select("id,owner,content,visibility,is_deleted,expires_at").in("id",ids).in("visibility",["public","unlisted"]);
   if(error)throw error;
   const newsletters=(books??[]).filter(eligibleBook);
   if(!newsletters.length)continue;
   const protectedIds=await protectedSaleWorkIds(newsletters.map(b=>b.id));
   const pageIds=[...new Set(newsletters.flatMap(book=>refsOf(book)))];
   const availablePages=new Map<string,string>();
   for(let start=0;start<pageIds.length;start+=100){
     const slice=pageIds.slice(start,start+100);
     const [{data:pages,error:pageError},protectedPages]=await Promise.all([
       db.from("parari_books").select("id,owner,visibility,is_deleted,expires_at").in("id",slice),
       protectedSaleWorkIds(slice),
     ]);
     if(pageError)throw pageError;
     for(const page of pages??[])if(!page.is_deleted&&page.visibility!=="membership"&&(!page.expires_at||Date.parse(page.expires_at)>Date.now())&&!protectedPages.has(page.id))availablePages.set(page.id,page.owner);
   }
   const receipts=new Map<string,ReadingReceipt>();
   for(let start=0;;start+=500){
     const {data,error:readError}=await db.from(table).select("book_id,issue_id,opened_at,confirmed_at").eq("user_id",userId).in("book_id",newsletters.map(b=>b.id)).order("book_id").order("issue_id").range(start,start+499);
     if(readError)throw readError;
     for(const row of data??[])receipts.set(row.book_id+":"+row.issue_id,row);
     if((data??[]).length<500)break;
   }
   for(const book of newsletters){
     if(protectedIds.has(book.id))continue;
     const ids=refsOf(book).filter(id=>availablePages.get(id)===book.owner);
     const signal=publicationSignal(ids.map(id=>issueStatus(id,ids[0],receipts.get(book.id+":"+id),readNewsletterReaderPolicy(book.content??"").readConfirmation)));
     if(signal)result.set(book.id,signal);
   }
 }
 return result;
}
export async function recordNewsletterRead(userId:string,bookId:string,issueId:string,action:"open"|"confirm"){
 const {data:book,error}=await db.from("parari_books").select("id,owner,content,visibility,is_deleted,expires_at").eq("id",bookId).maybeSingle();
 if(error)throw error;
 if(!book||!eligibleBook(book)||!refsOf(book).includes(issueId))return false;
 const {data:issue,error:issueError}=await db.from("parari_books").select("id,owner,content,visibility,is_deleted,expires_at").eq("id",issueId).eq("owner",book.owner).maybeSingle();
 if(issueError)throw issueError;
 if(!issue||!active(issue)||issue.visibility==="membership")return false;
 // The RPC rechecks subscription, ownership, official reference, sale and existence.
 const {data,error:writeError}=await db.rpc("parari_record_newsletter_read",{p_book:bookId,p_issue:issueId,p_user:userId,p_action:action});
 if(writeError)throw writeError;
 return data===true;
}
