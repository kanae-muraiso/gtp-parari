"use client";

import {resolveBackgroundColorClass,resolveBorderColorClass} from "./PanelFrame";
import { NoticePresetControls } from "../notice/NoticePresetControls";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { linksAccordionCopy } from "./linksAccordionCopy";
import { resolvePanelVisualStyle } from "@/lib/parari/ssot-v2/panelStyle";
import type { PanelVisualStyle } from "@/lib/parari/ssot-v2/panelStyle";

type Props = {
  value: PanelVisualStyle;
  onChange: (next: PanelVisualStyle) => void;
  allowWidth?: boolean;
  allowTextSpacing?: boolean;
  compact?: boolean;
  embedded?: boolean;
  noticePresets?: boolean;
  accordionPresets?: boolean;
};

const WIDTH_OPTIONS = [
  { value: "default", label: "標準" },
  { value: "100", label: "100%" },
  { value: "90", label: "90%" },
  { value: "75", label: "75%" },
  { value: "50", label: "50%" },
] as const;

const BACKGROUND_COLOR_OPTIONS = [
  { value: "none", label: "なし" },
  { value: "gray", label: "グレー" },
  { value: "black", label: "黒" },
  { value: "red", label: "赤" },
  { value: "orange", label: "オレンジ" },
  { value: "yellow", label: "黄" },
  { value: "green", label: "緑" },
  { value: "blue", label: "青" },
  { value: "purple", label: "紫" },
] as const;

const BORDER_COLOR_OPTIONS = [
  { value: "gray", label: "グレー" },
  { value: "black", label: "黒" },
  { value: "red", label: "赤" },
  { value: "orange", label: "オレンジ" },
  { value: "yellow", label: "黄" },
  { value: "green", label: "緑" },
  { value: "blue", label: "青" },
  { value: "purple", label: "紫" },
] as const;

