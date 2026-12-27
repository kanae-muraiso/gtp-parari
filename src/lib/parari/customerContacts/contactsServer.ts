// src/lib/parari/customerContacts/contactsServer.ts
// 2026-12-27 JST — PART: read-only owner-scoped CONTACT projection.
// The existing feature rows, consent receipts and Auth remain authoritative.
import "server-only";
import {customerMessage} from "@/lib/parari/messages/customerServer";
import {customerMessageHref,type CustomerContext} from "@/lib/parari/messages/customerTypes";
import {createHash} from "node:crypto";
import {supabaseAdmin as db} from "@/lib/billing/supabaseAdmin";
import {subscriptionActor} from "@/lib/parari/workSubscriptions/offerServer";
import {ownerWork} from "@/lib/parari/workSubscriptions/managementServer";
import {workSubscriptionEmailPermissions} from "@/lib/parari/workSubscriptions/server";
import {newsletterReaderAudience,subscriptionTable} from "@/lib/parari/newsletter/subscriptionsServer";
import {newsletterContactPermissions,newsletterReceiptFields,type NewsletterReceipt} from "./newsletterConsentServer";
import {ownedNewsletter,applicationPage,commercePage} from "./relationshipsServer";
import {safeCsvCell} from "@/lib/parari/workSubscriptions/subscriberCsv";
import {verifiedEmailFingerprint,WORK_EMAIL_SHARE_NOTICE_VERSION,NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION,type AuthorMarketingReceipt,type RelationshipShareReceipt,type VerifiedReader} from "./permissions";
import {CONTACT_KINDS,CONTACT_SCAN_LIMIT as MAX,CONTACT_SOURCE_LIMIT as SOURCES,CONTACT_PAGE_SIZE as PAGE, type ContactFact,type ContactRow,type ContactList,type ContactFilter,type ContactKind} from "./contactsTypes";
import {CONTACT_RELATION_PAGE_SIZE} from "./relationshipTypes";

