// src/components/parari/mvp/WebPageComposer.tsx
// PART: WEBPAGE composer

"use client";

import { useState } from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";


import { PagePanelComposer } from "./PagePanelComposer";
import { WebPageInfoEditor } from "./WebPageInfoEditor";

import { PanelBlockCard } from "@/components/parari/editor-v2/PanelBlockCard";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";

import {
  appendWebPage,
  parseWebSsot,
  replaceWebInfoRaw,
  replaceWebPageBody,
  replaceWebPageMetaValue,
  type WebPageType,
} from "@/components/parari/viewer-v2/web/webSsot";
import type {
  PlanEntitlements,
} from "@/lib/billing/plan";

type WebPageComposerProps = {
  value: string;
  onChange: (nextValue: string) => void;
  pageLimit?: number | null;
  onLimitMessage?: (message: string) => void;
  publicBasePath?: string;
  ownerUsername?: string;
  siteSlug?: string;
  onSiteSlugChange?: (nextSlug: string) => void;
  entitlements?: PlanEntitlements;
};

export function WebPageComposer({
  value,
  onChange,
  pageLimit,
  onLimitMessage,
  publicBasePath,
  ownerUsername,
  siteSlug,
  onSiteSlugChange,
  entitlements,
}: WebPageComposerProps) {
  const {t}=usePreferredUiLocale("ja");
  const parsed = parseWebSsot(value);

  const [newPageType, setNewPageType] =
    useState<WebPageType>("fixed");

  const webInfoBlock = parseBlocks(
    parsed.webInfo.raw,
  ).find(
    (block) =>
      block.kind === "panel" &&
      block.tag === "WEB",
  );

  const canAddPage =
    pageLimit == null ||
    parsed.pages.length < pageLimit;

  const handleAddPage = () => {
    if (!canAddPage) {
      onLimitMessage?.(
        `このプランではWEBPAGEを${pageLimit}件まで作成できます。`,
      );

      return;
    }

    onChange(
      appendWebPage(
        value,
        newPageType,
      ),
    );
  };

  return (
    <div className="space-y-8">
      <section>
        {webInfoBlock?.kind === "panel" ? (
          <PanelBlockCard
            block={webInfoBlock}
            onChangeRaw={(nextWebInfoRaw) => {
              onChange(
                replaceWebInfoRaw(
                  value,
                  nextWebInfoRaw,
                ),
              );
            }}
            publicBasePath={publicBasePath}
            ownerUsername={ownerUsername}
            siteSlug={siteSlug}
            onSiteSlugChange={onSiteSlugChange}
            webPages={parsed.pages.map((page) => ({
              title:
                page.title ||
                page.menuLabel ||
                `PAGE ${page.index + 1}`,
              slug: page.slug,
              isHome: page.isHome,
            }))}
          />
        ) : (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-sm text-red-800">
            {t("editor.webInfoError")}
          </div>
        )}
      </section>

      <section className="rounded-3xl border border-violet-200 bg-violet-50 p-5">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="text-xs font-bold text-violet-700">
              WEBPAGE
            </div>

            <div className="mt-1 text-sm font-bold text-neutral-900">
              {t("editor.newWebPage")}
            </div>

            <div className="mt-1 text-[11px] leading-5 text-neutral-500">
              {t("editor.webPageHint")}
            </div>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <select
              value={newPageType}
              onChange={(event) =>
                setNewPageType(
                  event.target.value as WebPageType,
                )
              }
              className="rounded-xl border border-violet-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-400"
            >
              <option value="top">
                {t("editor.webTop")}
              </option>

              <option value="fixed">
                {t("editor.webFixed")}
              </option>

              <option value="post">
                {t("editor.webPost")}
              </option>

              <option value="none">
                {t("editor.webNone")}
              </option>
            </select>

            <button
              type="button"
              onClick={handleAddPage}
              disabled={!canAddPage}
              className="rounded-xl bg-violet-700 px-5 py-2 text-sm font-bold text-white transition hover:bg-violet-600 disabled:cursor-not-allowed disabled:bg-neutral-300"
            >
              {t("editor.webAdd")}
            </button>
          </div>
        </div>

        <div className="mt-3 text-[11px] text-neutral-400">
          {t("editor.webCurrent").replace("{count}",String(parsed.pages.length))}
          {pageLimit != null
            ? t("editor.webLimit").replace("{count}",String(pageLimit))
            : ""}
        </div>
      </section>

      {parsed.pages.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-sky-200 bg-sky-50 p-8 text-center">
          <div className="text-sm font-bold text-sky-800">
            {t("editor.webEmpty")}
          </div>

          <div className="mt-2 text-xs leading-6 text-sky-600">
            {t("editor.webEmptyHint")}
          </div>
        </div>
      ) : null}

      {parsed.pages.map((page) => (
        <section
          key={`${page.slug}-${page.index}`}
          className="overflow-hidden rounded-3xl border border-sky-200 bg-sky-50"
        >
          <WebPageInfoEditor
            page={page}
            publicBasePath={publicBasePath}
            onChangeMeta={(
              key,
              nextValue,
            ) => {
              onChange(
                replaceWebPageMetaValue(
                  value,
                  page.index,
                  key,
                  nextValue,
                ),
              );
            }}
          />

          <div className="bg-white p-4">
            <PagePanelComposer
              allowSimulator={false}
              value={page.raw}
              onChange={(nextBodyRaw) => {
                onChange(
                  replaceWebPageBody(
                    value,
                    page.index,
                    nextBodyRaw,
                  ),
                );
              }}
              textPlaceholder={t("editor.webBody")}
              publicBasePath={publicBasePath}
              entitlements={entitlements}
            />
          </div>
        </section>
      ))}
    </div>
  );
}
