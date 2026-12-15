"use client";
// 2026-12-15 JST — ARTICLE settings only; body panels use the normal composer.
import {useEffect,useState} from "react";
import type {ArticleAccess,ArticleInfo} from "@/lib/parari/newsletter/articleSsot";

export function ArticlePanelHeader({info,editing,showBoundary,locale,onEdit,onCommit,onClose,onDelete}:{
  info:ArticleInfo;
  editing:boolean;
  showBoundary:boolean;
  locale:string;
  onEdit:()=>void;
  onCommit:(info:ArticleInfo)=>boolean;
  onClose:()=>void;
  onDelete:()=>void;
}) {
  const ja=locale==="ja";
  const [draft,setDraft]=useState(info);
  useEffect(()=>setDraft(info),[info.title,info.access,info.includeInToc,editing]);
  const labels:Record<ArticleAccess,string>={public:ja?"一般公開":"Public",member:ja?"購読者限定":"Subscribers",paid:ja?"有料購読者限定":"Paid subscribers"};
  if(!editing)return <div data-article-header className="group/article relative min-w-0 py-2" tabIndex={0} aria-label={ja?"記事タイトル":"Article title"} onDoubleClick={e=>{if(e.target instanceof Element&&e.target.closest("button"))return;onEdit();}} onKeyDown={e=>{if(e.target===e.currentTarget&&e.key==="Enter"){e.preventDefault();onEdit();}}}>
    <h2 className="break-words text-xl font-semibold leading-snug text-neutral-900">{info.title}</h2>
    {showBoundary&&<div className="mt-1 text-xs text-[#526f91]">ARTICLE · {labels[info.access]}</div>}
    <button type="button" aria-label={ja?"記事の設定":"Article settings"} title={ja?"記事の設定":"Article settings"} className="absolute right-0 top-0 rounded bg-white/95 px-2 py-1 text-xs text-neutral-500 opacity-0 group-hover/article:opacity-100 group-focus-within/article:opacity-100 focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100" onClick={onEdit}>⚙</button>
  </div>;
  return <div data-article-header className="space-y-3 py-1 text-sm text-neutral-700">
    <div className="flex items-center justify-between gap-2">
      <span className="text-xs text-[#526f91]">ARTICLE</span>
      <div className="flex items-center gap-3 text-xs">
        <button type="button" disabled={!draft.title.trim()} className="px-1 py-2 text-neutral-700 disabled:text-neutral-300" onClick={()=>onCommit(draft)}>{ja?"完了":"Done"}</button>
        <button type="button" className="px-1 py-2 text-neutral-500" onClick={()=>{setDraft(info);onClose();}}>{ja?"閉じる":"Close"}</button>
      </div>
    </div>
    <label className="block text-xs">{ja?"記事タイトル":"Title"}<input className="mt-1 block w-full rounded-md border border-neutral-300 px-3 py-2 text-base" value={draft.title} onChange={e=>setDraft(d=>({...d,title:e.target.value}))}/></label>
    <label className="block text-xs">{ja?"閲覧権限":"Access"}<select className="mt-1 block w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm" value={draft.access} onChange={e=>setDraft(d=>({...d,access:e.target.value as ArticleAccess}))}>
      {(["public","member","paid"] as const).map(access=><option value={access} key={access}>{labels[access]}</option>)}
    </select></label>
    {draft.access==="paid"&&<p className="text-xs text-neutral-500">{ja?"有料購読機能は未接続です。":"Paid subscriptions are not connected yet."}</p>}
    <label className="flex items-center gap-2 py-1 text-xs"><input type="checkbox" checked={draft.includeInToc} onChange={e=>setDraft(d=>({...d,includeInToc:e.target.checked}))}/>{ja?"目次に掲載する":"Include in contents"}</label>
    <div className="border-t border-neutral-100 pt-2 text-right"><button type="button" className="px-1 py-1 text-xs text-[#a36d77]" onClick={onDelete}>{ja?"記事全体を削除":"Delete entire article"}</button></div>
  </div>;
}
