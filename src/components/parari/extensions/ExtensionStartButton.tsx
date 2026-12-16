"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {translate} from "@/lib/parari/i18n/messages";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {extensionStartHref,type ExtensionId} from "@/lib/parari/extensions/setup";
export default function ExtensionStartButton({id,locale,label}:{id:ExtensionId;locale:UiLocale;label?:string}){
 const [member,setMember]=useState<boolean|null>(null);
 useEffect(()=>{let live=true;void supabase.auth.getSession().then(({data})=>{if(live)setMember(!!data.session);}).catch(()=>{if(live)setMember(false);});return()=>{live=false;};},[]);
 const target=extensionStartHref(id,locale);
 return <a href={member===false?"/login?returnTo="+encodeURIComponent(target)+"&lang="+encodeURIComponent(locale):target} className="mt-6 inline-flex rounded-xl bg-[#18332b] px-5 py-3 font-semibold text-white">{label??translate(locale,member?"common.settings":"landing.getStarted")} →</a>;
}
