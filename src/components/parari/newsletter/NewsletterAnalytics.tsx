// 2026-12-16 JST — PART: read-only NEWSLETTER statistics inside ordinary BOOK management.
"use client";
import React from "react";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {percent,type NewsletterAnalytics as Analytics} from "@/lib/parari/newsletter/analytics";

const rate=(n:number,total:number)=>{const value=percent(n,total);return value===null?"—":value+"%";};
const btn="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-semibold disabled:opacity-40";
function date(value:string){return new Intl.DateTimeFormat("ja-JP",{timeZone:"Asia/Tokyo",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",hour12:false}).format(new Date(value));}
export function NewsletterAnalytics({bookId,revision}:{bookId:string;revision:number}){
  const {locale}=usePreferredUiLocale("ja"),contact=workSubscriberCopy(locale);
  const [expanded,setExpanded]=React.useState(false);
  const [page,setPage]=React.useState(0);
  const [refresh,setRefresh]=React.useState(0);
  const [result,setResult]=React.useState<Analytics|null>(null);
  const [loading,setLoading]=React.useState(false);
  const [failed,setFailed]=React.useState(false);
  React.useEffect(()=>{
    if(!expanded)return;
    const controller=new AbortController();let active=true;
    setLoading(true);setFailed(false);setResult(null);
    void (async()=>{
      try{
        const {data:{session}}=await supabase.auth.getSession();
        if(!session)throw new Error();
        const res=await fetch("/api/newsletter/analytics?bookId="+encodeURIComponent(bookId)+"&page="+page,{cache:"no-store",headers:{Authorization:"Bearer "+session.access_token},signal:controller.signal});
        if(!res.ok)throw new Error();
        const data=await res.json() as Analytics;
        if(active)setResult(data);
      }catch{if(active)setFailed(true);}
      finally{if(active)setLoading(false);}
    })();
    return()=>{active=false;controller.abort();};
  },[bookId,revision,expanded,page,refresh]);
  return <section className="mt-1 border-t border-neutral-100 px-1.5 py-1 text-xs text-neutral-700" aria-label="購読状況・読了率">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <button type="button" className="min-h-9 rounded px-1.5 text-xs text-neutral-600 hover:bg-neutral-50 hover:text-neutral-800 focus-visible:outline focus-visible:outline-[#91abc5]" aria-expanded={expanded} onClick={()=>setExpanded(v=>!v)}>{expanded?"▾":"▸"} 購読状況・読了率</button>
      {expanded&&<a className={btn+" inline-block"} href={localizedHref("/my/newsletter-contacts/"+encodeURIComponent(bookId),locale)}>{contact.subscribers}</a>}
      {expanded&&<button type="button" className={btn} disabled={loading} onClick={()=>setRefresh(v=>v+1)}>更新</button>}
    </div>
    {expanded&&<div className="mt-4 space-y-4">
      {loading&&<p role="status" className="text-neutral-500">集計中…</p>}
      {failed&&<p role="alert" className="text-red-700">集計を取得できませんでした。更新を押してください。</p>}
      {result&&<>
        <div className="grid grid-cols-2 gap-3 rounded-lg bg-neutral-50 p-3">
          <div><p className="text-xs text-neutral-600">現在の購読者</p><p className="mt-1 text-2xl font-semibold tabular-nums">{result.subscribers}<span className="ml-1 text-sm font-normal">人</span></p></div>
          <div><p className="text-xs text-neutral-600">発行済み</p><p className="mt-1 text-2xl font-semibold tabular-nums">{result.totalIssues}<span className="ml-1 text-sm font-normal">号</span></p></div>
        </div>
        <p className="text-xs text-neutral-600">各号の開封率・読了率は発行時点の購読者数が分母です。後から購読した人やテスト発行は集計に含めません。</p>
        {result.rows.length?<div className="overflow-x-auto">
          <table className="w-full min-w-[540px] border-collapse text-xs tabular-nums">
            <thead className="text-neutral-500"><tr className="border-b border-neutral-200 text-right"><th scope="col" className="py-2 pr-3 text-left">号・発行日時（JST）</th><th scope="col" className="px-2 py-2">発行時<br/>購読者</th><th scope="col" className="px-2 py-2">未開封</th><th scope="col" className="px-2 py-2">開封済み</th><th scope="col" className="px-2 py-2">読了確認</th></tr></thead>
            <tbody>{result.rows.map(row=>{
              const m=row.metrics;
              return <tr key={row.issueId} className="border-b border-neutral-100 text-right">
                <th scope="row" className="py-3 pr-3 text-left font-medium">{row.title||"号"}{m&&<span className="mt-1 block text-[10px] font-normal text-neutral-500">{date(m.publishedAt)}</span>}</th>
                {m?<><td className="px-2 py-3">{m.recipients} 人</td><td className="px-2 py-3">{m.recipients-m.opened} 人</td><td className="px-2 py-3">{m.opened} 人 <span className="block font-semibold">{rate(m.opened,m.recipients)}</span></td><td className="px-2 py-3">{m.confirmed} 人 <span className="block font-semibold">{rate(m.confirmed,m.recipients)}</span></td></>:<td colSpan={4} className="px-2 py-3 text-neutral-500 text-center">集計対象外（発行時の記録なし）</td>}
              </tr>;
            })}</tbody>
          </table>
        </div>:<p className="text-neutral-500">まだ発行済みの号がありません。</p>}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-500">
          <span>取得：{date(result.asOf)} JST</span>
          {result.totalIssues>result.pageSize&&<div className="flex items-center gap-2"><button type="button" className={btn} disabled={result.page===0} onClick={()=>setPage(result.page-1)}>前へ</button><span>{result.page+1} / {Math.ceil(result.totalIssues/result.pageSize)}</span><button type="button" className={btn} disabled={(result.page+1)*result.pageSize>=result.totalIssues} onClick={()=>setPage(result.page+1)}>次へ</button></div>}
        </div>
      </>}
    </div>}
  </section>;
}
