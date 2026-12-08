// apps/tools/parari/src/app/p/[id]/page.tsx
// PART: Public Page (/p/[id]) via viewer-v2 only

"use client";

import React from "react";
import { useParams } from "next/navigation";
import PublicViewerShell from "../../../components/parari/PublicViewerShell";
import { supabase } from "../../../lib/supabaseClient";
import { ParariBrandTopBar } from "@/components/parari/ParariTopBars";
import { UI_LOCALES, isUiLocale, type UiLocale } from "@/lib/parari/i18n/locale";
import { getPreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import type { CompiledReaderView } from "@/lib/parari/reader/compileReaderView";

type RenderMode = "scroll" | "cover-scroll" | "page-scroll" | "page";

type BookRow = {
  id: string;
  content: string | null;
  owner?: string | null;
  is_public?: boolean | null;
  visibility?: string | null;
  slug?: string | null;
  stable_slug?: string | null;
  custom_slug?: string | null;
  render_mode?: RenderMode | null;
  physical_pagination?: boolean | null;
  is_deleted?: boolean | null;
};

export default function PublicPage() {
  const params = useParams<{ id: string }>();
  const id = params?.id ?? "";

  const [contentLang,setContentLang]=React.useState<UiLocale|null>(null);
  const [localization,setLocalization]=React.useState<{availableLocales:UiLocale[];displayedLocale:UiLocale;sourceLocale:UiLocale;mode:string}|null>(null);
  const [loading, setLoading] = React.useState(true);
  const [book, setBook] = React.useState<BookRow | null>(null);
  const [compiledReader, setCompiledReader] = React.useState<CompiledReaderView | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [hasPurchasedAccess, setHasPurchasedAccess] =
    React.useState(false);

  React.useEffect(() => {
    let active=true;
    const controller=new AbortController();
    setLoading(true);setNotFound(false);setLocalization(null);
    const requested=contentLang??(()=>{const value=new URLSearchParams(window.location.search).get("contentLang");return isUiLocale(value)?value:getPreferredUiLocale();})();
    const showSaleOrNotFound = async () => {
      const response = await fetch(`/api/commerce/work-preview?workId=${encodeURIComponent(id)}`).catch(()=>null);
      const result = await response?.json().catch(()=>null);
      if (!active) return;
      if (typeof result?.href === "string" && /^\/buy\/[0-9a-f-]+$/i.test(result.href)) {
        window.location.replace(result.href);
        return;
      }
      setNotFound(true);
      setLoading(false);
    };
    const load = async () => {
      if (!id) {
        setNotFound(true);
        setLoading(false);
        return;
      }

      const { data: { session } } = await supabase.auth.getSession();
      if(!active)return;
      const response = await fetch(
        `/api/works/share-read?id=${encodeURIComponent(id)}&contentLang=${encodeURIComponent(requested)}`,
        {
          headers: session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : undefined,
          cache: "no-store", signal:controller.signal,
        },
      ).catch(() => null);
      const result = await response?.json().catch(() => null);
      if(!active)return;
      if (!response?.ok || !result?.ok || !result.book) {
        await showSaleOrNotFound();
        return;
      }
      const data = result.book as BookRow;
      const purchasedAccess = result.hasPurchasedAccess === true;
      const readable = (result.reader ?? null) as CompiledReaderView | null;

      // The server has already resolved BOOK PAGE_REF permissions and
      // supplied the compiled reader. There is no client-side SSOT fetch.
      setHasPurchasedAccess(purchasedAccess);
      setCompiledReader(readable);
      const loc=result.localization;
      if(loc&&Array.isArray(loc.availableLocales)&&loc.availableLocales.every(isUiLocale)&&isUiLocale(loc.displayedLocale)&&isUiLocale(loc.sourceLocale)) setLocalization(loc);
      setBook(data);
      setLoading(false);
    };

    void load();
    return()=>{active=false;controller.abort();};
  }, [id,contentLang]);

  if (loading) {
    return <main className="min-h-screen bg-white" />;
  }

  if (notFound || !book) {
    return (
      <main className="min-h-screen bg-white">
        <ParariBrandTopBar href="/mypage" />
        <div className="flex flex-col items-center px-2 py-10">
          <div className="w-full max-w-[440px] text-sm text-gray-600">
            作品が見つかりませんでした。
          </div>
        </div>
      </main>
    );
  }

  return (
    <>
      {hasPurchasedAccess ? (
        <div className="mx-auto max-w-[440px] px-2 pt-3">
          <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            購入済みの作品です
          </div>
        </div>
      ) : null}

      {localization && localization.availableLocales.length>1 ? <div className="mx-auto flex max-w-[720px] items-center justify-end gap-2 px-3 py-2"><label className="flex items-center gap-2 text-sm"><span aria-hidden="true">🌐</span><select aria-label="Content language / 本文の言語" className="rounded-lg border border-neutral-300 bg-white px-2 py-1" value={localization.displayedLocale} onChange={e=>{const value=e.target.value;if(!isUiLocale(value))return;const url=new URL(window.location.href);url.searchParams.set("contentLang",value);window.history.replaceState(window.history.state,"",url);setContentLang(value);}}>{UI_LOCALES.filter(l=>localization.availableLocales.includes(l.code)).map(l=><option key={l.code} value={l.code}>{l.label}</option>)}</select></label></div>:null}
      <div lang={localization?.displayedLocale}>
      <PublicViewerShell
        key={book.id+":"+(localization?.displayedLocale??"original")}
        content={book.content ?? ""}
        compiledReader={compiledReader}
        renderMode={book.render_mode ?? null}
        physicalPagination={book.physical_pagination ?? false}
        bookId={book.id}
        ownerId={book.owner ?? null}
      />
      </div>
    </>
  );
}
