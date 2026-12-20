"use client";

import { useEffect, useRef, useState } from "react";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import type { InstagramPanelData } from "./parseInstagramPanel";
import { normalizeInstagramUrl } from "./instagramUrl";

declare global {
  interface Window {
    instgrm?: {
      Embeds?: {
        process: () => void;
      };
    };
  }
}

type InstagramEmbedProps = {
  data: InstagramPanelData;
  emptyMessage?: string;
};

let instagramScriptPromise: Promise<void> | null = null;
const EMBED_NOTICE_DELAY_MS = 12000;

export function InstagramEmbed({
  data,
  emptyMessage = "Instagram URLを入力してください。",
}: InstagramEmbedProps) {
  const rawUrl = String(data.url ?? "").trim();
  const normalizedUrl = normalizeInstagramUrl(rawUrl);
  const width = toCssWidth(data.instagramWidth);

  if (!rawUrl) {
    return (
      <EmptyMessage>
        {emptyMessage}
      </EmptyMessage>
    );
  }

  if (!normalizedUrl) {
    return (
      <EmptyMessage>
        Instagram投稿のURLを確認してください。
      </EmptyMessage>
    );
  }

  if (data.displayMode === "thumbnail") {
    return (
      <InstagramThumbnail
        data={data}
        normalizedUrl={normalizedUrl}
        width={width}
      />
    );
  }

  return (
    <InstagramOfficialEmbed
      key={normalizedUrl}
      data={data}
      normalizedUrl={normalizedUrl}
      width={width}
    />
  );
}

function InstagramOfficialEmbed({
  data,
  normalizedUrl,
  width,
}: {
  data: InstagramPanelData;
  normalizedUrl: string;
  width: string;
}) {
  const embedHost = useRef<HTMLDivElement>(null);
  const [showUnavailable, setShowUnavailable] = useState(false);
  const { t } = usePreferredUiLocale("ja");

  useEffect(() => {
    const host = embedHost.current;
    if (!host) return;
    let cancelled = false;

    // Instagram's script replaces the blockquote with an iframe. Keep its DOM
    // inside a dedicated host rather than letting it replace React-owned nodes.
    const blockquote = document.createElement("blockquote");
    blockquote.className = "instagram-media";
    blockquote.dataset.instgrmPermalink = normalizedUrl;
    blockquote.dataset.instgrmVersion = "14";
    blockquote.style.cssText = "background:#fff;border:0;border-radius:3px;margin:1px auto;max-width:540px;min-width:min(326px,100%);padding:0;width:calc(100% - 2px)";
    const anchor = document.createElement("a");
    anchor.href = normalizedUrl;
    anchor.target = "_blank";
    anchor.rel = "noreferrer";
    anchor.textContent = "Instagramで投稿を見る";
    anchor.hidden = true;
    blockquote.appendChild(anchor);

    // Keep a real loading area until Instagram supplies its own player.
    // A zero-height placeholder also makes an unresized iframe disappear.
    const loading = document.createElement("div");
    loading.className = "flex min-h-[240px] items-center justify-center px-4 text-center text-sm text-neutral-500";
    loading.setAttribute("role", "status");
    loading.textContent = "Instagram投稿を読み込んでいます…";
    blockquote.appendChild(loading);
    host.replaceChildren(blockquote);

    // The contents of Instagram's cross-origin iframe are not readable here.
    // Its script does, however, resize successful embeds. Leave the native
    // card available, and show a qualified notice if it remains unresized.
    let deadlinePassed = false;
    const updateNotice = () => {
      if (cancelled) return;
      const iframe = host.querySelector("iframe");
      const resized = iframe && Number(iframe.getAttribute("height")) > 0;
      const unavailable = deadlinePassed && !resized;
      setShowUnavailable(unavailable);
      // Avoid showing our loading placeholder at the same time as the notice
      // if Instagram never initialized an iframe at all.
      loading.style.display = unavailable ? "none" : "";
    };
    const observer = new MutationObserver(updateNotice);
    observer.observe(host, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["height"],
    });
    const timeout = window.setTimeout(() => {
      deadlinePassed = true;
      updateNotice();
    }, EMBED_NOTICE_DELAY_MS);

    void ensureInstagramEmbedScript()
      .then(() => {
        if (cancelled) return;

        requestAnimationFrame(() => {
          if (cancelled) return;
          window.instgrm?.Embeds?.process();
        });
      })
      .catch((error) => {
        if (cancelled) return;
        deadlinePassed = true;
        updateNotice();
        console.warn(
          "[PARARI] Instagram embed could not be initialized.",
          error,
        );
      });

    return () => {
      cancelled = true;
      observer.disconnect();
      window.clearTimeout(timeout);
      host.replaceChildren();
    };
  }, [normalizedUrl]);

  return (
    <div className="space-y-3">
      {data.title.trim() ? (
        <div className="text-sm font-bold text-neutral-900">
          {data.title.trim()}
        </div>
      ) : null}

      <div
        className="mx-auto max-w-full"
        style={{ width }}
      >
        {showUnavailable ? (
          <div role="status" data-instagram-embed-unavailable className="px-2 py-2 text-center text-sm text-neutral-500">
            {t("panel.instagramEmbedUnavailable")}
          </div>
        ) : null}
        <div ref={embedHost} data-parari-instagram-embed />
      </div>

      {data.caption.trim() ? (
        <div className="whitespace-pre-wrap text-sm leading-6 text-neutral-700">
          {data.caption.trim()}
        </div>
      ) : null}
    </div>
  );
}

