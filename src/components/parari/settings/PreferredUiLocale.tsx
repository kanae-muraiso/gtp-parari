"use client";
import {useSyncExternalStore} from "react";
import {UI_LOCALE_COOKIE,LEGACY_UI_LANGUAGE_KEY,UI_LOCALE_EVENT,resolveUiLocale,legacyUiLanguage,isUiLocale,type UiLocale} from "@/lib/parari/i18n/locale";
import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
function cookieLocale(){return document.cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(UI_LOCALE_COOKIE+"="))?.slice(UI_LOCALE_COOKIE.length+1);}
function snapshot():UiLocale{try{return resolveUiLocale(new URLSearchParams(location.search).get("lang"),cookieLocale()??localStorage.getItem(LEGACY_UI_LANGUAGE_KEY),navigator.languages?.length?navigator.languages:navigator.language);}catch{return "en";}}
function subscribe(fn:()=>void){window.addEventListener(UI_LOCALE_EVENT,fn);window.addEventListener("storage",fn);return()=>{window.removeEventListener(UI_LOCALE_EVENT,fn);window.removeEventListener("storage",fn);};}
export function setPreferredUiLocale(locale:UiLocale){
 if(!isUiLocale(locale))return;
 try{document.cookie=UI_LOCALE_COOKIE+"="+locale+"; Path=/; Max-Age=31536000; SameSite=Lax"+(location.protocol==="https:"?"; Secure":"");}catch{}
 try{localStorage.setItem(LEGACY_UI_LANGUAGE_KEY,legacyUiLanguage(locale));}catch{}
 window.dispatchEvent(new Event(UI_LOCALE_EVENT));
}
export function usePreferredUiLocale(initial:UiLocale="en"){
 const locale=useSyncExternalStore(subscribe,snapshot,()=>initial);
 return {locale,t:(key:MessageKey)=>translate(locale,key),setLocale:setPreferredUiLocale};
}
