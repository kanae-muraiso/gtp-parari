// 2026-12-21 JST — only owner-visible published/unlisted work choices, loaded on request.
import type { SupabaseClient } from "@supabase/supabase-js";
import { isWritingPageWithBookInfo } from "@/lib/parari/book/pageRefs";
import { isLocalToolPage } from "@/lib/parari/video/videoPage";

export type ButtonWorkChoice = { id:string; title:string; kind:"PAGE"|"BOOK"; visibility:"public"|"unlisted" };
type RawWork = { id:unknown; owner:unknown; title:unknown; content:unknown; visibility:unknown; is_deleted?:unknown; expires_at?:unknown };
const ID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const BUTTON_WORK_PAGE_SIZE=25;
export function buttonWorkChoice(row:RawWork,owner:string,now=Date.now()):ButtonWorkChoice|null {
  if(row.owner!==owner||typeof row.id!=="string"||!ID.test(row.id)||row.is_deleted===true||
    (row.visibility!=="public"&&row.visibility!=="unlisted")||
    (row.expires_at!=null&&(typeof row.expires_at!=="string"||!Number.isFinite(Date.parse(row.expires_at))||Date.parse(row.expires_at)<=now)))return null;
  const content=typeof row.content==="string"?row.content.trimStart():"";
  if(/^\[WEB(?:INFO)?\b/i.test(content)||isLocalToolPage(content))return null;
  const kind=/^\[BOOK(?:INFO)?\b/i.test(content)&&!isWritingPageWithBookInfo(content)?"BOOK":"PAGE";
  return {id:row.id,title:typeof row.title==="string"?row.title.trim():"",kind,visibility:row.visibility};
}
export function buttonWorkHref(id:string):string|null {
  return ID.test(id)?"/p/"+id:null;
}
export type ButtonWorkResult =
  | {status:"ready";choices:ButtonWorkChoice[];hasMore:boolean}
  | {status:"login"|"error"};
// Same owner-scoped authenticated read as MyWorksList. Never fetch on mount or via service role.
// Read bounded chunks because work kind lives in SSOT, not in a separate database column.
export async function loadButtonWorkChoices(client:SupabaseClient|null,search:string,offset:number):Promise<ButtonWorkResult>{
  if(!client)return {status:"error"};
  try{
    const {data:{session},error:authError}=await client.auth.getSession();
    if(authError||!session?.user?.id)return {status:"login"};
    const owner=session.user.id;
    let query=client.from("parari_books").select("id,owner,title,content,visibility,is_deleted,expires_at")
      .eq("owner",owner).in("visibility",["public","unlisted"]).or("is_deleted.is.null,is_deleted.eq.false");
    const term=search.trim().slice(0,100);
    if(term)query=query.ilike("title","%"+term.replace(/[\\%_]/g,"\\$&")+"%");
    const {data,error}=await query.order("updated_at",{ascending:false}).order("id",{ascending:true}).range(offset,offset+BUTTON_WORK_PAGE_SIZE-1);
    if(error||!data)return {status:"error"};
    return {status:"ready",choices:data.map(row=>buttonWorkChoice(row as RawWork,owner)).filter((row):row is ButtonWorkChoice=>row!==null),hasMore:data.length===BUTTON_WORK_PAGE_SIZE};
  }catch{return {status:"error"};}
}
