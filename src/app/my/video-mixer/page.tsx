"use client";
import {useEffect,useState} from "react";
import {setPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {normalizeUiLocale} from "@/lib/parari/i18n/locale";
import MyWorksList from "@/components/parari/works/MyWorksList";
import VideoOfflineWorkspace from "@/components/parari/panels/videoMixer/VideoOfflineWorkspace";
import VideoLocalView from "@/components/parari/panels/videoMixer/VideoLocalView";
export default function MyVideoPage(){
 const [mode,setMode]=useState<{kind:"list"|"offline"|"view";id?:string}|null>(null);
 useEffect(()=>{const p=new URLSearchParams(location.search),id=p.get("view"),lang=normalizeUiLocale(p.get("lang"));if(lang)setPreferredUiLocale(lang);setMode(id?{kind:"view",id}:!navigator.onLine||p.get("offline")==="1"?{kind:"offline"}:{kind:"list"});},[]);
 return <><span hidden data-video-workspace-shell="v2">PARARI · PREVIEW · My LOCAL</span>{mode?.kind==="offline"?<VideoOfflineWorkspace/>:mode?.kind==="view"&&mode.id?<VideoLocalView workId={mode.id}/>:mode?.kind==="list"?<MyWorksList videoOnly/>:<main className="min-h-screen bg-neutral-100" aria-busy="true"/>}</>;
}
