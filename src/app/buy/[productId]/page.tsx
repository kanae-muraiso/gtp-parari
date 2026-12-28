// src/app/buy/[productId]/page.tsx
// 2026-10-05 00:50 JST
// PART: Public commerce checkout page
// コメント:
// - 商品情報のみ公開し、作品SSOTはここへ渡さない
// - 購入開始時だけPARARIログインを要求する
// - 決済画面はSquareのホスト画面を使う

"use client";

import React from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";

import WorkSample from "@/components/parari/WorkSample";
import type { WorkPreview } from "@/lib/parari/sales/workPreview";
import { supabase } from "@/lib/supabaseClient";
import { newsletterContactHref } from "@/lib/parari/customerContacts/newsletterContactLinks";
import { newsletterContactCopy } from "@/lib/parari/customerContacts/newsletterContactCopy";
import {fetchAccessButtonReadHref} from "@/lib/parari/workAccess/buttonReadLink";
import {useSubscriptionSession} from "@/components/parari/workSubscriptions/useSubscriptionSession";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";
import {localizedHref} from "@/lib/parari/i18n/locale";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";

type Product = {
  id: string;
  name: string;
  description: string | null;
  amount: number | string;
  currency: string;
  billing_interval: "one_time" | "monthly";
  work_id: string | null;
};

