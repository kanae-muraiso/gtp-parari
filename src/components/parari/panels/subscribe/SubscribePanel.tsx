"use client";
import {useEffect,useState} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import {serializeSubscribePanel,type SubscribePanelData} from "@/lib/parari/newsletter/subscribeSsot";
import type {PanelEditorProps,PanelRendererProps} from "../panelDefinitionTypes";

const btn="rounded-lg bg-neutral-900 px-5 py-2.5 text-sm font-medium text-white disabled:opacity-50";
import {newsletterRequest,type NewsletterCard} from "@/lib/parari/newsletter/subscriptionsClient";

function SubscribeDisplay({data,title,children}:{data:SubscribePanelData;title?:string;children:React.ReactNode}){
  const {locale}=usePreferredUiLocale("ja"),c=subscribeCopy(locale);
  return <section className="space-y-3 rounded-xl border border-neutral-200 bg-white p-4 text-center" data-subscribe-panel>
    {title&&<h3 className="text-lg font-semibold">{title}</h3>}
    <p className="whitespace-pre-wrap text-sm text-neutral-600">{data.description||c.description}</p>
    {children}
  </section>;
}
export function SubscribePanelEditor({data,block,onChangeRaw}:PanelEditorProps<SubscribePanelData>){
  const {locale}=usePreferredUiLocale("ja"),c=subscribeCopy(locale);
  const [draft,setDraft]=useState(data),[books,setBooks]=useState<NewsletterCard[]>([]),[failed,setFailed]=useState(false);
  useEffect(()=>setDraft(data),[block.raw]);
  useEffect(()=>{let live=true;void newsletterRequest("?author=1").then(({response,data})=>{if(!live)return;if(response.ok)setBooks(data.books);else setFailed(true);}).catch(()=>{if(live)setFailed(true);});return()=>{live=false;};},[]);
  const update=(next:SubscribePanelData)=>{setDraft(next);onChangeRaw?.(serializeSubscribePanel(next));};
  return <div className="space-y-3">
    <label className="block text-sm text-neutral-600">{c.choose}
      <select aria-label={c.choose} className="mt-1 block w-full rounded-lg border px-2 py-2" value={draft.bookId??""} onChange={e=>update({...draft,bookId:e.target.value||null})}>
        <option value="">—</option>
        {draft.bookId&&!books.some(b=>b.id===draft.bookId)&&<option value={draft.bookId}>{c.unavailable}</option>}
        {books.map(b=><option key={b.id} value={b.id}>{b.title}</option>)}
      </select>
    </label>
    {failed&&<p role="status" className="text-xs text-red-700">{c.failure}</p>}
    <label className="block text-sm text-neutral-600">{locale==="ja"?"案内文":"Description"}
      <input aria-label={locale==="ja"?"案内文":"Description"} maxLength={400} className="mt-1 block w-full rounded-lg border px-2 py-2" placeholder={c.description} value={draft.description} onChange={e=>setDraft({...draft,description:e.target.value})} onBlur={()=>{if(draft.description!==data.description)update(draft);}}/>
    </label>
    <SubscribeDisplay data={draft} title={books.find(b=>b.id===draft.bookId)?.title}><span className={btn+" inline-block"}>{c.subscribe}</span></SubscribeDisplay>
  </div>;
}
function ActiveSubscribePanel({data}:{data:SubscribePanelData}){
  const {locale}=usePreferredUiLocale("ja"),c=subscribeCopy(locale);
  const [state,setState]=useState<{ready:boolean;available:boolean;subscribed:boolean;loggedIn:boolean;title?:string}>({ready:false,available:false,subscribed:false,loggedIn:false});
  const [busy,setBusy]=useState(false),[message,setMessage]=useState("");
  useEffect(()=>{let live=true;if(!data.bookId){setState({ready:true,available:false,subscribed:false,loggedIn:false});return;}
    void newsletterRequest("?bookId="+encodeURIComponent(data.bookId)).then(({response,data:result,session})=>{if(live)setState({ready:true,available:response.ok&&result.available===true,subscribed:response.ok&&result.subscribed===true,loggedIn:!!session,title:result.book?.title});}).catch(()=>{if(live)setState({ready:true,available:false,subscribed:false,loggedIn:false});});
    return()=>{live=false;};
  },[data.bookId]);
  async function change(){
    if(!data.bookId||busy)return;
    if(!state.loggedIn){window.location.href="/login?returnTo="+encodeURIComponent(window.location.pathname+window.location.search);return;}
    setBusy(true);setMessage("");
    try{
      const {response,data:result}=await newsletterRequest("",state.subscribed?"DELETE":"POST",{bookId:data.bookId});
      if(!response.ok){setMessage(result.code==="limit"?c.limit:c.failure);return;}
      // Fetch a new authorized reader immediately after grant/revocation.
      if(!state.subscribed&&!window.location.pathname.startsWith("/p/"))window.location.href="/p/"+data.bookId;else window.location.reload();
    }catch{setMessage(c.failure);}finally{setBusy(false);}
  }
  if(!state.ready)return <SubscribeDisplay data={data}><span className={btn+" inline-block opacity-50"}>{c.subscribe}</span></SubscribeDisplay>;
  if(!state.available&&!state.subscribed)return <SubscribeDisplay data={data}><p className="text-xs text-neutral-500">{c.unavailable}</p></SubscribeDisplay>;
  return <SubscribeDisplay data={data} title={state.title}>
    {state.subscribed?<><p className="font-medium text-sm">{c.subscribed}</p><a className="mr-3 text-xs underline" href={"/p/"+data.bookId}>{locale==="ja"?"読む":"Read"}</a><button type="button" className="text-xs underline text-neutral-600" onClick={()=>void change()} disabled={busy}>{c.unsubscribe}</button></>:<button type="button" className={btn} onClick={()=>void change()} disabled={busy}>{state.loggedIn?c.subscribe:c.login}</button>}
    {message&&<p role="status" className="text-xs text-red-700">{message}</p>}
  </SubscribeDisplay>;
}
export function SubscribePanelRenderer({data,interactiveReader}:PanelRendererProps<SubscribePanelData>){
  const {locale}=usePreferredUiLocale("ja"),c=subscribeCopy(locale);
  // The standard writer preview is not a subscription action.
  return interactiveReader?<ActiveSubscribePanel data={data}/>:<SubscribeDisplay data={data}><span className={btn+" inline-block"}>{c.subscribe}</span></SubscribeDisplay>;
}