export class ContactScanLimit extends Error {}
class ContactRetry extends Error {}
type WorkReceipt=RelationshipShareReceipt&{work_id:string;registered_at:string};
type NewsReceipt=NewsletterReceipt&{book_id:string;created_at:string};
type Marketing=AuthorMarketingReceipt&{changed_at:string};
type Fact={readerId:string|null;guestId?:string;purchaseId?:string;fact:ContactFact;share?:{email:string;marketingAt:string|null}};
type WorkMeta=NonNullable<Awaited<ReturnType<typeof ownerWork>>>;
type NewsMeta=NonNullable<Awaited<ReturnType<typeof ownedNewsletter>>>;
const cut=(v:unknown)=>String(v??"").slice(0,300);
const unique=(v:string[])=>[...new Set(v)];
const chunks=<T>(items:T[],n:number)=>Array.from({length:Math.ceil(items.length/n)},(_,i)=>items.slice(i*n,(i+1)*n));
async function batch<T,R>(items:T[],fn:(x:T)=>Promise<R>){const out:R[]=[];for(const group of chunks(items,5))out.push(...await Promise.all(group.map(fn)));return out;}
function bounded<T>(r:{data:unknown;error:unknown;count?:number|null},max:number):T[]{
 if(r.error)throw r.error;
 if(typeof r.count!=="number")throw new ContactRetry();
 if(r.count>max)throw new ContactScanLimit();
 if(!Array.isArray(r.data)||r.data.length!==r.count)throw new ContactRetry();
 return r.data as T[];
}
const workFields="work_id,reader_id,author_id,state,registered_at,share_notice_version,email_fingerprint";
async function shareReceipts(author:string){
 const [w,n]=await Promise.all([
  db.from("parari_work_free_subscriptions").select(workFields,{count:"exact"}).eq("author_id",author).eq("state","active").eq("share_notice_version",WORK_EMAIL_SHARE_NOTICE_VERSION).order("work_id").order("reader_id").range(0,MAX-1),
  db.from(subscriptionTable).select(newsletterReceiptFields+",book_id,created_at",{count:"exact"}).eq("share_author_id",author).eq("share_notice_version",NEWSLETTER_EMAIL_SHARE_NOTICE_VERSION).not("share_consented_at","is",null).is("share_revoked_at",null).order("book_id").order("user_id").range(0,MAX-1),
 ]);
 const works=bounded<WorkReceipt>(w,MAX),news=bounded<NewsReceipt>(n,MAX);
 if(works.length+news.length>MAX)throw new ContactScanLimit();
 return {works,news};
}
async function workSources(author:string,ids:string[]){
 const all=unique(ids);if(all.length>SOURCES)throw new ContactScanLimit();
 const pairs=await batch(all,async id=>[id,await ownerWork(id,author)] as const);
 return new Map(pairs.filter((p):p is readonly [string,WorkMeta]=>!!p[1]));
}
async function newsSources(author:string,ids:string[]){
 const all=unique(ids);if(all.length>SOURCES)throw new ContactScanLimit();
 const pairs=await batch(all,async id=>[id,await ownedNewsletter(id,author)] as const);
 return new Map(pairs.filter((p):p is readonly [string,NewsMeta]=>!!p[1]));
}
async function marketing(author:string,ids:string[]){
 const out:Marketing[]=[];
 for(const group of chunks(unique(ids),100)){
  const {data,error}=await db.from("parari_author_contact_permissions").select("author_id,reader_id,channel,purpose,state,notice_version,email_fingerprint,changed_at")
   .eq("author_id",author).eq("channel","email").eq("purpose","marketing").in("reader_id",group);
  if(error)throw error;
  out.push(...(data??[]) as Marketing[]);
 }
 return new Map(out.map(r=>[r.reader_id,r]));
}
async function identity(id:string):Promise<VerifiedReader|null>{
 const {data,error}=await db.auth.admin.getUserById(id);
 if(error){if(error.status===404||error.code==="user_not_found")return null;throw error;}
 return data.user?.id===id&&verifiedEmailFingerprint(data.user)?data.user:null;
}
const rk=(id:string,reader:string)=>id+":"+reader;
async function sharingFacts(author:string,forExport:boolean):Promise<Fact[]>{
 const initial=await shareReceipts(author);
 // No Auth lookups for legacy/no-consent rows, transferred/deleted works, or
 // transaction-only customers. A receipt is not itself authority.
 const [w0,n0]=await Promise.all([workSources(author,initial.works.map(r=>r.work_id)),newsSources(author,initial.news.map(r=>r.book_id))]);
 let works=initial.works.filter(r=>w0.has(r.work_id));
 let news=initial.news.filter(r=>n0.has(r.book_id));
 if(forExport){
  const grants=await marketing(author,[...works.map(r=>r.reader_id),...news.map(r=>r.user_id)]);
  works=works.filter(r=>grants.get(r.reader_id)?.state==="granted");
  news=news.filter(r=>grants.get(r.user_id)?.state==="granted");
 }
 const ids=unique([...works.map(r=>r.reader_id),...news.map(r=>r.user_id)]).filter(id=>id!==author);
 const users=new Map((await batch(ids,async id=>[id,await identity(id)] as const)).filter((p):p is readonly [string,VerifiedReader]=>!!p[1]));
 const audiences=new Map(await batch(news.filter(r=>users.has(r.user_id)),async r=>[rk(r.book_id,r.user_id),await newsletterReaderAudience(n0.get(r.book_id)!,r.user_id)] as const));
 // Ownership and current consent are checked again after potentially slow
 // Auth/entitlement calls. New grants during a request may appear next refresh.
 const [w1,n1]=await Promise.all([workSources(author,[...w0.keys()]),newsSources(author,[...n0.keys()])]);
 const current=await shareReceipts(author);
 const workCurrent=new Map(current.works.map(r=>[rk(r.work_id,r.reader_id),r]));
 const newsCurrent=new Map(current.news.map(r=>[rk(r.book_id,r.user_id),r]));
 const grants=await marketing(author,[...users.keys()]);
 const facts:Fact[]=[];
 for(const old of works){
  const row=workCurrent.get(rk(old.work_id,old.reader_id)),user=users.get(old.reader_id),source=w1.get(old.work_id),grant=grants.get(old.reader_id);
  if(!row||!user?.email||!source)continue;
  const permit=workSubscriptionEmailPermissions(author,user,row,grant??null);
  if(!permit.share||forExport&&!permit.promote)continue;
  facts.push({readerId:user.id,fact:{kind:"work",sourceId:source.id,title:source.title,registeredAt:row.registered_at,status:"subscribed"},share:{email:user.email,marketingAt:permit.promote?grant?.changed_at??null:null}});
 }
 for(const old of news){
  const key=rk(old.book_id,old.user_id),row=newsCurrent.get(key),user=users.get(old.user_id),source=n1.get(old.book_id),tier=audiences.get(key),grant=grants.get(old.user_id);
  if(!row||!source||source.content!==n0.get(old.book_id)?.content||!user?.email||!tier||tier==="public")continue;
  const permit=newsletterContactPermissions(author,user,true,row,grant??null);
  if(!permit.share||forExport&&!permit.promote)continue;
  facts.push({readerId:user.id,fact:{kind:"newsletter",sourceId:source.id,title:cut(source.title),registeredAt:row.created_at,status:tier==="paid"?"paid":"free"},share:{email:user.email,marketingAt:permit.promote?grant?.changed_at??null:null}});
 }
 return stillOwnedShares(author,facts);
}

