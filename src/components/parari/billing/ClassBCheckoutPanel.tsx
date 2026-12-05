"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {classBOccurrenceAllowance,classBMonthlyPrice} from "@/lib/classBPolicy";
type School={id:string;name:string;plan:"a"|"b";blocks:number;status:string;requestedBlocks?:number|null;paidUntil?:string|null;canManageBilling:boolean};
type Usage={month:string;sessionCount:number;blocks:number;monthlyPrice:number;businesses:Array<{id:string;name:string;sessionCount:number}>};
function currentMonth(){return new Date(Date.now()+9*3600000).toISOString().slice(0,7);}
export default function ClassBCheckoutPanel({initialSchoolId="",fixedSchool=false}:{initialSchoolId?:string;fixedSchool?:boolean}={}){
 const [schools,setSchools]=useState<School[]>([]),[schoolId,setSchoolId]=useState(initialSchoolId),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[month,setMonth]=useState(currentMonth),[usage,setUsage]=useState<Usage|null>(null);
 const current=schools.find(s=>s.id===schoolId);
 async function loadUsage(targetMonth:string){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)){setUsage(null);return;}
  setMessage("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw Error("ログインしてください。");
   const response=await fetch("/api/billing/class-b/usage?month="+encodeURIComponent(targetMonth),{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
   const result=await response.json();
   if(!response.ok||!result.ok)throw Error(result.message||"月ごとの開催数を確認できませんでした。");
   setUsage(result);
  }catch(error){setUsage(null);setMessage(error instanceof Error?error.message:"月ごとの開催数を確認できませんでした。");}
 }
 async function load(){
  setLoading(true);setMessage("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw Error("ログインしてください。");
   const response=await fetch("/api/billing/class-b/status",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
   const result=await response.json();
   if(!response.ok||!result.ok)throw Error(result.message||"契約情報を確認できませんでした。");
   setSchools(result.schools);
   const selected=(result.schools as School[]).find(s=>s.id===schoolId)??(fixedSchool?undefined:result.schools[0]);
   setSchoolId(selected?.id??"");
   await loadUsage(month);
  }catch(e){setMessage(e instanceof Error?e.message:"読み込みに失敗しました。");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void load();},[]);
 async function openPortal(){
  if(busy||!current)return;
  setBusy(true);setMessage("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw Error("ログインしてください。");
   const response=await fetch("/api/billing/class-b/portal",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({schoolId})});
   const result=await response.json();
   if(!response.ok||!result.ok||typeof result.url!=="string")throw Error(result.message||"決済画面を開けませんでした。");
   window.location.assign(result.url);
  }catch(e){setMessage(e instanceof Error?e.message:"決済画面を開けませんでした。");}
  finally{setBusy(false);}
 }
 async function refreshContract(){
  if(!current||busy)return;
  if(current.status==="unavailable"||current.status==="none"||current.status==="monitor"){await load();return;}
  setBusy(true);setMessage("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session?.access_token)throw Error("ログインしてください。");
   const response=await fetch("/api/billing/class-b/refresh",{method:"POST",cache:"no-store",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({schoolId})});
   const data=await response.json();
   if(!response.ok||!data.ok)throw Error(data.message||"契約確認に失敗しました。");
   await load();
   if(data.waiting)setMessage("Stripeの支払い確認を待っています。支払いが完了した場合は再度確認してください。");
  }catch(e){setMessage(e instanceof Error?e.message:"契約確認に失敗しました。");}
  finally{setBusy(false);}
 }
 const statusLabels:Record<string,string>={monitor:"CLASS B モニター利用中",active:"契約中",pending:"購入手続き中",past_due:"支払い確認中",canceled:"解約済み",expired:"期限切れ",none:"未契約",unavailable:"販売準備中"};
 return <section id="class-b" className="mt-8 grid gap-4 rounded-3xl border border-emerald-200 bg-white p-5">
 <div><p className="text-sm font-semibold text-emerald-800">CLASS B</p><h2 className="mt-1 text-2xl font-bold">CLASSパックの利用契約</h2><p className="mt-2 text-base">新方式では、契約・請求を運営者ごとにまとめ、すべての事業でその月に開催する日付ごとのクラスを合算します。5開催回まで月額1,000円（税込）、6〜10回は月額2,000円（税込）、以降は5開催回ごとに月額1,000円（税込）を加算します。CLASSパックにはWRITERS B（月額500円）が含まれ、別請求されません。契約が有効な月は開催予定が0回でも最低月額1,000円です。たとえば2事業で各3回開催する月は、合計6回で月額2,000円です。</p><p className="mt-2 text-sm text-neutral-700">開催回は、毎月の開催予定に登録された日付単位で数えます。同じ日に別クラスを開催する場合はそれぞれ1回です。5週目を休みにするなど、開催予定に登録しなければ数えません。</p></div>
 {loading?<p>契約情報を確認中…</p>:!schools.length?<p>最初にCLASS Aで事業を開設してください。</p>:<>
 <label className="grid max-w-xs gap-1 text-base font-semibold">開催数を見る月<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setUsage(null);void loadUsage(e.target.value);}} className="min-h-11 rounded-xl border p-3"/></label>
 {usage&&<div className="grid gap-3 rounded-xl bg-neutral-50 p-4"><p className="text-lg font-bold">{usage.month}：開催予定 {usage.sessionCount}回</p><p className="text-xl font-bold">{classBOccurrenceAllowance(usage.blocks)}開催回分 / 月額{classBMonthlyPrice(usage.blocks).toLocaleString("ja-JP")}円（税込）</p><ul className="grid gap-1 text-sm text-neutral-700">{usage.businesses.map(item=><li key={item.id}>{item.name}：{item.sessionCount}回</li>)}</ul></div>}
 {current&&<div className="rounded-xl border border-amber-200 bg-amber-50 p-4"><p className="font-semibold">契約状況：{statusLabels[current.status]??current.status}</p>{current.plan==="b"&&<p className="mt-1 text-sm">現在の事業別契約は、新しい運営者単位の月別課金へ移行するまで従来の契約条件で管理されます。</p>}</div>}
 <p className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-base text-amber-900">月別開催数に連動する新しい契約・請求への切り替え準備中です。切り替えが完了するまで、新規のCLASS B購入は受け付けません。</p>
 {current?.canManageBilling&&<button disabled={busy} onClick={()=>void openPortal()} className="min-h-12 rounded-xl border p-3 text-base font-bold">従来契約のカード変更・解約</button>}
 {current&&<button disabled={busy} onClick={()=>void refreshContract()} className="min-h-11 rounded-xl border p-3 text-base">従来契約の状況を確認</button>}
 </>}
 {message&&<p role="alert" className="text-base text-red-700">{message}</p>}
 </section>;
}
