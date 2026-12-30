// src/components/parari/mvp/PanelInsertSlot.tsx
// 2026-10-30 JST
// PART: Spaced insert controls and viewport-aware upward menus
// - 文章・画像は直接表示
// - YouTube / Instagram / 音声は「メディア」へまとめる
// - お知らせ / リスト / ボタン / 開閉 / リンク / QAは「パネル」へまとめる
// - BOOK / CHAPTER / PAGE / BLANK_PAGEは「区切り」へまとめる

"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {translatePanelLabel} from "@/lib/parari/i18n/panelLabels";
import {AccessInsertControls,type BookSubscribeChoice} from "@/components/parari/workSubscriptions/AccessInsertControls";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";


export type PanelInsertTag =
  | "TEXT"
  | "BOOK"
  | "CHAPTER"
  | "PAGE"
  | "BLANK_PAGE"
  | "IMAGE"
  | "VIDEO"
  | "YOUTUBE"
  | "INSTAGRAM"
  | "AUDIO"
  | "VIDEO_MIXER"
  | "LECTURE"
  | "NOTICE"
  | "ARTICLE"
  | "COVER"
  | "TOC"
  | "SUBSCRIBE"
  | "TABLE"
  | "FORTUNE"
  | "GAME"
  | "SIMULATOR"
  | "MARKDOWN"
  | "LIST"
  | "BUTTON"
  | "ACCORDION"
  | "LINKS"
  | "MENU"
  | "ETTEXT"
  | "QA"
  | "TEST"
  | "CAROUSEL"
  | "FORM"
  | "APPLICATION"
  | "CALENDAR"
  | "MEMBERSHIP"
  | "GATEWAY";

export type PanelInsertItem = {
  tag: PanelInsertTag;
  label: string;
};

type PanelInsertSlotProps = {
  items: PanelInsertItem[];
  structureItems?: PanelInsertItem[];
  onSelect: (tag: PanelInsertTag) => void;
  // One authoring entrance; ordinary and BOOK enrollment keep their SSOT tags.
  onAccessButton?: (url:string,label:string)=>void;
  onBookSubscribe?: BookSubscribeChoice;
  placement?: "leading" | "between";
  quiet?: boolean;
  boundary?: boolean;
};

type InsertMenuName =
  | "media"
  | "panel"
  | "operation"
  | "structure"
  | "access"
  | null;

const DIRECT_TAGS: PanelInsertTag[] = ["TEXT", "IMAGE"];

const MEDIA_TAGS: PanelInsertTag[] = [
  "VIDEO",
  "YOUTUBE",
  "INSTAGRAM",
  "AUDIO",
  "VIDEO_MIXER",
  "LECTURE",
];

const PANEL_TAGS: PanelInsertTag[] = [
  "NOTICE",
  "LIST",
  "TABLE",
  "ARTICLE",
  "COVER",
  "TOC",
  "FORTUNE",
  "GAME",
  "SIMULATOR",
  "MARKDOWN",
  "BUTTON",
  "ACCORDION",
  "LINKS",
  "MENU",
  "ETTEXT",
  "QA",
  "TEST",
  "CAROUSEL",
];

const OPERATION_TAGS: PanelInsertTag[] = [
  "FORM",
  "APPLICATION",
  "CALENDAR",
  "MEMBERSHIP",
  "GATEWAY",
];

