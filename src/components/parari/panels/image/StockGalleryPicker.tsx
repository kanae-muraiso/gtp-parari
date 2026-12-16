// src/components/parari/panels/image/StockGalleryPicker.tsx
// 2026-12-17 00:10 JST
// PART: Existing IMAGE/COVER stock chooser with lazy public catalog additions.
"use client";

import { useEffect, useMemo, useState } from "react";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import type { GalleryCategory, PublicGalleryAsset, PublicGalleryPage } from "@/lib/parari/gallery/types";
import { PARARI_STOCK_GALLERY, type StockImageCategory } from "./stockImageGallery";

const API = "/api/gallery/catalog";
const labels = {
  ja:{loading:"追加素材を読み込み中…",failed:"追加素材を読み込めませんでした。",retry:"再読み込み",more:"さらに表示",empty:"公開済みの素材はありません。",rights:"利用条件・出典"},
  en:{loading:"Loading additional images…",failed:"Additional images could not be loaded.",retry:"Retry",more:"Show more",empty:"No published images.",rights:"Usage terms and source"},
  ko:{loading:"추가 이미지 불러오는 중…",failed:"추가 이미지를 불러오지 못했습니다.",retry:"다시 시도",more:"더 보기",empty:"공개된 이미지가 없습니다.",rights:"이용 조건 및 출처"},
  "zh-CN":{loading:"正在加载更多素材…",failed:"无法加载新增素材。",retry:"重试",more:"显示更多",empty:"暂无已发布素材。",rights:"使用条件和来源"},
  "zh-TW":{loading:"正在載入更多素材…",failed:"無法載入新增素材。",retry:"重試",more:"顯示更多",empty:"尚無已發布素材。",rights:"使用條件與來源"},
  es:{loading:"Cargando imágenes adicionales…",failed:"No se pudieron cargar las imágenes.",retry:"Reintentar",more:"Ver más",empty:"No hay imágenes publicadas.",rights:"Condiciones de uso y fuente"},
  "pt-BR":{loading:"Carregando imagens adicionais…",failed:"Não foi possível carregar as imagens.",retry:"Tentar novamente",more:"Ver mais",empty:"Nenhuma imagem publicada.",rights:"Condições de uso e fonte"},
  de:{loading:"Weitere Bilder werden geladen…",failed:"Weitere Bilder konnten nicht geladen werden.",retry:"Erneut versuchen",more:"Mehr anzeigen",empty:"Keine veröffentlichten Bilder.",rights:"Nutzungsbedingungen und Quelle"},
  fr:{loading:"Chargement des images supplémentaires…",failed:"Impossible de charger les images.",retry:"Réessayer",more:"Voir plus",empty:"Aucune image publiée.",rights:"Conditions d’utilisation et source"},
  it:{loading:"Caricamento di altre immagini…",failed:"Impossibile caricare altre immagini.",retry:"Riprova",more:"Mostra altro",empty:"Nessuna immagine pubblicata.",rights:"Condizioni d’uso e fonte"},
};
const slugFor = (category: StockImageCategory) => category.slug ?? "bundled:" + category.name;
type PickerCategory = { key:string; name:string; sort:number; images:StockImageCategory["images"]; live:boolean };
type PageState = {category:string; assets:PublicGalleryAsset[]; nextPage:number|null; loading:boolean; error:boolean};
const neutralButton = "rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-bold text-neutral-600 hover:bg-neutral-50 disabled:opacity-50";

function isGalleryCategory(value: unknown): value is GalleryCategory {
  if (!value || typeof value !== "object") return false;
  const v = value as GalleryCategory;
  return typeof v.slug==="string" && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v.slug) && v.slug.length<=64
    && v.labels && typeof v.labels==="object" && typeof v.labels.ja==="string" && typeof v.labels.en==="string"
    && Number.isInteger(v.sort_order);
}
function isPublicUrl(value: unknown) {
  if(typeof value!=="string") return false;
  try { const u=new URL(value); return u.protocol==="https:" && !u.username && !u.password && !u.search && !u.hash && /^\/storage\/v1\/object\/public\/parari-gallery-public\/[0-9a-f-]{36}\/(image|thumb)\.webp$/.test(u.pathname); }
  catch { return false; }
}
function isAsset(value: unknown): value is PublicGalleryAsset {
  if (!value || typeof value!=="object")return false;
  const v=value as PublicGalleryAsset;
  return typeof v.id==="string" && typeof v.title==="string" && typeof v.source==="string" && typeof v.license==="string"
    && isPublicUrl(v.src) && isPublicUrl(v.thumbnail_url)
    && new URL(v.src).pathname.endsWith("/"+v.id+"/image.webp")
    && new URL(v.thumbnail_url).pathname.endsWith("/"+v.id+"/thumb.webp");
}
async function getJson(url:string,signal:AbortSignal) {
  const response=await fetch(url,{signal,cache:"no-store"});
  if (!response.ok) throw new Error("Gallery catalog unavailable");
  return response.json();
}