function InstagramThumbnail({
  data,
  normalizedUrl,
  width,
}: {
  data: InstagramPanelData;
  normalizedUrl: string;
  width: string;
}) {
  const thumbnail = data.thumbnail.trim();

  return (
    <div className="space-y-3">
      {data.title.trim() ? (
        <div className="text-sm font-bold text-neutral-900">
          {data.title.trim()}
        </div>
      ) : null}

      <div
        className="mx-auto max-w-full"
        style={{ width }}
      >
        {thumbnail ? (
          <a
            href={normalizedUrl}
            target="_blank"
            rel="noreferrer"
            className="group relative block overflow-hidden rounded-xl bg-black"
            title="Instagramで見る"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={thumbnail}
              alt={data.title.trim() || "Instagram投稿"}
              className="block h-auto w-full object-contain"
            />

            <span className="absolute inset-0 flex items-center justify-center">
              <span className="flex h-16 w-16 items-center justify-center rounded-full bg-black/55 text-3xl text-white transition group-hover:bg-black/70">
                ▶
              </span>
            </span>
          </a>
        ) : (
          <a
            href={normalizedUrl}
            target="_blank"
            rel="noreferrer"
            className="block min-h-[140px] rounded-xl border border-dashed border-neutral-300 bg-neutral-50 px-4 py-10 text-center text-sm text-neutral-500"
          >
            サムネイルURLを入力してください。
            <br />
            Instagram投稿を開く
          </a>
        )}
      </div>

      {data.caption.trim() ? (
        <div className="whitespace-pre-wrap text-sm leading-6 text-neutral-700">
          {data.caption.trim()}
        </div>
      ) : null}
    </div>
  );
}

function EmptyMessage({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-[72px] w-full rounded-lg border border-dashed border-neutral-300 bg-neutral-50 px-4 py-5 text-center text-sm text-neutral-500">
      {children}
    </div>
  );
}

function ensureInstagramEmbedScript(): Promise<void> {
  if (typeof window === "undefined") {
    return Promise.resolve();
  }

  if (window.instgrm?.Embeds?.process) {
    return Promise.resolve();
  }

  if (instagramScriptPromise) {
    return instagramScriptPromise;
  }

  let script = document.getElementById(
    "instagram-embed-script",
  ) as HTMLScriptElement | null;

  if (!script) {
    script = document.createElement("script");
    script.id = "instagram-embed-script";
    script.async = true;
    script.src = "https://www.instagram.com/embed.js";
    document.body.appendChild(script);
  }

  instagramScriptPromise = waitForInstagramApi().catch(
    (error) => {
      instagramScriptPromise = null;
      // Allow a later mount or URL change to retry a failed script load.
      script?.remove();
      throw error;
    },
  );

  return instagramScriptPromise;
}

function waitForInstagramApi(): Promise<void> {
  return new Promise((resolve, reject) => {
    const startedAt = Date.now();
    const timeoutMs = 10000;

    const check = () => {
      if (window.instgrm?.Embeds?.process) {
        resolve();
        return;
      }

      if (Date.now() - startedAt >= timeoutMs) {
        reject(
          new Error(
            "Instagram embed API did not become available.",
          ),
        );
        return;
      }

      window.setTimeout(check, 50);
    };

    check();
  });
}

function toCssWidth(value: string): string {
  const numeric = Number(value);

  if (!Number.isFinite(numeric)) {
    return "100%";
  }

  const clamped = Math.min(
    Math.max(numeric, 20),
    100,
  );

  return `${clamped}%`;
}
