"use client";
import {useEffect,useState} from "react";
import {setUiLanguage} from "@/components/parari/settings/UiLanguage";
import MyWorksList from "@/components/parari/works/MyWorksList";
import VideoOfflineWorkspace from "@/components/parari/panels/videoMixer/VideoOfflineWorkspace";
import VideoLocalView from "@/components/parari/panels/videoMixer/VideoLocalView";
export default function MyVideoPage(){
 const [mode,setMode]=useState<{kind:"list"|"offline"|"view";id?:string}|null>(null);
 useEffect(()=>{const p=new URLSearchParams(location.search),id=p.get("view"),lang=p.get("lang");if(lang==="ja"||lang==="en")setUiLanguage(lang);setMode(id?{kind:"view",id}:!navigator.onLine||p.get("offline")==="1"?{kind:"offline"}:{kind:"list"});},[]);
 return <><span hidden data-video-workspace-shell="v2">PARARI · PREVIEW · My VIDEO</span>{mode?.kind==="offline"?<VideoOfflineWorkspace/>:mode?.kind==="view"&&mode.id?<VideoLocalView workId={mode.id}/>:mode?.kind==="list"?<MyWorksList videoOnly/>:<main className="min-h-screen bg-neutral-100" aria-busy="true"/>}</>;
}