export function PanelInsertSlot({
  items,
  structureItems = [],
  onSelect,
  onAccessButton,
  onBookSubscribe,
  placement = "between",
  quiet = false,
  boundary = false,
}: PanelInsertSlotProps) {
  const {t,locale}=usePreferredUiLocale("ja");
  const [open, setOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<InsertMenuName>(null);

  const directItems = items.filter((item) =>
    DIRECT_TAGS.includes(item.tag),
  );

  const mediaItems = items.filter((item) =>
    MEDIA_TAGS.includes(item.tag),
  );

  const panelItems = items.filter((item) =>
    PANEL_TAGS.includes(item.tag),
  );
    
    const operationItems = items.filter((item) =>
      OPERATION_TAGS.includes(item.tag),
    );

  const closeAll = () => {
    setOpen(false);
    setOpenMenu(null);
  };

  const selectItem = (tag: PanelInsertTag) => {
    closeAll();
    onSelect(tag);
  };

  const selectAccess=onAccessButton?(url:string,label:string)=>{closeAll();onAccessButton(url,label);}:undefined;

  const selectBook=onBookSubscribe?(bookId:string|null,label:string)=>{closeAll();onBookSubscribe(bookId,label);}:undefined;
  const toggleMenu = (menu: Exclude<InsertMenuName, null>) => {
    setOpenMenu((current) => (current === menu ? null : menu));
  };

  // The expanded focus surface has no insertion spacer. The target floats over the bottom edge.
  if(quiet&&boundary)return <div data-focus-insert-boundary className={"absolute inset-x-0 bottom-0 h-0 "+(open?"z-40":"z-20")} onKeyDown={event=>{if(event.key==="Escape")closeAll();}}>
    <button type="button" onClick={()=>setOpen(v=>!v)} className={"group absolute inset-x-0 top-0 flex h-4 -translate-y-1/2 items-center justify-center text-neutral-600 focus-visible:outline-none "+(open?"z-40":"z-20")} aria-expanded={open} aria-label={t("editor.addPanel")} title={t("editor.insertHere")}>
      <span className={"grid h-6 w-7 place-items-center rounded border border-neutral-200 bg-white text-sm leading-none shadow-sm transition-opacity "+(open?"opacity-100":"opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 [@media(pointer:coarse)]:opacity-100")}>+</span>
    </button>
    {open&&<QuietInsertMenu items={items} structureItems={structureItems} onSelect={selectItem} onAccessButton={selectAccess} onBookSubscribe={selectBook} onClose={closeAll}/>}
  </div>;

  if(quiet)return <div className="relative inline-flex shrink-0 items-center" onKeyDown={event=>{if(event.key==="Escape")closeAll();}}>
    <button type="button" onClick={()=>setOpen(v=>!v)} className="group grid min-h-9 min-w-7 place-items-center rounded text-neutral-400 hover:text-neutral-700 focus-visible:outline focus-visible:outline-neutral-400" aria-expanded={open} aria-label={t("editor.addPanel")} title={t("editor.insertHere")}>
      <span className={open?"hidden":"group-hover:hidden group-focus-visible:hidden"}>·</span><span className={open?"":"hidden group-hover:inline group-focus-visible:inline"}>+</span>
    </button>
    {open&&<QuietInsertMenu items={items} structureItems={structureItems} onSelect={selectItem} onAccessButton={selectAccess} onBookSubscribe={selectBook} onClose={closeAll}/>}
  </div>;

  return (
    <div
      className={
        open
          ? "relative z-30 flex min-h-12 items-center justify-center py-2"
          : placement === "leading"
            ? "relative z-10 flex h-10 items-center justify-center"
            : "relative z-10 h-3"
      }
    >
      <div
        className={[
          "flex w-full items-center justify-center",
          open
            ? "rounded-2xl bg-sky-50 py-1 shadow-sm"
            : "h-8",
          !open && placement === "between" ? "pointer-events-none" : "",
        ].join(" ")}
      >
        {!open ? (
          <button
            type="button"
            onClick={() => setOpen(true)}
            className={[
              "grid h-6 w-6 place-items-center rounded-full border border-sky-200 bg-sky-50",
              "text-sm leading-none text-sky-600 shadow-sm transition",
              "hover:border-sky-400 hover:bg-sky-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-sky-500",
              placement === "between" ? "pointer-events-auto absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2" : "",
            ].filter(Boolean).join(" ")}
            aria-label={t("editor.addPanel")}
            title={t("editor.insertHere")}
          >
            ＋
          </button>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-1 px-2">
            <button
              type="button"
              onClick={closeAll}
              className="mr-1 grid h-5 w-5 place-items-center rounded-full text-[10px] text-neutral-300 hover:bg-white hover:text-neutral-500"
              aria-label={t("common.close")}
            >
              ×
            </button>

            {directItems.map((item) => (
              <button
                key={item.tag}
                type="button"
                onClick={() => selectItem(item.tag)}
                className="rounded-full border border-neutral-200 bg-white px-2 py-1 text-[10px] font-semibold text-neutral-500 shadow-sm hover:bg-neutral-100 hover:text-neutral-800"
              >
                {translatePanelLabel(locale,item.label)}
              </button>
            ))}

            {mediaItems.length > 0 ? (
              <InsertDropdown
                label={t("editor.media")}
                open={openMenu === "media"}
                items={mediaItems}
                onToggle={() => toggleMenu("media")}
                onSelect={selectItem}
              />
            ) : null}

            {panelItems.length > 0 ? (
              <InsertDropdown
                label={t("editor.panels")}
                open={openMenu === "panel"}
                items={panelItems}
                onToggle={() => toggleMenu("panel")}
                onSelect={selectItem}
              />
            ) : null}

             {operationItems.length > 0 ? (
               <InsertDropdown
                 label={t("editor.operations")}
                 open={openMenu === "operation"}
                 items={operationItems}
                 onToggle={() => toggleMenu("operation")}
                 onSelect={selectItem}
               />
             ) : null}
             
            {(selectAccess||selectBook)&&<button type="button" className="rounded-full border border-neutral-300 bg-white px-2 py-1 text-[10px] font-semibold text-neutral-600 hover:bg-neutral-100" aria-expanded={openMenu==="access"} onClick={()=>toggleMenu("access")}>{accessButtonCopy[locale].choose}</button>}
            {openMenu==="access"&&(selectAccess||selectBook)&&<div className="w-full max-w-sm rounded-lg border border-neutral-200 bg-white p-2" onKeyDown={event=>{if(event.key==="Escape")closeAll();}}><AccessInsertControls locale={locale} onChoose={selectAccess} onBookChoose={selectBook}/></div>}
            {structureItems.length > 0 ? (
              <InsertDropdown
                label={t("editor.structure")}
                open={openMenu === "structure"}
                items={structureItems}
                onToggle={() => toggleMenu("structure")}
                onSelect={selectItem}
              />
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}

type InsertDropdownProps = {
  label: string;
  open: boolean;
  items: PanelInsertItem[];
  onToggle: () => void;
  onSelect: (tag: PanelInsertTag) => void;
};

function InsertDropdown({
  label,
  open,
  items,
  onToggle,
  onSelect,
}: InsertDropdownProps) {
  const {locale}=usePreferredUiLocale("ja");
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ left: 0, top: 0, maxHeight: 0, ready: false });

  useLayoutEffect(() => {
    if (!open) return;
    const update = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (!trigger || !menu) return;
      const rect = trigger.getBoundingClientRect();
      const viewport = window.visualViewport;
      const topEdge = (viewport?.offsetTop ?? 0) + 8;
      const leftEdge = (viewport?.offsetLeft ?? 0) + 8;
      const rightEdge = leftEdge + (viewport?.width ?? window.innerWidth) - 16;
      const bottomEdge = topEdge + (viewport?.height ?? window.innerHeight) - 16;
      const above = Math.max(0, rect.top - topEdge - 6);
      const below = Math.max(0, bottomEdge - rect.bottom - 6);
      const height = menu.scrollHeight;
      // Prefer above; near the top use the side with enough room.
      const upwards = above >= Math.min(height, 160) || above >= below;
      const maxHeight = upwards ? above : below;
      const top = upwards ? rect.top - 6 - Math.min(height, maxHeight) : rect.bottom + 6;
      const left = Math.max(leftEdge, Math.min(rect.left + rect.width / 2 - menu.offsetWidth / 2, rightEdge - menu.offsetWidth));
      setPosition({ left, top: Math.max(topEdge, top), maxHeight, ready: true });
    };
    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    window.visualViewport?.addEventListener("resize", update);
    window.visualViewport?.addEventListener("scroll", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
      window.visualViewport?.removeEventListener("resize", update);
      window.visualViewport?.removeEventListener("scroll", update);
    };
  }, [open]);

  return (
    <div className="relative">
      <button
        ref={triggerRef}
        type="button"
        onClick={onToggle}
        className={[
          "rounded-full border px-2 py-1 text-[10px] font-semibold shadow-sm",
          open
            ? "border-neutral-400 bg-neutral-800 text-white"
            : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-100",
        ].join(" ")}
        aria-expanded={open}
      >
        {label} ▴
      </button>

      {open ? createPortal(
        <div
          ref={menuRef}
          style={{ left: position.left, top: position.top, maxHeight: position.maxHeight, visibility: position.ready ? "visible" : "hidden" }}
          className="fixed z-[100] min-w-32 max-w-[calc(100vw-16px)] overflow-y-auto overscroll-contain rounded-xl border border-sky-200 bg-white p-1 shadow-lg"
          onKeyDown={(event) => { if (event.key === "Escape") { onToggle(); triggerRef.current?.focus(); } }}
        >
          {items.map((item) => (
            <button
              key={item.tag}
              type="button"
              onClick={() => onSelect(item.tag)}
              className="block w-full rounded-lg px-3 py-2 text-left text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            >
              {translatePanelLabel(locale,item.label)}
            </button>
          ))}
        </div>,
        document.body,
      ) : null}
    </div>
  );
}

function QuietInsertMenu({items,structureItems,onSelect,onAccessButton,onBookSubscribe,onClose}:{items:PanelInsertItem[];structureItems:PanelInsertItem[];onSelect:(tag:PanelInsertTag)=>void;onAccessButton?:(url:string,label:string)=>void;onBookSubscribe?:BookSubscribeChoice;onClose:()=>void}){
 const {t,locale}=usePreferredUiLocale("ja");
 const ref=useRef<HTMLDivElement>(null);
 const [category,setCategory]=useState<string|null>(null);
 const groups=[
  {key:"media",label:t("editor.media"),items:items.filter(item=>MEDIA_TAGS.includes(item.tag))},
  {key:"panels",label:t("editor.panels"),items:items.filter(item=>PANEL_TAGS.includes(item.tag))},
  {key:"operations",label:t("editor.operations"),items:items.filter(item=>OPERATION_TAGS.includes(item.tag))},
  {key:"structure",label:t("editor.structure"),items:structureItems},
 ].filter(group=>group.items.length>0);
 const direct=items.filter(item=>item.tag!=="SUBSCRIBE"&&!groups.some(group=>group.key!=="structure"&&group.items.some(groupItem=>groupItem.tag===item.tag)));
 const [position,setPosition]=useState({left:8,top:8,maxHeight:240,ready:false});
 useLayoutEffect(()=>{
  const trigger=ref.current?.parentElement;
  if(!trigger)return;
  const update=()=>{const rect=trigger.getBoundingClientRect(),w=window.innerWidth,h=window.innerHeight;const below=h-rect.bottom-8,above=rect.top-8;const height=Math.max(40,Math.min(320,Math.max(below,above)));setPosition({left:Math.max(8,Math.min(rect.left,w-232)),top:below>=Math.min(220,height)||below>=above?rect.bottom+4:Math.max(8,rect.top-height-4),maxHeight:height,ready:true});};
  const dismiss=(e:PointerEvent)=>{if(e.target instanceof Node&&!trigger.contains(e.target)&&!document.getElementById("quiet-insert-menu-active")?.contains(e.target))onClose();};
  update();window.addEventListener("resize",update);window.addEventListener("scroll",update,true);document.addEventListener("pointerdown",dismiss);
  return()=>{window.removeEventListener("resize",update);window.removeEventListener("scroll",update,true);document.removeEventListener("pointerdown",dismiss);};
 },[onClose]);
 return <div ref={ref} className="absolute h-0 w-0">{position.ready&&createPortal(<div id="quiet-insert-menu-active" role="group" aria-label={t("editor.addPanel")} style={{left:position.left,top:position.top,maxHeight:position.maxHeight}} className="fixed z-[100] w-56 max-w-[calc(100vw-16px)] overflow-y-auto border-y border-neutral-200 bg-white p-1 shadow-sm" onKeyDown={event=>{if(event.key==="Escape")onClose();}}>
 <button type="button" className="block w-full px-3 py-1 text-right text-xs text-neutral-400" onClick={onClose}>{t("common.close")} ×</button>
 {direct.map(item=><button key={item.tag} type="button" className="block w-full rounded px-3 py-2 text-left text-sm text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800" onClick={()=>onSelect(item.tag)}>{translatePanelLabel(locale,item.label)}</button>)}
 {(onAccessButton||onBookSubscribe)&&<div className="border-t border-neutral-100"><button type="button" className="flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800" aria-expanded={category==="access"} onClick={()=>setCategory(v=>v==="access"?null:"access")}>{accessButtonCopy[locale].choose}<span aria-hidden="true">{category==="access"?"▾":"▸"}</span></button>{category==="access"&&<div className="p-2"><AccessInsertControls locale={locale} onChoose={onAccessButton} onBookChoose={onBookSubscribe}/></div>}</div>}
 {groups.map(group=><div key={group.key} className="border-t border-neutral-100"><button type="button" aria-expanded={category===group.key} className="flex w-full items-center justify-between rounded px-3 py-2 text-left text-sm text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800" onClick={()=>setCategory(v=>v===group.key?null:group.key)}>{group.label}<span aria-hidden="true">{category===group.key?"▾":"▸"}</span></button>{category===group.key&&<div className="ml-3 border-l border-neutral-200">{group.items.map(item=><button key={item.tag} type="button" className="block w-full rounded px-3 py-2 text-left text-sm text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800" onClick={()=>onSelect(item.tag)}>{translatePanelLabel(locale,item.label)}</button>)}</div>}</div>)}</div>,ref.current?.closest("dialog") ?? document.body)}</div>;
}
