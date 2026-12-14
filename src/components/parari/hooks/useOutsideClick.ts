"use client";

import {useEffect,type RefObject} from "react";

// Listen to the completed click, not pointerdown: closing a full-width
// toolbar panel must not shift the layout before the user's click lands.
export function listenForOutsideClick(
  doc:Document,
  regions:()=>readonly (HTMLElement|null)[],
  onOutside:()=>void,
):()=>void {
  const handle=(event:MouseEvent)=>{
    const elements=regions().filter((element):element is HTMLElement=>element!==null);
    if(elements.length===0)return;
    const path=event.composedPath();
    if(elements.some(element=>path.includes(element)))return;
    onOutside();
  };
  doc.addEventListener("click",handle,true);
  return ()=>doc.removeEventListener("click",handle,true);
}

export function useOutsideClick(
  primary:RefObject<HTMLElement|null>,
  onOutside:()=>void,
  secondary?:RefObject<HTMLElement|null>,
  enabled=true,
):void {
  useEffect(()=>{
    if(!enabled)return;
    return listenForOutsideClick(document,()=>[primary.current,secondary?.current??null],onOutside);
  },[primary,secondary,enabled,onOutside]);
}