export function StockGalleryPicker({stockGallery, onSelect}: {
  stockGallery:readonly StockImageCategory[];
  onSelect:(url:string)=>void;
}) {
  const {locale}=usePreferredUiLocale("ja");
  const copy=labels[locale]??labels.en;
  // A caller-supplied custom static catalog keeps its original behavior.
  const live=stockGallery===PARARI_STOCK_GALLERY;
  const [remote,setRemote]=useState<GalleryCategory[]>([]);
  const [categoryError,setCategoryError]=useState(false);
  const [categoryLoading,setCategoryLoading]=useState(live);
  const [categoryRetry,setCategoryRetry]=useState(0);
  const [selected,setSelected]=useState(()=>stockGallery[0]?slugFor(stockGallery[0]):"");
  const [page,setPage]=useState(1);
  const [retry,setRetry]=useState(0);
  const [state,setState]=useState<PageState|null>(null);
  useEffect(()=>{
    if (!live) return;
    const controller=new AbortController();
    setCategoryLoading(true);setCategoryError(false);
    void getJson(API,controller.signal).then(body=>{
      if(controller.signal.aborted)return;
      if(!Array.isArray(body?.categories)||!body.categories.every(isGalleryCategory))throw new Error("Invalid catalog");
      setRemote(body.categories);setCategoryLoading(false);
    }).catch(()=>{if(!controller.signal.aborted){setCategoryLoading(false);setCategoryError(true);}});
    return()=>controller.abort();
  },[live,categoryRetry]);

  const categories=useMemo(()=>{
    const map=new Map<string,PickerCategory>();
    stockGallery.forEach((category,index)=>{
      const key=slugFor(category);map.set(key,{key,name:category.name,sort:(index+1)*10,images:category.images,live:live&&Boolean(category.slug)});
    });
    if(live) for(const category of remote){
      const original=map.get(category.slug);
      const name=category.labels[locale] || category.labels.en || category.labels.ja;
      map.set(category.slug,{key:category.slug,name,sort:category.sort_order,images:original?.images??[],live:true});
    }
    return [...map.values()].sort((a,b)=>a.sort-b.sort || a.key.localeCompare(b.key));
  },[stockGallery,remote,locale,live]);
  const current=categories.find(c=>c.key===selected)??categories[0];
  const activeKey=current?.key??"";
  const canLoad=current?.live??false;
  useEffect(()=>{
    if(!canLoad||!activeKey)return;
    const controller=new AbortController();
    setState(previous=>({category:activeKey,assets:page>1&&previous?.category===activeKey?previous.assets:[],nextPage:null,loading:true,error:false}));
    void getJson(API+"?category="+encodeURIComponent(activeKey)+"&page="+page,controller.signal).then((body:PublicGalleryPage)=>{
      if(controller.signal.aborted)return;
      if(!Array.isArray(body?.assets)||!body.assets.every(isAsset)||(body.nextPage!==null&&body.nextPage!==page+1))throw new Error("Invalid gallery page");
      setState(previous=>{
        const pooled=[...(page>1&&previous?.category===activeKey?previous.assets:[]),...body.assets];
        return {category:activeKey,assets:[...new Map(pooled.map(a=>[a.id,a])).values()],nextPage:body.nextPage,loading:false,error:false};
      });
    }).catch(()=>{
      if(!controller.signal.aborted)setState(previous=>({category:activeKey,assets:page>1&&previous?.category===activeKey?previous.assets:[],nextPage:null,loading:false,error:true}));
    });
    return()=>controller.abort();
  },[canLoad,activeKey,page,retry]);
  const active=state?.category===activeKey?state:null;
  const bundled=current?.images??[];
  const additional=active?.assets??[];
  return <>
    <div role="group" aria-label="ギャラリーの分類" className="mb-4 flex flex-wrap gap-2">
      {categories.map(category=><button type="button" key={category.key} aria-pressed={activeKey===category.key} onClick={()=>{if(activeKey!==category.key){setSelected(category.key);setPage(1);setState(null);}}} className={"rounded-full border px-3 py-2 text-xs "+(activeKey===category.key?"border-neutral-800 bg-neutral-800 text-white":"border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-100")}>{category.name}</button>)}
    </div>
    <div data-stock-gallery-grid className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
      {bundled.map(image=><button type="button" key={image.src} onClick={()=>onSelect(image.src)} className="overflow-hidden rounded-xl border border-neutral-200 bg-white text-left hover:border-neutral-500 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-neutral-400">
        <img src={image.src} alt="" loading="lazy" decoding="async" className="aspect-[2/1] w-full bg-neutral-50 object-contain"/>
        <span className="block px-2 py-2 text-xs text-neutral-700">{image.title}</span>
      </button>)}
      {additional.map(image=><article key={image.id} className="min-w-0 overflow-hidden rounded-xl border border-neutral-200 bg-white">
        <button type="button" onClick={()=>onSelect(image.src)} className="block w-full text-left hover:bg-neutral-50 focus:outline-none focus:ring-2 focus:ring-inset focus:ring-neutral-400">
          <img src={image.thumbnail_url} alt="" loading="lazy" decoding="async" className="aspect-[2/1] w-full bg-neutral-50 object-contain"/>
          <span className="block break-words px-2 py-2 text-xs text-neutral-700">{image.title}</span>
        </button>
        <details className="border-t border-neutral-100 px-2 py-1 text-[10px] text-neutral-600"><summary className="cursor-pointer">{copy.rights}</summary><p className="break-words py-1">{image.source}</p><p className="break-words pb-1">{image.license}</p></details>
      </article>)}
    </div>
    {(categoryLoading||active?.loading)&&<p role="status" className="mt-3 text-center text-xs text-neutral-500">{copy.loading}</p>}
    {(categoryError||active?.error)&&<div role="status" className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs text-neutral-500"><span>{copy.failed}</span><button type="button" className={neutralButton} onClick={()=>{if(categoryError)setCategoryRetry(n=>n+1);if(active?.error)setRetry(n=>n+1);}}>{copy.retry}</button></div>}
    {!categoryLoading&&!categoryError&&!active?.loading&&!active?.error&&!bundled.length&&!additional.length&&<p className="py-10 text-center text-sm text-neutral-500">{copy.empty}</p>}
    {active?.nextPage!==null&&active?.nextPage!==undefined&&<div className="mt-4 text-center"><button type="button" className={neutralButton} onClick={()=>setPage(active.nextPage!)} disabled={active.loading}>{copy.more}</button></div>}
  </>;
}
