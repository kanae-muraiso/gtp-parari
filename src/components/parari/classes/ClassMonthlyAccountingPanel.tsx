"use client";

import { useEffect,useState } from "react";
import { classRequest } from "@/lib/classRequests";

type Due={id:string;enrollment_id:string;service_month:string;amount_yen:number;payment_method:"onsite"|"bank_transfer"|"credit_card";
  status:"open"|"paid"|"waived"|"unavailable";due_on:string;paid_at:string|null;memberName:string};
type AccountingData={serviceMonth:string;unconfigured:number;dues:Due[]};
const button="min-h-10 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm font-medium disabled:opacity-50";
const primary="min-h-10 rounded-lg bg-sky-800 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50";
const methods={onsite:"現地払い",bank_transfer:"銀行振込",credit_card:"クレジットカード"};
const states={open:"入金待ち",paid:"入金済み",waived:"請求なし",unavailable:"決済連携待ち"};
const yen=(value:number)=>Number(value).toLocaleString("ja-JP")+"円";

export default function ClassMonthlyAccountingPanel(){
  const [month,setMonth]=useState(()=>new Date().toLocaleDateString("sv-SE",{timeZone:"Asia/Tokyo"}).slice(0,7));
  const [data,setData]=useState<AccountingData|null>(null);
  const [error,setError]=useState("");
  const [message,setMessage]=useState("");
  const [busy,setBusy]=useState(false);
  const [generation,setGeneration]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    setData(null);setError("");
    void classRequest<AccountingData>(`/accounting?month=${encodeURIComponent(month)}`,undefined,controller.signal)
      .then(setData).catch(cause=>{if(!controller.signal.aborted)setError(cause instanceof Error?cause.message:"月謝台帳を読み込めませんでした。");});
    return()=>controller.abort();
  },[month,generation]);

  async function act(action:"createMonth"|"recordPayment",id?:string){
    setBusy(true);setError("");setMessage("");
    try{
      const result=await classRequest<{result?:{created:number;unconfigured:number;cardUnavailable:number;dueOn:string}}>("/accounting",
        action==="createMonth"?{action,month}:{action,id});
      if(action==="createMonth"&&result.result){
        const r=result.result;
        const notes=[`${month}分を${r.created}件作成`, `入金期限 ${r.dueOn}`,
          r.unconfigured?`支払方法が未記録 ${r.unconfigured}人`:"",
          r.cardUnavailable?`カード連携待ち ${r.cardUnavailable}件`:""].filter(Boolean);
        setMessage(notes.join("。")+"。");
      }else setMessage("入金を記録しました。");
      setGeneration(value=>value+1);
    }catch(cause){setError(cause instanceof Error?cause.message:"会計情報を保存できませんでした。");}
    finally{setBusy(false);}
  }

  const paid=data?.dues.filter(row=>row.status==="paid").length??0;
  const total=data?.dues.filter(row=>row.status!=="unavailable").reduce((sum,row)=>sum+Number(row.amount_yen),0)??0;
  const received=data?.dues.filter(row=>row.status==="paid").reduce((sum,row)=>sum+Number(row.amount_yen),0)??0;
  return <section className="grid gap-4 rounded-xl border p-4" aria-labelledby="class-monthly-accounting-title">
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div><h3 id="class-monthly-accounting-title" className="text-lg font-bold">月謝・受講費の入金台帳</h3>
        <p className="text-sm text-neutral-600">在籍時に記録された支払方法と料金から、対象月の請求行を作成します。銀行振込・現地払いは着金後に手動で記録します。</p></div>
      <label className="grid gap-1 text-sm">対象月<input className="min-h-10 rounded border border-neutral-300 px-3" type="month" value={month} onChange={event=>setMonth(event.target.value)} /></label>
    </div>
    {data&&<div className="rounded-lg bg-neutral-50 p-3 text-sm">請求予定 {yen(total)}　／　入金済み {yen(received)}（{paid}/{data.dues.filter(row=>row.status!=="unavailable").length}件）</div>}
    {data?.unconfigured? <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">過去の在籍者 {data.unconfigured}人は入会時点の支払方法が正確に保存されていないため、請求を自動作成していません。現在のコース設定から推測していません。</p>:null}
    {data&&<button type="button" className={primary+" justify-self-start"} disabled={busy} onClick={()=>void act("createMonth")}>{month}分の請求を作成</button>}
    {error&&<p role="alert" className="text-sm text-red-800">{error}</p>}
    {message&&<p role="status" className="text-sm text-emerald-800">{message}</p>}
    {!data&&!error&&<p role="status" className="text-sm text-neutral-600">台帳を読み込んでいます…</p>}
    {data&&data.dues.length===0&&<p className="text-sm text-neutral-600">この月の請求行はありません。「請求を作成」を押すと、現在の在籍者から未作成分を追加します。</p>}
    {data&&data.dues.length>0&&<div className="grid gap-2">
      {data.dues.map(row=><article key={row.id} className="grid gap-2 rounded-lg border p-3 sm:grid-cols-[1fr_auto] sm:items-center">
        <div><p className="font-semibold">{row.memberName} · {yen(row.amount_yen)}</p>
          <p className="text-sm text-neutral-600">{methods[row.payment_method]} · 入金期限 {row.due_on} · {states[row.status]}{row.paid_at?`（${new Date(row.paid_at).toLocaleDateString("ja-JP",{timeZone:"Asia/Tokyo"})}確認）`:""}</p></div>
        {row.status==="open"?<button type="button" className={button} disabled={busy} onClick={()=>void act("recordPayment",row.id)}>入金を記録</button>
          :row.status==="unavailable"?<span className="text-sm font-medium text-amber-800">カード連携後に請求可能</span>
          :<span className="text-sm font-medium text-emerald-800">入金済み</span>}
      </article>)}
    </div>}
  </section>;
}
