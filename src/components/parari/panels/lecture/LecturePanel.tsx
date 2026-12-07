"use client";
import {useEffect,useRef,useState,lazy,Suspense} from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {PanelEditorProps,PanelRendererProps} from "../panelDefinitionTypes";
import {serializeLecture,isLectureProjectId,type LectureSettings} from "@/lib/parari/lecture/lectureSsot";
import {supabase} from "@/lib/supabaseClient";
import {getEffectivePlan} from "@/lib/billing/plan";
const PersonalViewer=lazy(()=>import("./PersonalLectureViewer"));
const Workspace=lazy(()=>import("@/app/lecture-extractor/LectureWorkspace"));
const button="rounded-lg border px-3 py-2 text-sm font-semibold";
type Access={status:"loading"|"error"|"guest"}|{status:"ready";limit:number|null;ownerId:string};
export function LectureRenderer({data}:PanelRendererProps<(LectureSettings & {privateOwnerId?:string})|null>){
 const {t}=usePreferredUiLocale("ja");
 if(typeof data?.privateOwnerId==="string"&&isLectureProjectId(data.projectId))return <Suspense fallback={<p>{t("lecture.panel.loading")}</p>}><PersonalViewer key={data.privateOwnerId+"/"+data.projectId} ownerId={data.privateOwnerId} projectId={data.projectId}/></Suspense>;
 return <div className="rounded-lg border p-4 text-sm text-neutral-600"><strong>LECTURE</strong><p className="mt-1">{t("lecture.panel.private")}</p></div>;
}
export function LecturePanelEditor({data,block,onChangeRaw}:PanelEditorProps<LectureSettings|null>){
 const {t}=usePreferredUiLocale("ja");
 const [access,setAccess]=useState<Access>({status:"loading"}),[retry,setRetry]=useState(0),[reset,setReset]=useState(0);
 const current=useRef({data,onChangeRaw});current.current={data,onChangeRaw};
 useEffect(()=>{
  if(!onChangeRaw)return;
  let live=true;setAccess({status:"loading"});
  async function check(){
   try{
    const {data:{session}}=await supabase.auth.getSession();
    if(!session){if(live)setAccess({status:"guest"});return;}
    const {data:{user},error}=await supabase.auth.getUser();
    if(error||!user||user.id!==session.user.id)throw Error("Unable to verify membership.");
    const [profile,billing]=await Promise.all([supabase.from("profiles").select("is_monitor").eq("user_id",user.id).maybeSingle(),supabase.from("user_billing").select("plan,billing_status").eq("user_id",user.id).maybeSingle()]);
    if(profile.error||billing.error)throw Error("Unable to verify membership.");
    if(live)setAccess({status:"ready",ownerId:user.id,limit:profile.data?.is_monitor===true||getEffectivePlan(billing.data)!=="free"?null:1});
   }catch{if(live)setAccess({status:"error"});}
  }
  void check();return()=>{live=false;};
 },[Boolean(onChangeRaw),retry]);
 function bind(id:string){
  const p=current.current;if(!p.data||p.data.projectId===id)return;
  p.onChangeRaw?.(serializeLecture({version:1,projectId:id}));
 }
 function unbind(id:string){
  const p=current.current;if(p.data?.projectId===id)p.onChangeRaw?.(serializeLecture({version:1,projectId:null}));
 }
 if(!data)return <p role="alert">{t("lecture.panel.invalid")}</p>;
 if(!onChangeRaw)return <LectureRenderer block={block} data={data}/>;
 if(access.status!=="ready")return <section className="rounded-lg border p-3 text-sm"><strong>LECTURE</strong><p className="mt-2">{access.status==="loading"?t("lecture.panel.checking"):access.status==="guest"?t("lecture.panel.signIn"):t("lecture.panel.error")}</p>{access.status!=="loading"&&<button type="button" className={button+" mt-2"} onClick={()=>setRetry(n=>n+1)}>{t("lecture.panel.retry")}</button>}</section>;
 return <section className="w-full space-y-2">
  {data.projectId&&<button type="button" className={button} onClick={()=>{if(window.confirm(t("lecture.panel.detach"))){unbind(data.projectId!);setReset(n=>n+1);}}}>{t("lecture.panel.change")}</button>}
  <Suspense fallback={<p>{t("lecture.panel.loading")}</p>}><Workspace key={access.ownerId+"/"+reset} boundProjectId={data.projectId??undefined} embedded ownerId={access.ownerId} limit={access.limit} onProjectSaved={bind} onProjectRemoved={unbind}/></Suspense>
 </section>;
}
