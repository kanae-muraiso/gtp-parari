// src/components/parari/PublicViewerShell.tsx
// 2026/07/21 16:57
// PART: Public viewer shell using viewer-v2 only

"use client";

import React from "react";
import { supabase } from "../../lib/supabaseClient";
import {
  ParariBrandTopBar,
  ParariOwnerTopBar,
  ParariTopBarButton,
} from "./ParariTopBars";
import BookSaveButton from "./BookSaveButton";
import BookViewTracker from "./BookViewTracker";
import ReaderLibraryActions from "./ReaderLibraryActions";
import CompleteLibraryIntent from "./CompleteLibraryIntent";
import {StepbookProgress} from "./stepbook/StepbookControls";
import { ParariViewer } from "./viewer-v2/ParariViewer";
import { isBookSsot, isWritingPageWithBookInfo } from "@/lib/parari/book/pageRefs";
import {isWebLikeSsot} from "./viewer-v2/web/webSsot";
import {usePreferredUiLocale} from "./settings/PreferredUiLocale";
import type { PublicReadableText } from "@/lib/parari/seo/publicReadableText";
import type { CompiledReaderView } from "@/lib/parari/reader/compileReaderView";

type RenderMode = "scroll" | "cover-scroll" | "page-scroll" | "page";

type Props = {
  doc?: any;
  content?: string | null;
  renderMode?: RenderMode | null;
  physicalPagination?: boolean | null;
  bookId: string;
  ownerId: string | null;
  pageSlug?: string | null;
  publicBasePath?: string;
  headerLogoUrl?: string | null;
  publicReadableText?: PublicReadableText | null;
  compiledReader?: CompiledReaderView | null;
  contentLanguageControl?: React.ReactNode;
  audienceControl?: React.ReactNode;
  newsletterTest?: boolean;
};

export default function PublicViewerShell({
  doc,
  content = "",
  bookId,
  ownerId,
  pageSlug = null,
  publicBasePath = "",
  headerLogoUrl = null,
  publicReadableText = null,
  compiledReader = null,
  contentLanguageControl,
  audienceControl,
  newsletterTest = false,
}: Props) {
  const {t}=usePreferredUiLocale("ja");
  const [isOwner, setIsOwner] = React.useState(false);
  const [ownerCheckDone, setOwnerCheckDone] = React.useState(false);

  React.useEffect(() => {
    let mounted = true;

    const run = async () => {
      const { data } = await supabase.auth.getUser();
      const uid = data.user?.id ?? null;

      if (!mounted) return;

      setIsOwner(!!uid && !!ownerId && uid === ownerId);
      setOwnerCheckDone(true);
    };

    void run();

    return () => {
      mounted = false;
    };
  }, [ownerId]);

  const viewerContent = resolveViewerContent(content, doc);
  const isBook = compiledReader ? compiledReader.document.format === "book" : isBookSsot(viewerContent)&&!isWritingPageWithBookInfo(viewerContent);
  const isWeb = compiledReader ? compiledReader.document.format === "web" : isWebLikeSsot(viewerContent);
  const editHref=isBook?`/editor/book/${encodeURIComponent(bookId)}`:isWeb?`/editor-v2/${encodeURIComponent(bookId)}`:`/writing/${encodeURIComponent(bookId)}`;

  return (
    <div>
      {!ownerCheckDone && publicReadableText && publicReadableText.paragraphs.length > 0 ? (
        <article className="mx-auto max-w-3xl px-5 py-10 text-neutral-900" aria-label="作品本文">
          <h1 className="mb-6 text-2xl font-semibold">{publicReadableText.title}</h1>
          <div className="space-y-4 leading-8">
            {publicReadableText.paragraphs.map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </article>
      ) : null}
      {ownerCheckDone ? (
        <>
          {isOwner ? (
            <ParariOwnerTopBar
              readerNavigation
              title="公開表示確認"
              leftHref="/my/works"
              leftLabel="作品リストへ"
              actions={
                <>
                  <ParariTopBarButton href={editHref}>{t("works.edit")}</ParariTopBarButton>
                  <ParariTopBarButton active>
                    {t("studio.view")}
                  </ParariTopBarButton>
                </>
              }
            />
          ) : (
            <ParariBrandTopBar
              readerNavigation
              href="/"
              actions={newsletterTest ? undefined : (
                <BookSaveButton
                  bookId={bookId}
                  type="read_later"
                  idleLabel="あとで読む"
                  activeLabel="あとで読む済み"
                />
              )}
            />
          )}

          {isOwner && audienceControl}
          {!newsletterTest && <BookViewTracker key={bookId} bookId={bookId} />}
          {!newsletterTest && <CompleteLibraryIntent workId={bookId} ownerId={ownerId} />}
          {compiledReader?.stepbook&&<StepbookProgress bookId={bookId} state={compiledReader.stepbook}/>}
          <ParariViewer
            key={`${bookId}:${pageSlug ?? ""}`}
            workId={bookId}
            content={viewerContent}
            compiledReader={compiledReader}
            contentLanguageControl={contentLanguageControl}
            pageSlug={pageSlug}
            publicBasePath={publicBasePath}
            headerLogoUrl={headerLogoUrl}
            endActions={newsletterTest?undefined:<ReaderLibraryActions workId={bookId} ownerId={ownerId} />}
          />
        </>
      ) : null}

    </div>
  );
}

function resolveViewerContent(content: unknown, doc: unknown): string {
  const directContent = String(content ?? "");

  if (directContent.trim().length > 0) {
    return directContent;
  }

  if (doc && typeof doc === "object") {
    const record = doc as Record<string, unknown>;

    const candidateKeys = ["content", "ssot", "rawContent", "bodySsot"];

    for (const key of candidateKeys) {
      const value = record[key];

      if (typeof value === "string" && value.trim().length > 0) {
        return value;
      }
    }
  }

  return "";
}
