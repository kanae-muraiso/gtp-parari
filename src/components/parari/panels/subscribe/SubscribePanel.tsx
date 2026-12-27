"use client";
// 2026-12-16 JST — Use the existing ARTICLE nested editor; the shared frame
// belongs to the normal writer/reader. The entire reader frame is conditional.
import {useEffect,useState,type ReactNode} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import {isSupportedSubscribeBody,serializeSubscribePanel,type SubscribePanelData} from "@/lib/parari/newsletter/subscribeSsot";
import type {PanelEditorProps,PanelRendererProps} from "../panelDefinitionTypes";
import {stepbookRequest} from "@/lib/parari/stepbook/client";
import {newsletterContactHref} from "@/lib/parari/customerContacts/newsletterContactLinks";
import {newsletterRequest,type NewsletterCard} from "@/lib/parari/newsletter/subscriptionsClient";

const btn="rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50";
export function SubscribeDisplay({description,body,children}:{description?:string;body?:ReactNode;children:ReactNode}){
  return <section className="min-w-0 space-y-3" data-subscribe-panel>
    {description&&<p className="whitespace-pre-wrap text-sm">{description}</p>}
    {body}
    <div className="text-center">{children}</div>
  </section>;
}
export function SubscribePanelEditor({data,block,onChangeRaw,renderNestedPanelEditor,focusDesign}:PanelEditorProps<SubscribePanelData>){
  const {locale}=usePreferredUiLocale("ja"),c=subscribeCopy(locale);
  const [draft,setDraft]=useState(data),[books,setBooks]=useState<NewsletterCard[]>([]),[failed,setFailed]=useState(false);
  useEffect(()=>setDraft(data),[block.raw]);
  useEffect(()=>{if(!focusDesign)return;let live=true;void newsletterRequest("?author=1").then(({response,data})=>{if(!live)return;if(response.ok)setBooks(data.books);else setFailed(true);}).catch(()=>{if(live)setFailed(true);});return()=>{live=false;};},[focusDesign]);
  const update=(next:SubscribePanelData)=>{if(!isSupportedSubscribeBody(next.bodySsot))return;setDraft(next);onChangeRaw?.(serializeSubscribePanel({...next,buttonLabel:next.buttonLabel||c.subscribe}));};
  if(!data.valid)return <p role="alert" className="text-sm text-neutral-600">{c.failure}</p>;
  const nested=renderNestedPanelEditor?.({value:data.bodySsot||"[T]\n\u200B",onChange:bodySsot=>update({...draft,bodySsot}),inheritFocus:true});
  if(!focusDesign)return <SubscribeDisplay description={data.description} body={nested}><span className={btn+" inline-block"}>{data.buttonLabel||c.subscribe}</span></SubscribeDisplay>;
  return <div className="space-y-3" data-subscribe-editor>
    <label className="block text-sm text-neutral-600">{c.choose}
      <select aria-label={c.choose} className="mt-1 block w-full rounded-lg border px-2 py-2" value={draft.bookId??""} onChange={e=>update({...draft,bookId:e.target.value||null})}>
        <option value="">{c.thisBook}</option>
        {draft.bookId&&!books.some(b=>b.id===draft.bookId)&&<option value={draft.bookId}>{c.unavailable}</option>}
        {books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
      </select>
    </label>
    {failed&&<p role="status" className="text-xs text-red-700">{c.failure}</p>}
    {data.description&&<label className="block text-sm text-neutral-600">{c.descriptionLabel}
      <input aria-label={c.descriptionLabel} maxLength={400} className="mt-1 block w-full rounded-lg border px-2 py-2" value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} onBlur={()=>{if(draft.description!==data.description)update(draft);}}/>
    </label>}
    {nested}
    <label className="block text-sm text-neutral-600">{c.buttonLabel}
      <input aria-label={c.buttonLabel} maxLength={400} className="mt-1 block w-full rounded-lg border px-2 py-2" placeholder={c.subscribe} value={draft.buttonLabel} onChange={e=>setDraft({...draft,buttonLabel:e.target.value})} onBlur={()=>{if(draft.buttonLabel!==data.buttonLabel)update(draft);}}/>
    </label>
    <div className="text-center"><span className={btn+" inline-block"}>{draft.buttonLabel||c.subscribe}</span></div>
  </div>;
}
// A live reader renders neither the CTA nor its outer spacing while checking,
// unavailable, or already subscribed. The authoring preview never performs enrollment.
export function SubscribeReaderGate({bookId,buttonLabel,children}:{bookId:string;buttonLabel:string;children:(button:ReactNode)=>ReactNode}){
  const {locale}=usePreferredUiLocale("ja"),c=subscribeCopy(locale);
  const [state,setState]=useState<{bookId:string;available:boolean;subscribed:boolean;loggedIn:boolean;free:boolean;paid:boolean;stepbook?:boolean;consentRequired?:boolean;paidProduct:{id:string;amount:number|string;currency:string}|null}|null>(null);
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{let live=true;setState(null);setMessage("");
    if(bookId)void newsletterRequest("?bookId="+encodeURIComponent(bookId)).then(({response,data:result,session})=>{if(live)setState({bookId,available:response.ok&&result.available===true,subscribed:response.ok&&result.subscribed===true,loggedIn:!!session,free:result.free!==false,paid:result.paid===true,stepbook:result.stepbook===true,consentRequired:result.consentRequired===true,paidProduct:result.paidProduct??null});}).catch(()=>{if(live)setState(null);});
    return()=>{live=false;};
  },[bookId]);
  async function join(){
    if(!bookId||busy||!state?.available||!state.free||state.subscribed)return;
    if(state.consentRequired&&!state.stepbook){
      const href=newsletterContactHref(bookId,"join",window.location.pathname+window.location.search+window.location.hash,locale);
      if(href)window.location.assign(href);
      return;
    }
    if(!state.loggedIn){window.location.href="/login?returnTo="+encodeURIComponent(window.location.pathname+window.location.search);return;}
    setBusy(true);setMessage("");
    try{
      const {response,data:result}=state.stepbook?await stepbookRequest("","POST",{bookId,action:"join"}):await newsletterRequest("","POST",{bookId});
      if(!response.ok){setMessage(result.code==="limit"?c.limit:c.failure);return;}
      setState({...state,subscribed:true});
      if(state.stepbook||!window.location.pathname.startsWith("/p/"))window.location.href="/p/"+bookId;
      else window.location.reload();
    }catch{setMessage(c.failure);}finally{setBusy(false);}
  }
  if(!state||state.bookId!==bookId||!state.available||state.paid||state.subscribed&&!state.paidProduct)return null;
  return <>{children(<>{state.free&&!state.subscribed&&<button type="button" className={btn} onClick={()=>void join()} disabled={busy}>{state.loggedIn?(state.stepbook?(locale==="ja"?"受講を開始する":"Start learning"):(buttonLabel||c.subscribe)):c.login}</button>}
    {state.paidProduct&&<a className={btn+" inline-block mx-1"} href={"/buy/"+encodeURIComponent(state.paidProduct.id)}>{locale==="ja"?"有料で購読する":"Paid subscription"} · {new Intl.NumberFormat(locale,{style:"currency",currency:state.paidProduct.currency}).format(Number(state.paidProduct.amount))}{locale==="ja"?"/月":"/month"}</a>}
    {message&&<p role="status" className="text-xs text-red-700">{message}</p>}</>)}</>;
}
export function SubscribePanelRenderer({data,renderNestedPanelViewer}:PanelRendererProps<SubscribePanelData>){
  const {locale}=usePreferredUiLocale("ja"),c=subscribeCopy(locale);
  if(!data.valid)return null;
  return <SubscribeDisplay description={data.description} body={data.bodySsot&&renderNestedPanelViewer?.(data.bodySsot)}><span className={btn+" inline-block"}>{data.buttonLabel||c.subscribe}</span></SubscribeDisplay>;
}
