"use client";
// src/app/my/photo-diary/page.tsx
// 2026-12-23 JST — PART: photo-first creation using the existing PAGE and BOOK editor.
import { useEffect,useMemo,useRef,useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import { captureMetadata,groupPhotos,normalizeLocalCapture,PHOTO_MAX_COUNT,PHOTO_MAX_BYTES } from "@/lib/parari/photoDiary/metadata";
import { photoDiaryEnabled } from "@/lib/parari/photoDiary/assets";
import { prepareDiaryJpeg,uploadDiaryPhoto,photoDiaryOwner,checkDiaryLimits,createDiaryWorks,appendDiaryWorks,listDiaryTargets,loadDiaryDestination,existingDiaryAssets,jpegIdentity,appendRequestId,type DiaryTarget,type DiaryDestination,type DiaryPageJob } from "@/lib/parari/photoDiary/client";

import { suggestDiaryPage } from "@/lib/parari/photoDiary/appendPolicy";
import { effectivePhotoPlace,formatGeoCandidate,loadGeoIndex,nearestGeoCandidate,unifiedPhotoPlace } from "@/lib/parari/photoDiary/geoIndex";

type PickedPhoto={id:string;jpeg:File;preview:string;capturedAt:string|null;hasGps:boolean;fingerprint:string;latitude:number|null;longitude:number|null;suggestedPlace?:string|null;manualPlace?:string};
type FrozenPhoto={id:string;jpeg:File;caption:string};
type FrozenJob={owner:string;title:string;groups:{requestId:string;title:string;photos:FrozenPhoto[];destinationPageId?:string}[];bookRequestId:string|null;targetId:string|null;urls:Map<string,string>};

export default function PhotoDiaryPage(){
  const {t,locale}=usePreferredUiLocale("ja"),router=useRouter();
  const [photos,setPhotos]=useState<PickedPhoto[]>([]),[busy,setBusy]=useState(false),[saving,setSaving]=useState(false);
  const [frozen,setFrozen]=useState(false),[title,setTitle]=useState(""),[place,setPlace]=useState(""),[single,setSingle]=useState(false),[includeTime,setIncludeTime]=useState(false);
  const [includeSuggestions,setIncludeSuggestions]=useState(false),[locating,setLocating]=useState(false),[locationError,setLocationError]=useState(false);
  const [targets,setTargets]=useState<DiaryTarget[]>([]),[targetsLoading,setTargetsLoading]=useState(true);
  const [targetId,setTargetId]=useState(""),[destination,setDestination]=useState<DiaryDestination|null>(null),[destinationLoading,setDestinationLoading]=useState(false),[destinationError,setDestinationError]=useState(false);
  const [selections,setSelections]=useState<Record<string,string>>({});
  const [complete,setComplete]=useState<{id:string;kind:"page"|"book";skipped:number}|null>(null);
  const [message,setMessage]=useState(""),[processed,setProcessed]=useState(0),[created,setCreated]=useState(0),[errors,setErrors]=useState(0);
  const inputRef=useRef<HTMLInputElement>(null),lock=useRef(false),alive=useRef(true),urls=useRef(new Set<string>()),current=useRef<PickedPhoto[]>([]),job=useRef<FrozenJob|null>(null);
  useEffect(()=>{alive.current=true;return()=>{alive.current=false;for(const url of urls.current)URL.revokeObjectURL(url);urls.current.clear();};},[]);
  useEffect(()=>{
    if(!photoDiaryEnabled()){setTargetsLoading(false);return;}
    let active=true;
    void listDiaryTargets().then(list=>{if(active)setTargets(list);}).catch(()=>{}).finally(()=>{if(active)setTargetsLoading(false);});
    return()=>{active=false;};
  },[]);
  useEffect(()=>{
    let active=true;
    setDestination(null);setDestinationError(false);setSelections({});
    if(!targetId){setDestinationLoading(false);return;}
    setDestinationLoading(true);
    void photoDiaryOwner().then(owner=>loadDiaryDestination(owner,targetId)).then(dest=>{if(active)setDestination(dest);}).catch(()=>{if(active)setDestinationError(true);}).finally(()=>{if(active)setDestinationLoading(false);});
    return()=>{active=false;};
  },[targetId]);
  const groups=useMemo(()=>groupPhotos(photos,destination?.target.kind==="page"||(!targetId&&single)),[photos,single,targetId,destination]);
  const groupPage=(day:string|null)=>selections[day??"undated"]??suggestDiaryPage(day,destination?.pages??[]);
  function openEditor(result:{id:string;kind:"page"|"book"}){router.push(result.kind==="book"?"/editor/book/"+encodeURIComponent(result.id):"/writing/"+encodeURIComponent(result.id));}
  const firstDay=groups.find(g=>g.day)?.day;
  const photoPlace=(p:PickedPhoto)=>effectivePhotoPlace(p.manualPlace,place,p.suggestedPlace,includeSuggestions);
  const fallbackTitle=[t("photoDiary.defaultTitle"),firstDay,unifiedPhotoPlace(photos.map(photoPlace))].filter(Boolean).join(" ");
  const effectiveTitle=title.trim()||fallbackTitle;
  async function addFiles(files:File[]){
    if(lock.current||frozen)return;
    lock.current=true;setBusy(true);setMessage("");setErrors(0);
    let bad=0;
    try{
      const next=[...current.current],known=new Set(next.map(p=>p.fingerprint));
      for(const file of files){
        if(!alive.current)break;
        if(next.length>=PHOTO_MAX_COUNT){bad++;continue;}
        if(file.size<=0||file.size>PHOTO_MAX_BYTES){bad++;continue;}
        try{
          const bytes=await file.arrayBuffer();
          const hash=await crypto.subtle.digest("SHA-256",bytes);
          const fingerprint=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
          if(known.has(fingerprint))continue;
          const metadata=await captureMetadata(file);
          const jpeg=await prepareDiaryJpeg(file);
          const imageId=await jpegIdentity(jpeg);
          if(!alive.current)break;
          if(next.some(p=>p.id===imageId)){known.add(fingerprint);continue;}
          const preview=URL.createObjectURL(jpeg);
          urls.current.add(preview);known.add(fingerprint);
          next.push({id:imageId,jpeg,preview,capturedAt:metadata.capturedAt,hasGps:metadata.latitude!==null&&metadata.longitude!==null,latitude:metadata.latitude,longitude:metadata.longitude,fingerprint});
          current.current=[...next];setPhotos([...next]);
        }catch{bad++;}
      }
      if(alive.current)setErrors(bad);
    }finally{lock.current=false;if(alive.current)setBusy(false);}
  }
  function remove(id:string){
    if(lock.current||frozen)return;
    const p=current.current.find(x=>x.id===id);
    if(p){URL.revokeObjectURL(p.preview);urls.current.delete(p.preview);}
    const next=current.current.filter(x=>x.id!==id);current.current=next;setPhotos(next);
  }
  function changeTime(id:string,value:string){
    if(lock.current||frozen)return;
    const next=current.current.map(p=>p.id===id?{...p,capturedAt:normalizeLocalCapture(value)}:p);
    current.current=next;setPhotos(next);
  }
  function changePlace(id:string,value:string|undefined){
    if(lock.current||frozen)return;
    const next=current.current.map(p=>p.id===id?{...p,manualPlace:value}:p);
    current.current=next;setPhotos(next);
  }
  async function suggestPlaces(){
    if(lock.current||frozen||!current.current.some(p=>p.hasGps))return;
    lock.current=true;setLocating(true);setLocationError(false);
    try{
      // One global, public, versioned city snapshot; no photo coordinates
      // are sent to PARARI or a third party during location lookup.
      const index=await loadGeoIndex();
      if(!alive.current)return;
      const next=current.current.map(p=>{
        if(!p.hasGps)return p;
        const found=nearestGeoCandidate(index,p.latitude,p.longitude);
        return {...p,suggestedPlace:found?formatGeoCandidate(found,locale):null};
      });
      current.current=next;setPhotos(next);setIncludeSuggestions(true);
    }catch{if(alive.current)setLocationError(true);}
    finally{lock.current=false;if(alive.current)setLocating(false);}
  }
  async function save(){
    if(lock.current||busy||!photos.length||complete||targetId&&(!destination||destination.target.id!==targetId||destinationLoading||destinationError))return;
    lock.current=true;setSaving(true);setMessage("");
    try{
      if(!job.current){
        const owner=await photoDiaryOwner();
        const isBook=targetId?destination?.target.kind==="book":groups.length>1;
        const dest=targetId?await loadDiaryDestination(owner,targetId):null;
        if(!dest)await checkDiaryLimits(owner,groups.length,isBook);
        const selectedGroups=await Promise.all(groups.map(async g=>{
          const destinationPageId=dest?.target.kind==="book"?groupPage(g.day):undefined;
          if(destinationPageId&&!dest?.pages.some(page=>page.id===destinationPageId))throw new Error("PAGE changed");
          // Freeze ONLY the chosen caption and compressed JPEG. Raw GPS,
          // candidate distance and original metadata are not part of the job.
          const selected=g.photos.map(p=>({id:p.id,jpeg:p.jpeg,caption:[photoPlace(p),includeTime&&p.capturedAt?p.capturedAt.replace("T"," ").slice(0,16):""].filter(Boolean).join(" · ")}));
          return {requestId:targetId?await appendRequestId(targetId,g.day,g.photos.map(p=>p.id)):crypto.randomUUID(),title:isBook?[g.day??t("photoDiary.unknownDate"),unifiedPhotoPlace(g.photos.map(photoPlace))].filter(Boolean).join(" "):effectiveTitle,photos:selected,destinationPageId};
        }));
        const known=dest?await existingDiaryAssets(owner,dest.refs,photos.map(p=>p.id)):new Map<string,string>();
        job.current={owner,title:effectiveTitle,groups:selectedGroups,bookRequestId:!targetId&&isBook?crypto.randomUUID():null,targetId:targetId||null,urls:known};
        setFrozen(true);
      }
      const batch=job.current;
      const pages:DiaryPageJob[]=[];
      let done=0;
      for(const group of batch.groups){
        const items=[];
        for(const photo of group.photos){
          let url=batch.urls.get(photo.id);
          if(!url){url=await uploadDiaryPhoto(batch.owner,photo.id,photo.jpeg);batch.urls.set(photo.id,url);}
          if(!alive.current)return;
          setProcessed(++done);
          items.push({url,caption:photo.caption});
        }
        pages.push({requestId:group.requestId,title:group.title,photos:items,destinationPageId:group.destinationPageId});
      }
      const progress=(n:number)=>{if(alive.current)setCreated(n);};
      if(batch.targetId){
        const result=await appendDiaryWorks(batch.owner,batch.targetId,pages,progress);
        if(alive.current){if(result.skipped)setComplete(result);else openEditor(result);}
      }else{
        const result=await createDiaryWorks(batch.owner,batch.bookRequestId,batch.title,pages,progress);
        if(alive.current)openEditor(result);
      }
    }catch{
      if(alive.current)setMessage(job.current?t("photoDiary.saveFailed"):t("photoDiary.preflightFailed"));
    }finally{lock.current=false;if(alive.current)setSaving(false);}
  }
  const disabled=busy||saving||frozen||locating;
  const anyGps=photos.some(p=>p.hasGps),anyLookedUp=photos.some(p=>p.suggestedPlace!==undefined);
  return <main lang={locale} className="min-h-screen bg-neutral-100 px-4 py-6 sm:py-8">
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex items-center justify-between gap-3">
        <Link href="/editor/new" className="text-sm text-neutral-600 underline">← {t("create.title")}</Link>
        <PublicLocaleSelect locale={locale} inPlace disabled={disabled}/>
      </div>
      <section className="space-y-5 rounded-3xl bg-white p-4 shadow-sm sm:p-6">
        <div><h1 className="text-2xl font-bold text-neutral-950">{t("photoDiary.title")}</h1><p className="mt-2 text-sm leading-6 text-neutral-600">{t("photoDiary.description")}</p></div>
        {!photoDiaryEnabled()?<p className="text-sm text-neutral-600">{t("packages.soon")}</p>:<>
          <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif,.heic,.heif,.jpg,.jpeg,.png,.webp" multiple hidden disabled={disabled} onChange={event=>{const files=Array.from(event.currentTarget.files??[]);event.currentTarget.value="";void addFiles(files);}}/>
          <button type="button" disabled={disabled||photos.length>=PHOTO_MAX_COUNT} onClick={()=>inputRef.current?.click()} onDragOver={event=>event.preventDefault()} onDrop={event=>{event.preventDefault();if(!disabled)void addFiles(Array.from(event.dataTransfer.files));}} className="w-full rounded-2xl border-2 border-dashed border-blue-300 bg-blue-50 px-4 py-6 font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-50">{busy?t("photoDiary.preparing"):t("photoDiary.select")}</button>
          <p className="text-xs text-neutral-500">{t("photoDiary.fileLimit")}</p>
          {errors>0&&<p role="alert" className="text-sm text-amber-800">{t("photoDiary.invalidFiles")} ({errors})</p>}
          {photos.length>0&&<>
            <div className="space-y-2">
              <label className="block text-sm font-semibold text-neutral-700">{t("photoDiary.destination")}<select value={targetId} onChange={e=>setTargetId(e.target.value)} disabled={disabled||targetsLoading} className="mt-1 block w-full rounded-xl border border-neutral-300 bg-white px-3 py-2 font-normal">
                <option value="">{t("photoDiary.newWork")}</option>
                {targets.map(target=><option key={target.id} value={target.id}>{target.kind==="book"?"BOOK":"PAGE"} · {target.title}</option>)}
              </select></label>
              {targetId&&<p className="text-xs text-neutral-600">{t("photoDiary.appendHint")}</p>}
              {destinationLoading&&<p role="status" className="text-xs text-neutral-500">{t("photoDiary.loadingDraft")}</p>}
              {destinationError&&<p role="alert" className="text-sm text-red-800">{t("photoDiary.draftUnavailable")}</p>}
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              {!targetId&&<label className="text-sm font-semibold text-neutral-700">{t("photoDiary.workTitle")}<input value={title} onChange={e=>setTitle(e.target.value)} placeholder={fallbackTitle} maxLength={200} disabled={disabled} className="mt-1 block w-full rounded-xl border border-neutral-300 px-3 py-2 font-normal"/></label>}
              <label className="text-sm font-semibold text-neutral-700">{t("photoDiary.commonPlace")}<input value={place} onChange={e=>setPlace(e.target.value)} maxLength={80} disabled={disabled} className="mt-1 block w-full rounded-xl border border-neutral-300 px-3 py-2 font-normal"/></label>
            </div>
            <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-neutral-700">
              {!targetId&&<label><input type="checkbox" checked={single} disabled={disabled} onChange={e=>setSingle(e.target.checked)} className="mr-2"/>{t("photoDiary.single")}</label>}
              <label><input type="checkbox" checked={includeTime} disabled={disabled} onChange={e=>setIncludeTime(e.target.checked)} className="mr-2"/>{t("photoDiary.timeCaption")}</label>
            </div>
            {anyGps&&<div className="space-y-2 rounded-xl border border-neutral-200 p-3">
              <button type="button" disabled={disabled} onClick={()=>void suggestPlaces()} className="rounded-full border border-blue-300 bg-blue-50 px-4 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-100 disabled:opacity-50">{locating?t("photoDiary.locationLoading"):t("photoDiary.locationFind")}</button>
              <p className="text-xs leading-5 text-neutral-600">{t("photoDiary.locationHint")} <a href="https://www.geonames.org/" target="_blank" rel="noreferrer" className="underline">GeoNames</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer" className="underline">CC BY 4.0</a></p>
              {anyLookedUp&&<label className="block text-sm text-neutral-700"><input type="checkbox" checked={includeSuggestions} disabled={disabled} onChange={e=>setIncludeSuggestions(e.target.checked)} className="mr-2"/>{t("photoDiary.locationUse")}</label>}
              {locationError&&<p role="alert" className="text-sm text-amber-800">{t("photoDiary.locationFailed")}</p>}
              {locating&&<p role="status" className="text-xs text-neutral-500">{t("photoDiary.locationLoading")}</p>}
            </div>}
            <div className="space-y-5">
              {groups.map(group=><section key={group.day??"undated"} className="space-y-2">
                <div className="flex items-center justify-between"><h2 className="font-bold text-neutral-900">{(!targetId&&single)||destination?.target.kind==="page"?t("photoDiary.onePage"):group.day??t("photoDiary.unknownDate")}</h2><span className="text-xs text-neutral-500">{group.photos.length}</span></div>
                {destination?.target.kind==="book"&&<label className="block text-xs font-semibold text-neutral-700">{t("photoDiary.pageDestination")}
                  <select value={groupPage(group.day)} onChange={e=>setSelections(previous=>({...previous,[group.day??"undated"]:e.target.value}))} disabled={disabled} className="mt-1 block w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 font-normal">
                    <option value="">{t("photoDiary.newPage")}</option>
                    {destination.pages.map(page=><option key={page.id} value={page.id}>{page.title}</option>)}
                  </select>
                </label>}
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{group.photos.map(photo=><div key={photo.id} className="overflow-hidden rounded-xl border border-neutral-200">
                  <img src={photo.preview} alt="" className="aspect-square w-full object-cover"/>
                  <div className="space-y-2 p-2">
                    <label className="block text-xs text-neutral-600">{t("photoDiary.captureTime")}<input aria-label={t("photoDiary.captureTime")} type="datetime-local" value={photo.capturedAt?.slice(0,16)??""} onChange={e=>changeTime(photo.id,e.target.value)} disabled={disabled} className="mt-1 block w-full min-w-0 rounded border border-neutral-300 p-1 text-xs"/></label>
                    <p className="text-xs text-neutral-500">{photo.hasGps?t("photoDiary.gpsFound"):t("photoDiary.noGps")}</p>
                    <label className="block text-xs text-neutral-600">{t("photoDiary.photoPlace")}<input aria-label={t("photoDiary.photoPlace")} value={photo.manualPlace??(place||(includeSuggestions?photo.suggestedPlace??"":""))} onChange={e=>changePlace(photo.id,e.target.value)} maxLength={120} disabled={disabled} className="mt-1 block w-full min-w-0 rounded border border-neutral-300 p-1 text-xs"/></label>
                    {photo.suggestedPlace===null&&<p className="text-xs text-neutral-500">{t("photoDiary.locationNotFound")}</p>}
                    {photo.manualPlace!==undefined&&<button type="button" onClick={()=>changePlace(photo.id,undefined)} disabled={disabled} className="block text-xs text-blue-700 underline disabled:opacity-50">{t("photoDiary.locationReset")}</button>}
                    <button type="button" onClick={()=>remove(photo.id)} disabled={disabled} className="text-xs font-medium text-neutral-600 underline disabled:opacity-50">{t("photoDiary.remove")}</button>
                  </div>
                </div>)}</div>
              </section>)}
            </div>
            <p className="rounded-xl bg-neutral-50 p-3 text-xs leading-5 text-neutral-600">{t("photoDiary.privacy")}</p>
            <div className="space-y-2">
              {complete?<><p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900">{t("photoDiary.appendComplete")} · {t("photoDiary.duplicatesSkipped")}: {complete.skipped}</p><button type="button" onClick={()=>openEditor(complete)} className="w-full rounded-full bg-blue-700 px-4 py-3 font-bold text-white">{t("photoDiary.openWork")}</button></>:<button type="button" disabled={saving||busy||locating||!!targetId&&(!destination||destination.target.id!==targetId||destinationLoading||destinationError)} onClick={()=>void save()} className="w-full rounded-full bg-blue-700 px-4 py-3 font-bold text-white hover:bg-blue-800 disabled:opacity-50">{saving?t("photoDiary.saving"):frozen?t("photoDiary.retry"):targetId?t("photoDiary.appendPhotos"):groups.length>1?t("photoDiary.createBook"):t("photoDiary.createPage")}</button>}
              {frozen&&<p className="text-xs text-neutral-600" aria-live="polite">{t("photoDiary.uploaded")}: {processed}/{photos.length} · PAGE: {created}/{groups.length}</p>}
              {message&&<p role="alert" className="rounded-xl bg-red-50 p-3 text-sm text-red-800">{message}</p>}
            </div>
          </>}
        </>}
      </section>
    </div>
  </main>;
}
