"use client";

import type { PanelRendererProps } from "../panelDefinitionTypes";
import type { AudioPanelData } from "./parseAudioPanel";

export function AudioPanelRenderer({
  data,
}: PanelRendererProps<AudioPanelData>) {
  const url = data.url.trim();

  if (!url) {
    return (
      <div className="min-h-[72px] w-full rounded-lg border border-dashed border-neutral-300 parari-tone-border-neutral-300 bg-neutral-50 parari-tone-bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
        音声URLを入力してください。
      </div>
    );
  }

  return (
    <div className="w-full">
      {data.title.trim() ? (
        <p className="mb-2 text-sm font-bold text-neutral-800">
          {data.title.trim()}
        </p>
      ) : null}

      <audio
        controls
        src={url}
        className="max-w-full"
        style={{
          width: toCssSize(data.audioWidth) ?? "100%",
        }}
      />

      {data.caption.trim() ? (
        <p className="mt-2 text-xs text-neutral-500">
          {data.caption.trim()}
        </p>
      ) : null}
    </div>
  );
}

function toCssSize(value: string): string | undefined {
  const trimmed = String(value ?? "").trim();

  if (!trimmed) return undefined;

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    return `${trimmed}%`;
  }

  return trimmed;
}