export default function BuyProductPage() {
  const params =
    useParams<{ productId: string }>();
  const searchParams = useSearchParams();
  const productId =
    params?.productId ?? "";

  const {locale}=usePreferredUiLocale("ja");
  const contact=newsletterContactCopy(locale);
  const {token,isCurrent}=useSubscriptionSession(true);
  const returnedFromPayment = searchParams.get("purchase") === "return";
  const [preview, setPreview] = React.useState<WorkPreview | null>(null);
  const [canRead, setCanRead] = React.useState(false);
  const [newsletterSubscriber,setNewsletterSubscriber]=React.useState(false);
  const [product, setProduct] =
    React.useState<Product | null>(null);
  const [loading, setLoading] =
    React.useState(true);
  const [viewKey,setViewKey]=React.useState<{token:string|null;productId:string;returned:boolean}|null>(null);
  const currentView=!!viewKey&&viewKey.token===token&&viewKey.productId===productId&&viewKey.returned===returnedFromPayment;
  const [checkingOut, setCheckingOut] =
    React.useState(false);
  const [message, setMessage] =
    React.useState("");

  React.useEffect(() => {
    if(token===undefined)return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const controller = new AbortController();
    setLoading(true);
    setViewKey(null);
    setProduct(null);
    setPreview(null);
    setCanRead(false);
    setNewsletterSubscriber(false);
    setMessage("");

    async function load(attempt = 0) {
      try {
        if (cancelled||(token&&!isCurrent(token))) return;
        const response = await fetch(`/api/commerce/listing/${encodeURIComponent(productId)}`, {
          headers:token ? {Authorization:`Bearer ${token}`} : undefined,
          signal:controller.signal,
        });
        if (!response.ok) throw new Error("この販売ページは現在利用できません。");
        const result = await response.json();
        if (cancelled||(token&&!isCurrent(token))) return;
        setProduct(result.product);
        setPreview(result.preview);
        setCanRead(result.canRead);
        setNewsletterSubscriber(result.newsletterSubscriber===true);
        if (returnedFromPayment && token && result.product.work_id && !result.canRead && attempt < 15) {
          timer = setTimeout(()=>void load(attempt+1),2000);
        }else if(returnedFromPayment&&token&&result.canRead&&result.product.billing_interval==="one_time"&&result.product.work_id){
          // A Square return is not evidence of a purchase. Only a current
          // authorized ordinary-work grant can trigger automatic forwarding.
          const read=await fetchAccessButtonReadHref("/buy/"+productId,token,controller.signal).catch(()=>null);
          if(!cancelled&&isCurrent(token)&&read==="/p/"+result.product.work_id)window.location.replace(localizedHref(read,locale));
        }
      } catch (error) {
        if (!cancelled&&(!token||isCurrent(token))) setMessage(error instanceof Error ? error.message : "商品を取得できませんでした。");
      } finally {
        if (!cancelled&&(!token||isCurrent(token))) {setViewKey({token,productId,returned:returnedFromPayment});setLoading(false);}
      }
    }
    if (productId) void load();
    else {setViewKey({token,productId,returned:returnedFromPayment});setLoading(false);}
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timer);
    };
  }, [productId,returnedFromPayment,token,locale]);

  async function checkout() {
    setCheckingOut(true);
    setMessage("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        window.location.assign(`/login?returnTo=${encodeURIComponent(`/buy/${productId}`)}`);
        return;
      }

      const response = await fetch(
        "/api/commerce/checkout",
        {
          method: "POST",
          headers: {
            "Content-Type":
              "application/json",
            Authorization:
              `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            productId,
          }),
        },
      );

      const result =
        await response.json().catch(() => null);

      if (
        !response.ok ||
        !result?.ok ||
        !result.url
      ) {
        throw new Error(
          result?.message ??
            "決済を開始できませんでした。",
        );
      }

      window.location.assign(result.url);
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "決済を開始できませんでした。",
      );
    } finally {
      setCheckingOut(false);
    }
  }

  const newsletterManageHref=newsletterSubscriber&&product?.work_id?newsletterContactHref(product.work_id,"manage","/p/"+product.work_id,locale):null;
  return (
    <main className="min-h-screen bg-neutral-50 px-4 py-10 text-slate-900">
      <div className="mx-auto max-w-xl">
        <div className="rounded-3xl bg-white p-7 shadow-sm sm:p-9">
          <div className="text-xs font-bold tracking-[0.18em] text-slate-400">
            PARARI
          </div>

          {loading || !currentView ? (
            <p className="mt-8 text-sm text-slate-500">
              読み込んでいます…
            </p>
          ) : product ? (
            <>
              <h1 className="mt-4 text-3xl font-bold tracking-tight">
                {product.name}
              </h1>

              {product.description ? (
                <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-slate-600">
                  {product.description}
                </p>
              ) : null}

              {preview && <WorkSample preview={preview} />}

              <div className="mt-7 rounded-2xl bg-slate-50 p-5">
                <div className="text-3xl font-bold">
                  ¥{Number(product.amount).toLocaleString("ja-JP")}
                  {product.billing_interval === "monthly" ? (
                    <span className="ml-1 text-sm font-medium text-slate-500">
                      / 月
                    </span>
                  ) : null}
                </div>

                {product.billing_interval === "monthly" ? (
                  <p className="mt-2 text-xs leading-6 text-slate-500">
                    Squareで毎月自動決済されます。解約後は以降の自動決済が停止します。
                  </p>
                ) : null}
              </div>

              <div className="mt-4 text-sm leading-7">
                <Link className="font-semibold text-sky-800 underline" href={`/seller-info?productId=${encodeURIComponent(productId)}`}>
                  販売者情報・特定商取引法に基づく表記・個人情報の取扱い
                </Link>
              </div>

              {returnedFromPayment && !canRead ? (
                <div className="mt-5 rounded-2xl bg-emerald-50 p-4 text-sm leading-7 text-emerald-900">
                  Squareでのお手続きから戻りました。決済反映には少し時間差が生じる場合があります。
                </div>
              ) : null}

              {canRead && product.work_id ? (
                <div className="mt-7 space-y-3">
                  {newsletterManageHref&&<><p className="text-sm leading-6 text-slate-600">{contact.purpose}</p><Link href={newsletterManageHref} className="inline-block rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-bold text-white">{contact.settings}</Link></>}
                  <Link href={`/p/${product.work_id}`} className={newsletterManageHref?"block text-sm underline":"inline-block rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-bold text-white"}>{product.billing_interval==="one_time"?accessButtonCopy[locale].read:"続きを読む"}</Link>
                </div>
              ) : <button
                type="button"
                disabled={checkingOut}
                onClick={() => {
                  void checkout();
                }}
                className="mt-7 w-full rounded-xl bg-slate-950 px-5 py-3.5 text-sm font-bold text-white disabled:opacity-40"
              >
                {checkingOut
                  ? "Squareを開いています…"
                  : product.billing_interval === "monthly"
                    ? "月額で申し込む"
                    : "購入する"}
              </button>}

              {message ? (
                <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900">
                  {message}
                </p>
              ) : null}
            </>
          ) : (
            <p className="mt-8 text-sm text-slate-600">
              {message ||
                "商品が見つかりませんでした。"}
            </p>
          )}

          <div className="mt-8 text-center">
            <Link
              href="/"
              className="text-xs text-slate-500 underline"
            >
              PARARIへ
            </Link>
          </div>
        </div>
      </div>
    </main>
  );
}