export function PanelStyleControls({
  value,
  onChange,
  allowWidth = true,
  allowTextSpacing = true,
  compact = false,
  embedded = false,
  noticePresets = false,
  accordionPresets = false,
}: Props) {
  const {locale}=usePreferredUiLocale("ja");
  const patch = <K extends keyof PanelVisualStyle>(
    key: K,
    nextValue: PanelVisualStyle[K],
  ) => {
    onChange({
      ...value,
      [key]: nextValue,
    });
  };

  const controls = (
      <div className={embedded ? "grid grid-cols-2 gap-3 text-xs text-neutral-700" : compact ? "absolute right-0 top-full z-[60] mt-2 grid w-72 max-w-[calc(100vw-2rem)] gap-3 rounded-xl border border-neutral-200 bg-white p-3 text-neutral-700 shadow-xl sm:grid-cols-2" : "mt-3 grid gap-3 sm:grid-cols-2"}>
        {noticePresets ? (
          <div className={embedded ? "col-span-2" : "sm:col-span-2"}>
            <NoticePresetControls value={value} onChange={onChange} />
            {accordionPresets&&<button type="button" className="mt-2 text-xs underline" onClick={()=>{const d=resolvePanelVisualStyle("ACCORDION");onChange({...value,border:d.border,borderColor:d.borderColor,backgroundColor:d.backgroundColor,radius:d.radius,padding:d.padding});}}>{linksAccordionCopy[locale][17]}</button>}
          </div>
        ) : null}
        {allowWidth ? (
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold">幅</span>
            <select
              value={value.width}
              onChange={(event) =>
                patch("width", event.target.value as PanelVisualStyle["width"])
              }
              className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs outline-none"
            >
              {WIDTH_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <div>
          <span className="mb-1 block text-[11px] font-bold">背景色</span>
          <div role="group" aria-label="背景色" className="flex flex-wrap gap-1.5">
            {BACKGROUND_COLOR_OPTIONS.map(option=><button type="button" key={option.value} aria-label={option.label} title={option.label} aria-pressed={value.backgroundColor===option.value} onClick={()=>patch("backgroundColor",option.value)} className={"grid h-7 w-7 place-items-center rounded border border-neutral-200 "+resolveBackgroundColorClass(option.value)+(value.backgroundColor===option.value?" ring-2 ring-neutral-400 ring-offset-1":"")}>{option.value==="none"?"／":value.backgroundColor===option.value?"✓":""}</button>)}
          </div>
        </div>

        <label className="block">
          <span className="mb-1 block text-[11px] font-bold">境界線</span>
          <select
            value={value.border}
            onChange={(event) =>
              patch("border", event.target.value as PanelVisualStyle["border"])
            }
            className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs outline-none"
          >
            <option value="none">なし</option>
            <option value="thin">細線</option>
          </select>
        </label>

        <div>
          <span className="mb-1 block text-[11px] font-bold">境界線の色</span>
          <div role="group" aria-label="境界線の色" className="flex flex-wrap gap-1.5">
            {BORDER_COLOR_OPTIONS.map(option=><button type="button" key={option.value} aria-label={option.label} title={option.label} disabled={value.border==="none"} aria-pressed={value.borderColor===option.value} onClick={()=>patch("borderColor",option.value)} className={"grid h-7 w-7 place-items-center rounded border-[4px] bg-white disabled:opacity-40 "+resolveBorderColorClass(option.value)+(value.borderColor===option.value?" ring-2 ring-neutral-400 ring-offset-1":"")}>{value.borderColor===option.value?"✓":""}</button>)}
          </div>
        </div>

        <label className="block">
          <span className="mb-1 block text-[11px] font-bold">角の丸み</span>
          <select
            value={value.radius}
            onChange={(event) =>
              patch("radius", event.target.value as PanelVisualStyle["radius"])
            }
            className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs outline-none"
          >
            <option value="none">なし</option>
            <option value="s">小</option>
            <option value="m">中</option>
            <option value="l">大</option>
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-bold">内側余白</span>
          <select
            value={value.padding}
            onChange={(event) =>
              patch(
                "padding",
                event.target.value as PanelVisualStyle["padding"],
              )
            }
            className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs outline-none"
          >
            <option value="none">なし</option>
            <option value="s">小</option>
            <option value="m">中</option>
            <option value="l">大</option>
          </select>
        </label>

        {allowTextSpacing ? (
          <>
        <label className="block">
          <span className="mb-1 block text-[11px] font-bold">行間</span>
          <select
            value={value.lineHeight}
            onChange={(event) =>
              patch("lineHeight", event.target.value as PanelVisualStyle["lineHeight"])
            }
            className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs outline-none"
          >
            <option value="1">1.0</option>
            <option value="1.25">1.25</option>
            <option value="1.5">1.5</option>
            <option value="1.75">1.75</option>
            <option value="2">2.0</option>
          </select>
        </label>

        <label className="block">
          <span className="mb-1 block text-[11px] font-bold">段落後</span>
          <select
            value={value.paragraphGap}
            onChange={(event) =>
              patch("paragraphGap", event.target.value as PanelVisualStyle["paragraphGap"])
            }
            className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs outline-none"
          >
            <option value="0">0行</option>
            <option value="0.5">0.5行</option>
            <option value="1">1.0行</option>
            <option value="1.5">1.5行</option>
            <option value="2">2.0行</option>
          </select>
        </label>
          </>
        ) : null}

        <label className="block">
          <span className="mb-1 block text-[11px] font-bold">下余白</span>
          <select
            value={value.gap}
            onChange={(event) =>
              patch("gap", event.target.value as PanelVisualStyle["gap"])
            }
            className="w-full rounded-lg border border-neutral-200 bg-white px-2 py-1.5 text-xs outline-none"
          >
            <option value="default">標準</option>
            <option value="zero">なし</option>
            <option value="s">小</option>
            <option value="m">中</option>
            <option value="l">大</option>
          </select>
        </label>
      </div>
  );
  if (embedded) return controls;
  return (
    <details className={compact ? "relative shrink-0 text-xs text-neutral-500" : "mb-8 mt-1 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-500"}>
      <summary className={compact ? "inline-flex cursor-pointer list-none select-none items-center gap-1 px-1 py-1 text-xs font-normal text-neutral-500 hover:text-neutral-800 [&::-webkit-details-marker]:hidden" : "cursor-pointer select-none font-bold"}>
        スタイル{compact ? <span aria-hidden="true">▾</span> : null}
      </summary>

      {controls}

    </details>
  );
}