// Final inexpensive owner fence, without exposing source SSOT to the client.
async function stillOwnedShares(author:string,facts:Fact[]){
 const ids=unique(facts.map(f=>f.fact.sourceId)),valid=new Set<string>();
 for(const group of chunks(ids,100)){
  const {data,error}=await db.from("parari_books").select("id,owner,is_deleted").eq("owner",author).in("id",group);
  if(error)throw error;
  for(const row of data??[])if(row.owner===author&&!row.is_deleted)valid.add(row.id);
 }
 return facts.filter(f=>valid.has(f.fact.sourceId));
}

async function transactionSources(author:string){
 const [a,p]=await Promise.all([
  db.from("applications").select("id",{count:"exact"}).eq("owner_user_id",author).is("class_event_school_id",null).order("id").range(0,SOURCES-1),
  db.from("commerce_products").select("id,billing_interval",{count:"exact"}).eq("owner_user_id",author).in("billing_interval",["one_time","monthly"]).order("id").range(0,SOURCES-1),
 ]);
 const apps=bounded<{id:string}>(a,SOURCES),products=bounded<{id:string;billing_interval:string}>(p,SOURCES);
 if(apps.length+products.length>SOURCES)throw new ContactScanLimit();
 return [...apps.map(x=>({id:x.id,kind:"application" as const})),...products.map(x=>({id:x.id,kind:(x.billing_interval==="one_time"?"purchase":"contract") as "purchase"|"contract"}))];
}
async function transactionFacts(author:string):Promise<Fact[]>{
 const facts:Fact[]=[];
 for(const src of await transactionSources(author)){
  let total:number|null=null;
  for(let offset=0;;offset+=CONTACT_RELATION_PAGE_SIZE){
   const page=src.kind==="application"?await applicationPage(src.id,author,offset):await commercePage(src.id,author,src.kind,offset);
   if(!page){if(total!==null)throw new ContactRetry();break;}
   if(total!==null&&page.candidateTotal!==total)throw new ContactRetry();
   if(total===null)total=page.candidateTotal;
   if(total>MAX||facts.length+page.rows.length>MAX)throw new ContactScanLimit();
   if(page.rows.length!==Math.min(CONTACT_RELATION_PAGE_SIZE,Math.max(0,total-offset)))throw new ContactRetry();
   for(const row of page.rows){
    if(row.kind==="newsletter")throw new ContactRetry();
    const fact:ContactFact={kind:row.kind,sourceId:src.id,title:page.source.title,registeredAt:row.registeredAt,status:row.status,recordRef:row.recordId.slice(-8)};
    if(row.kind==="application")fact.paymentStatus=row.paymentStatus;
    else{fact.entitlementActive=row.entitlementActive;fact.confirmedAt=row.confirmedAt;}
    if(row.readerId===author)continue;
    // Guest entries stay independent, and none of these records grant marketing.
    facts.push({readerId:row.readerId,guestId:row.readerId?undefined:row.recordId,purchaseId:row.kind==="purchase"?row.recordId:undefined,fact});
   }
   if(offset+CONTACT_RELATION_PAGE_SIZE>=total)break;
  }
 }
 return facts;
}
function factKey(author:string,f:Fact){return createHash("sha256").update(JSON.stringify([author,f.readerId?"reader":"guest",f.readerId??f.guestId])).digest("hex");}
const byDate=(a:string,b:string)=>b.localeCompare(a);
function groupFacts(author:string,facts:Fact[]):ContactRow[]{
 const rows=new Map<string,ContactRow>();
 for(const item of facts){
  if(!item.readerId&&!item.guestId)continue;
  const key=factKey(author,item),date=item.fact.registeredAt;
  let row=rows.get(key);
  if(!row){row={key,guest:!item.readerId,email:null,marketing:false,firstAt:date,latestAt:date,relations:[]};rows.set(key,row);}
  if(item.share){row.email=item.share.email;if(item.share.marketingAt)row.marketing=true;}
  row.relations.push(item.fact);if(date<row.firstAt)row.firstAt=date;if(date>row.latestAt)row.latestAt=date;
 }
 for(const row of rows.values())row.relations.sort((a,b)=>byDate(a.registeredAt,b.registeredAt)||a.sourceId.localeCompare(b.sourceId));
 return [...rows.values()].sort((a,b)=>byDate(a.latestAt,b.latestAt)||a.key.localeCompare(b.key));
}
function summarize(rows:ContactRow[]){
 const registered=rows.filter(r=>!r.guest);
 const byKind=Object.fromEntries(CONTACT_KINDS.map(k=>[k,registered.filter(r=>r.relations.some(f=>f.kind===k)).length])) as Record<ContactKind,number>;
 return {registeredCustomers:registered.length,guestRecords:rows.length-registered.length,marketingCustomers:registered.filter(r=>r.marketing).length,byKind};
}
function matches(row:ContactRow,filter:ContactFilter,query:string){
 if(filter==="guest"&&!row.guest||filter==="marketing"&&!row.marketing||filter!=="all"&&filter!=="guest"&&filter!=="marketing"&&!row.relations.some(r=>r.kind===filter))return false;
 const q=query.trim().toLowerCase();return !q||[row.email,...row.relations.flatMap(r=>[r.title,r.recordRef])].some(v=>v?.toLowerCase().includes(q));
}
export type ContactResult={status:"ok";list:ContactList}|{status:"ok";csv:string}|{status:"unauthenticated"|"unverified"|"too_many"|"retry"};
export async function authorContacts(token:string|null,options:{format:"list"|"csv";offset:number;filter:ContactFilter;query:string}):Promise<ContactResult>{
 const actor=await subscriptionActor(token);
 if(!actor)return {status:"unauthenticated"};
 if(!verifiedEmailFingerprint(actor))return {status:"unverified"};
 try{
  if(options.format==="csv"){
   // Never reuse a client-side list; export is freshly evaluated and does not
   // even read APPLICATION or purchase records.
   const facts=await sharingFacts(actor.id,true);
   const seen=new Map<string,{email:string;date:string}>();
   for(const f of facts)if(f.readerId&&f.share?.marketingAt)seen.set(f.readerId,{email:f.share.email,date:f.share.marketingAt});
   return {status:"ok",csv:"\uFEFF"+[["email","marketing_consented_at"],...[...seen.values()].sort((a,b)=>a.email.localeCompare(b.email)).map(x=>[x.email,x.date])].map(r=>r.map(safeCsvCell).join(",")).join("\r\n")+"\r\n"};
  }
  const tx=await transactionFacts(actor.id);
  const initialShared=await sharingFacts(actor.id,false);
  // Once all slower calls finish, fence BOTH kinds of source again. In
  // particular a transaction source may be transferred during Auth lookups.
  const [currentSources,shared]=await Promise.all([transactionSources(actor.id),stillOwnedShares(actor.id,initialShared)]);
  const sources=new Set(currentSources.map(s=>s.kind+":"+s.id));
  const eligible=tx.filter(f=>sources.has(f.fact.kind+":"+f.fact.sourceId));
  if(eligible.length+shared.length>MAX)throw new ContactScanLimit();
  const allFacts=[...eligible,...shared];
  const rows=groupFacts(actor.id,allFacts);
  const filtered=rows.filter(r=>matches(r,options.filter,options.query));
  const visible=filtered.slice(options.offset,options.offset+PAGE);
  // Only add a derived link for already authorized contacts with a current
  // relation and explicit MESSAGE acceptance. Never widen the CONTACT/CSV set.
  const visibleKeys=new Set(visible.map(r=>r.key));
  const candidates=allFacts.filter(f=>f.readerId&&visibleKeys.has(factKey(actor.id,f))&&["work","newsletter","purchase"].includes(f.fact.kind));
  // Bound per page: one successful link per contact; a failure hides the link,
  // never changes the existing contact projection.
  await batch(visible,async row=>{
    for(const f of candidates.filter(x=>factKey(actor.id,x)===row.key).slice(0,5)){
      const kind:CustomerContext=f.fact.kind==="work"?"work_subscription":f.fact.kind==="newsletter"?"newsletter_subscription":"work_purchase";
      const id=kind==="work_purchase"?f.purchaseId:f.fact.sourceId;if(!id)continue;
      try{const result=await customerMessage(actor.id,{kind,id,readerId:f.readerId},null);
       if(result&&"canSend" in result&&result.canSend){f.fact.messageHref=customerMessageHref(kind,id,kind==="work_purchase"?null:f.readerId);break;}
      }catch{/* MESSAGE availability is independent of CONTACT. */}
    }
  });
  return {status:"ok",list:{summary:summarize(rows),rows:visible,total:filtered.length,offset:options.offset,pageSize:PAGE}};
 }catch(e){if(e instanceof ContactScanLimit)return {status:"too_many"};if(e instanceof ContactRetry)return {status:"retry"};throw e;}
}

