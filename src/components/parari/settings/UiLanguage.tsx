"use client";
import { useSyncExternalStore,useEffect } from "react";
export type UiLanguage="ja"|"en";
const KEY="parari:ui-language",EVENT="parari-ui-language-changed";
function snapshot():UiLanguage{try{const saved=localStorage.getItem(KEY);if(saved==="ja"||saved==="en")return saved;return navigator.language.toLowerCase().startsWith("ja")?"ja":"en"}catch{return "ja"}}
function subscribe(fn:()=>void){window.addEventListener(EVENT,fn);window.addEventListener("storage",fn);return()=>{window.removeEventListener(EVENT,fn);window.removeEventListener("storage",fn)}}
export function setUiLanguage(language:UiLanguage){try{localStorage.setItem(KEY,language)}catch{}window.dispatchEvent(new Event(EVENT));}
export function useUiLanguage(){const language=useSyncExternalStore(subscribe,snapshot,()=>"ja" as UiLanguage);return {language,t:(ja:string,en:string)=>language==="en"?en:ja,setLanguage:setUiLanguage};}
export function UiLanguageDocument(){const {language}=useUiLanguage();useEffect(()=>{document.documentElement.lang=language},[language]);return null;}
export function UiLanguageSwitch(){const {language,setLanguage}=useUiLanguage();return <div role="group" aria-label="Language / 表示言語" className="inline-flex rounded-full border border-neutral-300 bg-white p-0.5 text-xs text-neutral-800">{(["ja","en"] as const).map(l=><button key={l} type="button" aria-pressed={language===l} onClick={()=>setLanguage(l)} className={"rounded-full px-3 py-1.5 font-semibold "+(language===l?"bg-neutral-900 text-white":"hover:bg-neutral-100")}>{l==="ja"?"日本語":"English"}</button>)}</div>;}
