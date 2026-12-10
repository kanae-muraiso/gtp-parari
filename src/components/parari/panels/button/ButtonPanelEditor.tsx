"use client";

import { useEffect, useState } from "react";
import type { PanelEditorProps } from "../panelDefinitionTypes";
import {
  type ButtonAlign,
  type ButtonPanelData,
  type ButtonWidth,
} from "./parseButtonPanel";
import {BUTTON_VARIANT_CLASSES,buttonWidthClass} from "./ButtonPanelRenderer";
import { serializeButtonPanel } from "./serializeButtonPanel";

const BUTTON_VARIANTS = [
  { value: "", label: "標準" },
  { value: "dark", label: "黒" },
  { value: "primary", label: "青" },
  { value: "green", label: "緑" },
  { value: "red", label: "赤" },
  { value: "amber", label: "黄" },
  { value: "outline", label: "枠線" },
  { value: "light", label: "淡色" },
];

const BUTTON_ALIGN_OPTIONS: Array<{ value: ButtonAlign; label: string }> = [
  { value: "left", label: "左" },
  { value: "center", label: "中央" },
  { value: "right", label: "右" },
];

export function ButtonPanelEditor({
  data,
  onChangeRaw,
}: PanelEditorProps<ButtonPanelData>) {
  const [draftData, setDraftData] = useState<ButtonPanelData>({
    ...data,
    align: data.align ?? "left",
  });

  useEffect(() => {
    setDraftData({
      ...data,
      align: data.align ?? "left",
    });
  }, [data.raw]);

  const commitData = (nextData: ButtonPanelData = draftData) => {
    onChangeRaw?.(serializeButtonPanel(nextData));
  };

  const updateDraftData = (partial: Partial<ButtonPanelData>) => {
    setDraftData((current) => ({ ...current, ...partial }));
  };

  const updateAndCommitData = (partial: Partial<ButtonPanelData>) => {
    const nextData = { ...draftData, ...partial };
    setDraftData(nextData);
    commitData(nextData);
  };

  const buttonClass = BUTTON_VARIANT_CLASSES[draftData.variant??"dark"]??BUTTON_VARIANT_CLASSES.dark;
  const alignClass =
    draftData.align === "center"
      ? "justify-center"
      : draftData.align === "right"
        ? "justify-end"
        : "justify-start";

  return (
    <div>
      <div className={["flex", alignClass].join(" ")}>
        <div className={["inline-flex max-w-full min-w-0 items-center rounded-full px-5 py-2.5 shadow-sm",buttonWidthClass(draftData.width), buttonClass].join(" ")}>
          <input
            value={draftData.label}
            onChange={(event) => updateDraftData({ label: event.target.value })}
            onBlur={() => commitData()}
            style={(draftData.width??"auto")==="auto"?{width:Math.max(6,Array.from(draftData.label||"ボタン文字").length)*1.15+"em"}:undefined}
            className="min-w-0 w-full border-0 bg-transparent p-0 text-center text-sm font-bold outline-none placeholder:opacity-60"
            placeholder="ボタン文字"
          />
        </div>
      </div>

      <details className="mt-3 rounded-xl border border-neutral-200 parari-tone-border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-500">
        <summary className="cursor-pointer select-none font-bold">設定</summary>
        <div className="mt-3 space-y-3">
          <label className="block">
            <span className="mb-1 block text-[11px] font-bold text-neutral-500">URL</span>
            <input
              value={draftData.url}
              onChange={(event) => updateDraftData({ url: event.target.value })}
              onBlur={() => commitData()}
              className="w-full rounded-lg border border-neutral-200 parari-tone-border-neutral-200 bg-neutral-50 parari-tone-bg-neutral-50 px-3 py-2 text-sm outline-none"
              placeholder="https://..."
            />
          </label>

          <div className="flex flex-wrap gap-3">
            <div className="w-full">
              <span className="mb-1 block">色</span>
              <div className="flex flex-wrap gap-1.5" role="group" aria-label="色">
                {BUTTON_VARIANTS.map(variant=><button type="button" key={variant.value} aria-label={variant.label} title={variant.label} aria-pressed={(draftData.variant??"")===variant.value} onClick={()=>updateAndCommitData({variant:variant.value||undefined})} className={"grid h-7 w-9 place-items-center rounded-md border border-neutral-200 "+(BUTTON_VARIANT_CLASSES[variant.value||"dark"]??BUTTON_VARIANT_CLASSES.dark)+((draftData.variant??"")===variant.value?" ring-2 ring-neutral-400 ring-offset-1":"")}>{(draftData.variant??"")===variant.value?"✓":""}</button>)}
              </div>
            </div>
            <label className="flex items-center gap-2">
              ボタン幅
              <select value={draftData.width??"auto"} onChange={event=>updateAndCommitData({width:event.target.value as ButtonWidth})} className="rounded-lg border border-neutral-200 bg-white px-2 py-1 text-xs">
                {["auto","25","50","75","100"].map(width=><option key={width} value={width}>{width==="auto"?"自動":width+"%"}</option>)}
              </select>
            </label>

            <label className="flex items-center gap-2">
              配置
              <select
                value={draftData.align ?? "left"}
                onChange={(event) =>
                  updateAndCommitData({
                    align: event.target.value as ButtonAlign,
                  })
                }
                className="rounded-lg border border-neutral-200 parari-tone-border-neutral-200 bg-white px-2 py-1 text-xs outline-none"
              >
                {BUTTON_ALIGN_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>{option.label}</option>
                ))}
              </select>
            </label>
          </div>
        </div>
      </details>
    </div>
  );
}

