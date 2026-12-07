"use client";
import {useSyncExternalStore} from "react";
import {UI_LOCALE_COOKIE,LEGACY_UI_LANGUAGE_KEY,UI_LOCALE_EVENT,resolveUiLocale,legacyUiLanguage,isUiLocale,type UiLocale} from "@/lib/parari/i18n/locale";
import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
function cookieLocale(){return window.document.cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(UI_LOCALE_COOKIE+"="))?.slice(UI_LOCALE_COOKIE.length+1);}
export function getPreferredUiLocale():UiLocale{if(typeof window==="undefined")return "ja";let cookie:string|undefined,stored:string|null=null;try{cookie=cookieLocale()}catch{}try{stored=window.localStorage.getItem(LEGACY_UI_LANGUAGE_KEY)}catch{}return resolveUiLocale(new URLSearchParams(window.location.search).get("lang"),cookie??stored,window.navigator.languages?.length?window.navigator.languages:window.navigator.language);}
function subscribe(fn:()=>void){window.addEventListener(UI_LOCALE_EVENT,fn);window.addEventListener("storage",fn);return()=>{window.removeEventListener(UI_LOCALE_EVENT,fn);window.removeEventListener("storage",fn);};}
export function setPreferredUiLocale(locale:UiLocale){
 if(!isUiLocale(locale))return;
 try{window.document.cookie=UI_LOCALE_COOKIE+"="+locale+"; Path=/; Max-Age=31536000; SameSite=Lax"+(window.location.protocol==="https:"?"; Secure":"");}catch{}
 try{window.localStorage.setItem(LEGACY_UI_LANGUAGE_KEY,legacyUiLanguage(locale));}catch{}
 window.dispatchEvent(new window.Event(UI_LOCALE_EVENT));
}
export function usePreferredUiLocale(initial:UiLocale="en"){
 const locale=useSyncExternalStore(subscribe,getPreferredUiLocale,()=>initial);
 return {locale,t:(key:MessageKey)=>translate(locale,key),setLocale:setPreferredUiLocale};
}
