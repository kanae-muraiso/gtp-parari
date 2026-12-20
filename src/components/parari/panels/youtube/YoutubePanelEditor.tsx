"use client";

import { useEffect, useState } from "react";
import type { PanelEditorProps } from "../panelDefinitionTypes";
import type { YoutubePanelData } from "./parseYoutubePanel";
import { serializeYoutubePanel } from "./serializeYoutubePanel";
import { extractYoutubeVideoId, validateYoutubePanelUrl } from "@/lib/parari/youtubeUrl";
import { YoutubePanelRenderer } from "./YoutubePanelRenderer";

export function YoutubePanelEditor(props: PanelEditorProps<YoutubePanelData>) {
  const { data, onChangeRaw } = props;
  const updateData = (partial: Partial<YoutubePanelData>) => {
    const nextData = { ...data, ...partial };
    onChangeRaw?.(serializeYoutubePanel(nextData));
  };

  const videoId = extractYoutubeVideoId(data.url);
  const embedUrl = videoId
    ? `https://www.youtube.com/embed/${videoId}`
    : "";

  return (
    <div>
      <YoutubeUrlField {...props} />
      <input
        value={data.title}
        onChange={(event) => updateData({ title: event.target.value })}
        className="mb-2 w-full border-0 bg-transparent p-0 text-sm font-bold text-neutral-800 outline-none placeholder:text-neutral-300"
        placeholder="動画タイトル"
      />

      {embedUrl ? (
        <iframe
          src={embedUrl}
          title={data.title.trim() || "YouTube video"}
          className="mx-auto w-full rounded-xl bg-black"
          style={{
            width: toCssSize(data.youtubeWidth) ?? "100%",
            aspectRatio: toCssAspectRatio(data.aspect) ?? "16 / 9",
          }}
          allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
          allowFullScreen
        />
      ) : null}

      <input
        value={data.caption}
        onChange={(event) => updateData({ caption: event.target.value })}
        className="mt-2 w-full border-0 bg-transparent px-1 py-1 text-center text-xs text-neutral-500 outline-none placeholder:text-neutral-300"
        placeholder="キャプション"
      />

      <details className="mt-3 rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-500">
        <summary className="cursor-pointer select-none font-bold">設定</summary>
        <div className="mt-3 space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-bold">アスペクト比</span>
              <input
                value={data.aspect}
                onChange={(event) => updateData({ aspect: event.target.value })}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm outline-none"
                placeholder="16:9"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-bold">表示幅</span>
              <input
                value={data.youtubeWidth}
                onChange={(event) => updateData({ youtubeWidth: event.target.value })}
                className="w-full rounded-lg border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm outline-none"
                placeholder="100"
              />
            </label>
          </div>
        </div>
      </details>
    </div>
  );
}

function toCssAspectRatio(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  return trimmed.includes(":") ? trimmed.replace(":", " / ") : trimmed;
}

function toCssSize(value: string): string | undefined {
  const trimmed = value.trim();
  if (!trimmed) return undefined;
  if (/^\d+(\.\d+)?$/.test(trimmed)) return `${trimmed}%`;
  return trimmed;
}

// WYSIWYG: the empty panel is a URL field; a configured panel is the normal reader.
export function YoutubeFocusEditor(props: PanelEditorProps<YoutubePanelData>) {
  return validateYoutubePanelUrl(props.data.url)
    ? <YoutubePanelRenderer block={props.block} data={props.data} />
    : <YoutubeUrlField {...props} />;
}

function YoutubeUrlField({ block, data, onChangeRaw }: PanelEditorProps<YoutubePanelData>) {
  const [draft, setDraft] = useState(data.url);
  useEffect(() => setDraft(data.url), [data.url]);

  function commit(value: string) {
    const url = value.trim();
    if (url && !validateYoutubePanelUrl(url)) return;
    if (url === data.url) return;
    // Preserve the existing variant, metadata, and child lines, changing only the URL.
    const raw = block.raw.replace(/^(\s*\[YOUTUBE(?::[^\]\s]+)?(?:[ \t]+[^\]\r\n]+)?\])[^\r\n]*/, (_, header) =>
      url ? `${header} ${url}` : header);
    if (raw !== block.raw) onChangeRaw?.(raw);
  }

  return (
    <div className="mb-2">
      <input
        type="url"
        aria-label="YouTube URL"
        placeholder="YouTube動画・ショートのURLを貼り付け"
        value={draft}
        onChange={event => setDraft(event.currentTarget.value)}
        onPaste={event => {
          const pasted = event.clipboardData.getData("text").trim();
          if (!validateYoutubePanelUrl(pasted)) return;
          event.preventDefault();
          setDraft(pasted);
          commit(pasted);
        }}
        onBlur={event => commit(event.currentTarget.value)}
        onKeyDown={event => {
          if (event.key === "Enter") {
            event.preventDefault();
            event.stopPropagation();
            event.currentTarget.blur();
          }
        }}
        className="w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-sm outline-none focus:border-blue-300"
      />
      {draft.trim() && !validateYoutubePanelUrl(draft) && (
        <p className="mt-1 text-xs text-neutral-500">YouTubeの動画・ショートのURLを入力してください。</p>
      )}
    </div>
  );
}
