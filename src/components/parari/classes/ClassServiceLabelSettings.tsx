"use client";
import {useState} from "react";
import {classRequest} from "@/lib/classRequests";
import {defaultServiceLabels,serviceLabelKeys,defaultPatternLabels,patternLabelKeys,defaultRoleLabels,roleLabelKeys,allLabelPatch,type ServiceLabels,type PatternLabels,type RoleLabels} from "@/lib/classServiceLabels";
export default function ClassServiceLabelSettings({labels,patterns,roles,onSaved,preview=false,schoolId}:{labels:ServiceLabels;patterns:PatternLabels;roles:RoleLabels;onSaved:(labels:ServiceLabels,patterns:PatternLabels,roles:RoleLabels)=>void|Promise<void>;preview?:boolean;schoolId:string}){
 const [draft,setDraft]=useState(labels),[patternDraft,setPatternDraft]=useState(patterns),[roleDraft,setRoleDraft]=useState(roles),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[failed,setFailed]=useState(false);
 const roleTitles={operator:"運営者",learner:"参加者",proxy:"代理申込者",admission:"手続き"};
 const field="min-h-11 w-full min-w-0 rounded-lg border border-neutral-300 px-3 py-2 text-base";
 async function save(){
  if(busy)return;
  const patch=allLabelPatch(draft,roleDraft,patternDraft);
  if(!patch){setFailed(true);setMessage("呼び方は1〜24文字で入力してください。");return;}
  setBusy(true);setMessage("");setFailed(false);
  try{
   const clean=Object.fromEntries(serviceLabelKeys.map(key=>[key,draft[key].trim()])) as ServiceLabels;
   const cleanPatterns=Object.fromEntries(patternLabelKeys.map(key=>[key,patternDraft[key].trim()])) as PatternLabels;
   const cleanRoles=Object.fromEntries(roleLabelKeys.map(key=>[key,roleDraft[key].trim()])) as RoleLabels;
   if(preview)sessionStorage.setItem("class-labels:"+schoolId,JSON.stringify(patch));
   else await classRequest("/admissions",{action:"allLabels",labels:clean,patterns:cleanPatterns,roles:cleanRoles});
   setDraft(clean);setPatternDraft(cleanPatterns);setRoleDraft(cleanRoles);await onSaved(clean,cleanPatterns,cleanRoles);setMessage(preview?"このブラウザ内に保存しました。":"保存しました。");
  }catch(e){setFailed(true);setMessage(e instanceof Error?e.message:"保存できませんでした。");}
  finally{setBusy(false);}
 }
 return <form onSubmit={e=>{e.preventDefault();void save();}} className="grid gap-4 rounded-xl border border-neutral-200 bg-white p-4">
  <fieldset className="grid gap-3"><legend className="mb-2 text-lg font-bold">サービスの呼び方</legend>
   <details className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-neutral-800">
    <summary className="min-h-8 cursor-pointer font-semibold text-sky-900">この設定の考え方を読む</summary>
    <div className="grid gap-2 pb-2 pt-2 leading-relaxed">
     <p>ここで変えるのは、画面に表示する言葉です。「コース」「クラス」「短期講習会」「イベント」などを、教室や事業で普段使っている呼び方に合わせられます。</p>
     <p>名称を変えても、サービスの種類や保存済みデータ、料金、申込方法は変わりません。内部では固定の種類として管理し、表示だけを置き換えます。</p>
     <p><strong>コースとクラスは別の単位です。</strong>コースは定期的に開くクラスをまとめる単位で、コースの中に別のコースを含められます。クラスは日付・時刻・場所が決まった、最小の実施単位です。</p>
     <div className="grid gap-2 rounded-lg border border-sky-100 bg-white p-3">
      <p><strong>英語教室の例：</strong>「中学英語コース」の中に「水曜日コース」と「金曜日コース」があり、「金曜日コース」の下に「12月4日クラス」「12月11日クラス」などの日付ごとのクラスが並びます。つまり、コースが定期開催をまとめ、クラスが実際の開催一回を表します。</p>
      <p><strong>美容室の例：</strong>画面上の呼び方を「メニュー・予約枠・講習会・イベント」に合わせる。</p>
      <p className="text-neutral-600">ここで入力するのは分類名です。「中学英語コース」や「カット」のような個々のサービス名は、各サービスの設計で入力します。</p>
     </div>
    </div>
   </details>
   {serviceLabelKeys.map(key=><label key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2 text-base">{defaultServiceLabels[key]}<input required maxLength={24} disabled={busy} value={draft[key]} onChange={e=>setDraft(old=>({...old,[key]:e.target.value}))} className={field}/></label>)}
  </fieldset>
  <fieldset className="grid gap-3 border-t pt-3"><legend className="mb-1 text-lg font-bold">提供パターンの名称</legend>
   <details className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-neutral-800">
    <summary className="min-h-8 cursor-pointer font-semibold text-sky-900">4種類の違いと、この設定の考え方を読む</summary>
    <div className="grid gap-2 pb-2 pt-2 leading-relaxed">
     <p>提供パターンは、何を提供するかではなく、日時や回数、予約の仕方を整理するための区分です。下の4つは設計画面での表示名を変更できますが、内部での区分と意味は変わりません。</p>
     <ul className="grid gap-1 pl-5">
      <li className="list-disc"><strong>時間予約型：</strong>メニューと空き時間を示し、利用者が希望日時を予約します。</li>
      <li className="list-disc"><strong>定期受講型：</strong>曜日などで定期開催するクラスを継続して受講します。</li>
      <li className="list-disc"><strong>回数固定型：</strong>開催日と回数をあらかじめ決めた講習です。全日程が一つの講習として組まれます。</li>
      <li className="list-disc"><strong>単発開催型：</strong>一日程で開催するイベントなどです。</li>
     </ul>
     <p className="font-semibold">「回数固定型」は、回数券を買って好きな日を選ぶチケット制・回数券制ではありません。</p>
     <div className="grid gap-2 rounded-lg border border-sky-100 bg-white p-3">
      <p><strong>英語教室の例：</strong>30分の個人レッスンは時間予約型、毎週水曜のクラスは定期受講型、日程が決まった全5回の冬期講習は回数固定型、1日だけの説明会は単発開催型。</p>
      <p><strong>美容室の例：</strong>カットやカラーの予約は時間予約型。全3回の日程を決めて行うヘアアレンジ講習は回数固定型、1日だけのスタイリングイベントは単発開催型です。毎月来店するお客様も、来店ごとに日時を予約するなら時間予約型で扱います。</p>
     </div>
    </div>
   </details>
   {patternLabelKeys.map(key=><label key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2 text-base">{defaultPatternLabels[key]}<input required maxLength={24} disabled={busy} value={patternDraft[key]} onChange={e=>setPatternDraft(old=>({...old,[key]:e.target.value}))} className={field}/></label>)}
  </fieldset>
  <fieldset className="grid gap-3 border-t pt-3"><legend className="mb-2 text-lg font-bold">人・手続き</legend>
   <details className="rounded-lg bg-sky-50 px-3 py-2 text-sm text-neutral-800">
    <summary className="min-h-8 cursor-pointer font-semibold text-sky-900">この設定の考え方を読む</summary>
    <div className="grid gap-2 pb-2 pt-2 leading-relaxed">
     <p>運営者・参加者・代理申込者・手続きの呼び方を、事業で伝わりやすい言葉に合わせる設定です。画面や案内文に表示する名称を整えます。</p>
     <p>名前を変えても、誰が操作できるか、誰が申込めるか、本人と代理申込者の関係、申込や確認の手順は変わりません。実際の権限や手続きの設計は、それぞれの設定で行います。</p>
     <div className="grid gap-2 rounded-lg border border-sky-100 bg-white p-3">
      <p><strong>英語教室の例：</strong>運営者を「先生」、参加者を「生徒」、代理申込者を「保護者」、手続きを「入会」と表示する。</p>
      <p><strong>美容室の例：</strong>運営者を「担当者」、参加者を「お客様」、代理申込者を「代理予約者」、手続きを「予約受付」と表示する。</p>
     </div>
    </div>
   </details>
   {roleLabelKeys.map(key=><label key={key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] items-center gap-2 text-base">{roleTitles[key]}<input required maxLength={24} disabled={busy} value={roleDraft[key]} onChange={e=>setRoleDraft(old=>({...old,[key]:e.target.value}))} className={field}/></label>)}
  </fieldset>
  <div className="flex flex-wrap gap-2">
   <button type="submit" disabled={busy||!allLabelPatch(draft,roleDraft,patternDraft)} className="min-h-11 flex-1 rounded-lg bg-emerald-800 px-3 text-base font-semibold text-white disabled:opacity-50">一括保存</button>
   <button type="button" disabled={busy} onClick={()=>{setDraft({...defaultServiceLabels});setPatternDraft({...defaultPatternLabels});setRoleDraft({...defaultRoleLabels});setMessage("");}} className="min-h-11 rounded-lg border px-3 text-base">標準に戻す</button>
  </div>
  {message&&<p role={failed?"alert":"status"} className={failed?"text-red-800":"text-emerald-800"}>{message}</p>}
 </form>;
}
