"use client";

import { useEffect, useRef, useState } from "react";
import type { PanelEditorProps } from "../panelDefinitionTypes";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { RichTextField } from "../richText/RichTextField";
import type { NoticePanelData } from "./parseNoticePanel";
import { serializeNoticePanel } from "./serializeNoticePanel";
import { noticeDesignCopy } from "./noticeDesignCopy";
import { NoticeIcon } from "./NoticeIcon";
import { normalizeNoticeDesign, noticeFontSize, noticeTitleStyle, NOTICE_SIZES, NOTICE_ALIGNS, NOTICE_ICONS, type NoticeDesign } from "./noticeDesign";

const SELECT_CLASS = "min-w-0 w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-xs text-neutral-800";

export function NoticePanelEditor({ data, onChangeRaw }: PanelEditorProps<NoticePanelData>) {
  const { locale } = usePreferredUiLocale("ja");
  const copy = noticeDesignCopy[locale];
  const [draftData, setDraftData] = useState<NoticePanelData>(data);
  const draftRef = useRef(data);

  useEffect(() => {
    draftRef.current = data;
    setDraftData(data);
  }, [data.raw]);

  const update = (patch: Partial<NoticePanelData>, save = true) => {
    const next = { ...draftRef.current, ...patch };
    draftRef.current = next;
    setDraftData(next);
    if (save) onChangeRaw?.(serializeNoticePanel(next));
  };
  const design = normalizeNoticeDesign(draftData.design);
  const patchDesign = (patch: Partial<NoticeDesign>) =>
    update({ design: normalizeNoticeDesign({ ...draftRef.current.design, ...patch }) });

  const sizeSelect = (field: "titleSize" | "textSize", label: string) => (
    <label className="min-w-0">
      <span className="mb-1 block">{label}</span>
      <select aria-label={label} className={SELECT_CLASS} value={design?.[field] ?? "100"}
        onChange={e => patchDesign({ [field]: e.target.value as NoticeDesign["titleSize"] })}>
        {NOTICE_SIZES.map(v => <option key={v} value={v}>{v}%</option>)}
      </select>
    </label>
  );
  const titleStyle = noticeTitleStyle(design);

  return (
    <div>
      <div className="mb-2 flex min-w-0 items-center gap-1.5" style={design?.titleSize ? {fontSize: titleStyle.fontSize} : undefined}>
        {design?.icon && <NoticeIcon name={design.icon}/>}
        <input
          value={draftData.title}
          onChange={event => update({ title: event.target.value }, false)}
          onBlur={event => update({ title: event.currentTarget.value })}
          className="w-full min-w-0 border-0 bg-transparent px-1 py-1 text-base font-semibold text-neutral-900 outline-none placeholder:text-neutral-400"
          style={titleStyle}
          placeholder="タイトル"
        />
      </div>
      {design?.divider && draftData.title.trim() && draftData.body.trim() && <hr data-notice-divider className="mb-2 border-current opacity-25"/>}
      <RichTextField
        value={draftData.body}
        onChange={body => update({ body })}
        placeholder="本文を入力"
        minHeightClassName="min-h-[110px]"
        contentFontSize={noticeFontSize(design?.textSize, 14)}
        borderless
      />
      <details className="mt-3 text-xs text-neutral-500">
        <summary className="cursor-pointer select-none font-bold">{copy[0]}</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-md border border-neutral-200 bg-white p-2 sm:grid-cols-3">
          {sizeSelect("titleSize", copy[1])}
          {sizeSelect("textSize", copy[2])}
          <label className="min-w-0">
            <span className="mb-1 block">{copy[3]}</span>
            <select aria-label={copy[3]} className={SELECT_CLASS} value={design?.align ?? "left"}
              onChange={e => patchDesign({ align: e.target.value as NoticeDesign["align"] })}>
              {NOTICE_ALIGNS.map((v,i) => <option key={v} value={v}>{copy[4 + i]}</option>)}
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1 block">{copy[7]}</span>
            <div className="flex items-center gap-1">
              {design?.icon && <NoticeIcon name={design.icon}/>}
              <select aria-label={copy[7]} className={SELECT_CLASS} value={design?.icon ?? ""}
                onChange={e => patchDesign({ icon: e.target.value as NoticeDesign["icon"] })}>
                <option value="">{copy[8]}</option>
                {NOTICE_ICONS.map((v,i) => <option key={v} value={v}>{copy[9+i]}</option>)}
              </select>
            </div>
          </label>
          <label className="min-w-0">
            <span className="mb-1 block">{copy[15]}</span>
            <select aria-label={copy[15]} className={SELECT_CLASS} value={design?.divider ? "on" : "off"}
              onChange={e => patchDesign({ divider: e.target.value === "on" ? true : undefined })}>
              <option value="off">{copy[16]}</option>
              <option value="on">{copy[17]}</option>
            </select>
          </label>
          {design && <button type="button" onClick={() => update({design:undefined})}
            className="col-span-2 text-left text-xs text-neutral-600 underline sm:col-span-3">{copy[18]}</button>}
        </div>
      </details>
    </div>
  );
}
