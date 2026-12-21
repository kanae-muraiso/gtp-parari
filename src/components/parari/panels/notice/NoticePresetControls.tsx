"use client";

import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import type { PanelVisualStyle } from "@/lib/parari/ssot-v2/panelStyle";
import { resolveBackgroundColorClass, resolveBorderColorClass } from "../shared/PanelFrame";
import { noticePresetCopy } from "./noticePresetCopy";
import { applyNoticePreset, matchingNoticePreset, NOTICE_PRESETS, NOTICE_PRESET_COLORS } from "./noticePresets";

export function NoticePresetControls({ value, onChange }: {
  value: PanelVisualStyle;
  onChange: (style: PanelVisualStyle) => void;
}) {
  const { locale } = usePreferredUiLocale("ja");
  const [heading, ...labels] = noticePresetCopy[locale];
  const selected = matchingNoticePreset(value);

  return (
    <div>
      <span className="mb-1 block text-[11px] font-bold">{heading}</span>
      <div role="group" aria-label={heading} className="grid grid-cols-2 gap-1.5">
        {NOTICE_PRESETS.map((preset, index) => {
          const color = NOTICE_PRESET_COLORS[preset];
          return (
            <button
              key={preset}
              type="button"
              data-notice-preset={preset}
              aria-pressed={selected === preset}
              onClick={() => onChange(applyNoticePreset(value, preset))}
              className={"flex min-w-0 items-center gap-1.5 rounded-md border px-1.5 py-2 text-left text-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-400 " +
                (selected === preset ? "border-blue-500 ring-1 ring-blue-500" : "border-neutral-200 hover:border-neutral-400")}
            >
              <span aria-hidden="true" className={"h-4 w-4 shrink-0 rounded border " + resolveBackgroundColorClass(color) + " " + resolveBorderColorClass(color)} />
              <span className="min-w-0 break-words">{labels[index]}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
