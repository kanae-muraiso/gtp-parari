"use client";
import React from "react";
import type {PanelEditorProps,PanelRendererProps} from "../panelDefinitionTypes";
import {QaPanelEditor} from "../qa/QaPanelEditor";
import {parseQaPanel} from "../qa/parseQaPanel";
import {parseBlocks} from "@/lib/parari/ssot-v2/parseBlocks";
import {defaultQuestion,serializeTest,testBank,testUuid,type TestData} from "@/lib/parari/test/ssot";
const button="rounded-md border border-neutral-200 px-2 py-1 text-xs hover:bg-neutral-50 disabled:opacity-40";
const field="rounded-md border border-neutral-200 bg-white px-2 py-1 text-sm";
export function TestPanelRenderer({data}:PanelRendererProps<TestData>){
 const bank=testBank(data);
 return <div className="space-y-2 text-sm"><h3 className="font-medium">{data.title}</h3><p className="text-neutral-500">{bank? (data.count||bank.length)+" 問 · 合格 "+data.pass+"%":"問題を設定してください"}</p><span className={button}>テストを開始</span></div>;
}
export function TestPanelEditor({data,onChangeRaw}:PanelEditorProps<TestData>){
 const [draft,setDraft]=React.useState(data);
 const ref=React.useRef(draft);ref.current=draft;
 React.useEffect(()=>{setDraft(data);ref.current=data;},[data.raw]);
 const update=(patch:Partial<TestData>)=>{const next={...ref.current,...patch};ref.current=next;setDraft(next);onChangeRaw?.(serializeTest(next));};
 const blocks=parseBlocks(draft.body).filter(b=>b.kind==="panel"&&b.tag==="QA");
 const validBody=parseBlocks(draft.body).every(b=>b.kind==="panel"?b.tag==="QA":!b.raw.trim());
 const replace=(i:number,raw:string)=>{const all=parseBlocks(ref.current.body).filter(b=>b.kind==="panel"&&b.tag==="QA");if(!all[i])return;const b=all[i];update({body:ref.current.body.slice(0,b.start)+raw.trim()+"\n\n"+ref.current.body.slice(b.end)});};
 const move=(i:number,j:number)=>{const all=blocks.map(b=>b.raw.trim());[all[i],all[j]]=[all[j],all[i]];update({body:all.join("\n\n")});};
 return <div className="space-y-3 text-sm">
 <label className="flex items-center gap-2">タイトル<input className={field+" flex-1 min-w-0"} value={draft.title} maxLength={200} onChange={e=>{const next={...ref.current,title:e.target.value};ref.current=next;setDraft(next);}} onBlur={()=>update({title:ref.current.title})}/></label>
 <div className="flex flex-wrap gap-3 items-center">
 <label>合格点 <input type="number" className={field+" w-16"} min={1} max={100} value={draft.pass} onChange={e=>update({pass:Math.max(1,Math.min(100,Number(e.target.value)))})}/> %</label>
 <label>出題数 <input type="number" className={field+" w-16"} min={0} max={50} value={draft.count} onChange={e=>update({count:Math.max(0,Math.min(50,Number(e.target.value)))})}/>（0＝全問）</label>
 <label>受験回数 <select className={field} value={draft.retry} onChange={e=>update({retry:Number(e.target.value)})}><option value={0}>無制限</option><option value={1}>1回</option><option value={3}>3回</option></select></label></div>
 <div className="flex flex-wrap gap-3">{([["random","ランダム出題"],["shuffle","選択肢をシャッフル"],["feedback","採点後に正解・解説を表示"]] as const).map(([key,label])=><label key={key} className="flex gap-1 items-center"><input type="checkbox" checked={draft[key]} onChange={e=>update({[key]:e.target.checked})}/>{label}</label>)}</div>
 {!testUuid.test(draft.id)?<button type="button" className={button} onClick={()=>update({id:crypto.randomUUID()})}>TEST IDを発行</button>:<button type="button" className="text-xs text-neutral-500 underline" onClick={()=>{if(window.confirm("複製したTEST専用の新しいIDを発行します。これまでの受験履歴は引き継ぎません。よろしいですか？"))update({id:crypto.randomUUID()});}}>複製時のID再発行</button>}
 {!testBank(parseCurrent(draft))&&<p className="text-xs text-amber-700">問題、正解、出題数を確認してください。問題数は最大200、1回の出題は最大50問です。</p>}
 {!validBody?<p role="alert">TEST内のQA以外の記法をSSOT画面で修正してください。</p>:<>
 {blocks.map((block,i)=> <div key={i} className="rounded-lg border border-neutral-200 p-2 space-y-2"><div className="flex items-center justify-between"><strong className="text-xs">問題 {i+1}</strong><div className="flex gap-1"><button type="button" className={button} disabled={!i} onClick={()=>move(i,i-1)}>↑</button><button type="button" className={button} disabled={i===blocks.length-1} onClick={()=>move(i,i+1)}>↓</button><button type="button" className={button} onClick={()=>{if(window.confirm("この問題を削除しますか？"))replace(i,"");}}>削除</button></div></div><QaPanelEditor includeOrder block={block as Extract<typeof block,{kind:"panel"}>} data={parseQaPanel(block.raw)} onChangeRaw={raw=>replace(i,raw)}/></div>)}
 <button className={button} disabled={blocks.length>=200} type="button" onClick={()=>update({body:ref.current.body.trim()+"\n\n"+defaultQuestion})}>＋ 問題</button>
 </>}
 </div>;
}
function parseCurrent(data:TestData){return {...data,valid:testUuid.test(data.id)&&data.title.length<=200&&data.pass>=1&&data.pass<=100};}
