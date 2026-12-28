// apps/tools/parari/src/app/p/[id]/page.tsx
// PART: Public Page (/p/[id]) via viewer-v2 only

"use client";

import React from "react";
import { useParams } from "next/navigation";
import PublicViewerShell from "../../../components/parari/PublicViewerShell";
import { supabase } from "../../../lib/supabaseClient";
import { ParariBrandTopBar } from "@/components/parari/ParariTopBars";
import { isUiLocale, type UiLocale } from "@/lib/parari/i18n/locale";
import { getPreferredUiLocale,usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { contentLanguageOptions, explicitContentLanguage } from "@/lib/parari/i18n/pageViewerLanguage";
import type { PanelAudience } from "@/lib/parari/ssot-v2/panelAudience";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {registrationHref} from "@/lib/parari/workSubscriptions/links";
import {JoinButtonLink} from "@/components/parari/workSubscriptions/JoinButtonLink";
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
  return <PublicPageReader key={id} id={id}/>;
}

function PublicPageReader({id}:{id:string}) {
  const {locale:uiLocale}=usePreferredUiLocale("ja");
  const [contentLang,setContentLang]=React.useState<UiLocale|null>(null);
  const [localization,setLocalization]=React.useState<{availableLocales:UiLocale[];displayedLocale:UiLocale;sourceLocale:UiLocale;mode:string}|null>(null);
  const [audience,setAudience]=React.useState<PanelAudience|"owner">("owner");
  const [newsletterTest,setNewsletterTest]=React.useState(false);
  const [canPreviewAudience,setCanPreviewAudience]=React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [book, setBook] = React.useState<BookRow | null>(null);
  const [compiledReader, setCompiledReader] = React.useState<CompiledReaderView | null>(null);
  const [notFound, setNotFound] = React.useState(false);
  const [subscriptionRequired,setSubscriptionRequired]=React.useState(false);
  const [lockedWorkId,setLockedWorkId]=React.useState<string|null>(null);
  const [hasPurchasedAccess, setHasPurchasedAccess] =
    React.useState(false);

  React.useEffect(() => {
    let active=true;
    const controller=new AbortController();
    setLoading(true);setNotFound(false);setSubscriptionRequired(false);setLocalization(null);
    const requested=contentLang??explicitContentLanguage(window.location.search);
    const requestedSuffix=requested?"&contentLang="+encodeURIComponent(requested):"";
    const audienceSuffix=audience==="owner"?"":"&audiencePreview="+audience;
    const visitorSuffix="&visitorLang="+encodeURIComponent(getPreferredUiLocale());
    const testSuffix=new URLSearchParams(window.location.search).get("newsletterTest")==="1"?"&newsletterTest=1":"";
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
        `/api/works/share-read?id=${encodeURIComponent(id)}${requestedSuffix}${visitorSuffix}${audienceSuffix}${testSuffix}`,
        {
          headers: session?.access_token
            ? { Authorization: `Bearer ${session.access_token}` }
            : undefined,
          cache: "no-store", signal:controller.signal,
        },
      ).catch(() => null);
      const result = await response?.json().catch(() => null);
      if(!active)return;
      if(response?.status===403&&result?.subscriptionRequired===true){
        setBook(null);setCompiledReader(null);setLockedWorkId(typeof result.workId==="string"?result.workId:id);setSubscriptionRequired(true);setLoading(false);return;
      }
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
      setNewsletterTest(result.newsletterTest===true);
      setCanPreviewAudience(result.audiencePreviewAvailable===true);
      setCompiledReader(readable);
      const loc=result.localization;
      if(loc&&Array.isArray(loc.availableLocales)&&loc.availableLocales.every(isUiLocale)&&isUiLocale(loc.displayedLocale)&&isUiLocale(loc.sourceLocale)) setLocalization(loc);
      setBook(data);
      setLoading(false);
    };

    void load();
    return()=>{active=false;controller.abort();};
  }, [id,contentLang,audience]);

  if (loading) {
    return <main className="min-h-screen bg-white" />;
  }

  if(subscriptionRequired) {
    const copy=workSubscriptionCopy(uiLocale),href=registrationHref("subscribe",lockedWorkId??id);
    return <main lang={uiLocale} className="mx-auto max-w-md space-y-4 px-5 py-12 text-sm text-neutral-600">
      <ParariBrandTopBar href="/mypage" />
      <p>{copy.locked}</p>
      {href&&<JoinButtonLink href={href} className="block rounded-lg bg-neutral-900 px-4 py-3 text-center font-semibold text-white">{copy.subscribe}</JoinButtonLink>}
    </main>;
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
      {newsletterTest && <div role="status" className="mx-auto max-w-3xl px-4 py-2 text-center text-sm font-semibold bg-amber-50 text-amber-900">TEST • テスト発行（未発行）</div>}
      {hasPurchasedAccess ? (
        <div className="mx-auto max-w-[440px] px-2 pt-3">
          <div className="rounded-xl bg-emerald-50 px-3 py-2 text-xs font-semibold text-emerald-800">
            購入済みの作品です
          </div>
        </div>
      ) : null}

      <div lang={localization?.displayedLocale}>
      <PublicViewerShell
        key={book.id+":"+audience+":"+(localization?.displayedLocale??"original")}
        audienceControl={canPreviewAudience?<label className="flex items-center justify-center gap-2 py-2 text-xs text-neutral-600">{uiLocale==="ja"?"読者別表示確認（作者のみ）":"Reader preview (author only)"}<select aria-label="読者別表示確認 / Reader preview" value={audience} onChange={e=>setAudience(e.target.value as PanelAudience|"owner")} className="rounded border border-neutral-200 bg-white px-2 py-1"><option value="owner">{uiLocale==="ja"?"作者（すべて）":"Author (all)"}</option><option value="public">{uiLocale==="ja"?"一般読者":"Everyone"}</option><option value="subscriber">{uiLocale==="ja"?"購読者":"Subscriber"}</option><option value="paid">{uiLocale==="ja"?"有料購読者":"Paid subscriber"}</option></select></label>:undefined}
        content={book.content ?? ""}
        compiledReader={compiledReader}
        contentLanguageControl={localization && localization.availableLocales.length>1 ? <select aria-label="Content language / 本文の言語" className="h-9 max-w-[140px] rounded-full border border-neutral-200 bg-white px-2 text-xs font-semibold text-neutral-700 sm:max-w-[180px]" value={localization.displayedLocale} onChange={e=>{const value=e.target.value;if(!isUiLocale(value))return;const url=new URL(window.location.href);url.searchParams.set("contentLang",value);window.history.replaceState(window.history.state,"",url);setContentLang(value);}}>{contentLanguageOptions(localization.sourceLocale,localization.availableLocales,uiLocale).map(l=><option key={l.code} value={l.code}>{l.label}</option>)}</select> : undefined}
        renderMode={book.render_mode ?? null}
        physicalPagination={book.physical_pagination ?? false}
        newsletterTest={newsletterTest}
        bookId={book.id}
        ownerId={book.owner ?? null}
      />
      </div>
    </>
  );
}
