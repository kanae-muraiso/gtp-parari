// src/app/my/sales/page.tsx
// 2026-10-05 00:50 JST
// PART: PARARI sales management
// コメント:
// - 単発の作品販売とORGANIZERの月謝商品を管理する
// - 作品SSOT本文は変更しない
// - 販売条件はcommerce_productsに保存する

"use client";

import React from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";

import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import WorkSample from "@/components/parari/WorkSample";
import { MAX_PREVIEW_PAGES, type WorkPreview } from "@/lib/parari/sales/workPreview";
import { isBookLikeSsot } from "@/components/parari/viewer-v2/book/buildBookSheets";
import { isWebLikeSsot } from "@/components/parari/viewer-v2/web/webSsot";
import ManagementTabs from "@/components/parari/navigation/ManagementTabs";
import { supabase } from "@/lib/supabaseClient";

type Work = {
  id: string;
  title: string | null;
  visibility: string | null;
  is_public: boolean | null;
};

type Product = {
  id: string;
  name: string;
  description: string | null;
  work_id: string | null;
  amount: number | string;
  currency: string;
  billing_interval: "one_time" | "monthly";
  active: boolean;
  listing_visibility: "public" | "unlisted" | null;
  preview_page_count: number;
};

type SellerSubscription = {
  id: string;
  product_id: string;
  buyer_email: string | null;
  status: string;
  canceled_at: string | null;
  last_payment_at: string | null;
  billing_amount: number | string;
  billing_currency: string;
  created_at: string;
};

export default function SalesPage() {
  return (
    <React.Suspense fallback={<p role="status" className="p-6 text-sm text-slate-600">販売情報を読み込んでいます…</p>}>
      <SalesManagement />
    </React.Suspense>
  );
}

function SalesManagement() {
  const requestedWorkId = useSearchParams().get("workId")?.trim() || "";
  const requestedNewsletter = useSearchParams().get("newsletter")==="1";
  const handledWorkId = React.useRef("");
  const [salesLoaded, setSalesLoaded] = React.useState(false);
  const [works, setWorks] = React.useState<Work[]>([]);
  const [products, setProducts] = React.useState<Product[]>([]);
  const [subscriptions, setSubscriptions] =
    React.useState<SellerSubscription[]>([]);
  const [plan, setPlan] = React.useState("free");
  const [feeBps, setFeeBps] = React.useState(1000);
  const [canRecurring, setCanRecurring] = React.useState(false);
  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState("");
  const [copiedId, setCopiedId] = React.useState<string | null>(null);
  const [updatingProductId, setUpdatingProductId] =
    React.useState<string | null>(null);

  const [mode, setMode] =
    React.useState<"work" | "monthly">("work");
  const [workId, setWorkId] = React.useState("");
  const [name, setName] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [amount, setAmount] = React.useState("");
  const [listingVisibility, setListingVisibility] = React.useState<"public" | "unlisted">("unlisted");
  const [previewPageCount, setPreviewPageCount] = React.useState("1");
  const [preview, setPreview] = React.useState<WorkPreview | null>(null);
  const [previewing, setPreviewing] = React.useState(false);
  const [editingProduct, setEditingProduct] = React.useState<Product | null>(null);
  const [selectedFormat,setSelectedFormat] = React.useState<{id:string;format:"book"|"page"|"web"|"error"} | null>(null);
  const workFormat = selectedFormat?.id === workId ? selectedFormat.format : null;
  const isBook = workFormat === "book";
  const sampleCount = isBook ? Number(previewPageCount) : 1;
  const invalidCount = !Number.isInteger(sampleCount) || sampleCount < 1 || sampleCount > MAX_PREVIEW_PAGES;
  const canSample = workFormat === "book" || workFormat === "page";

  React.useEffect(()=>{
    if (!workId) return;
    let active = true;
    async function loadFormat() {
      const {data,error} = await supabase.from("parari_books").select("content").eq("id",workId).maybeSingle();
      if (!active) return;
      const source = data?.content ?? "";
      const format = error || !data ? "error" : isWebLikeSsot(source) ? "web" : isBookLikeSsot(source) ? "book" : "page";
      setSelectedFormat({id:workId,format});
    }
    void loadFormat();
    return ()=>{active=false;};
  },[workId]);

  const selectWork = React.useCallback((work?: Work) => {
    setWorkId(work?.id ?? "");
    setName(work?.title ?? "");
    setListingVisibility(work?.visibility==="public" || work?.is_public ? "public" : "unlisted");
    setPreviewPageCount("1");
    setPreview(null);
  }, []);

  async function loadPreview() {
    setPreviewing(true);
    setPreview(null);
    setMessage("");
    try {
      const {data:{session}} = await supabase.auth.getSession();
      if (!session) throw new Error("ログインが必要です。");
      const response = await fetch("/api/commerce/work-preview", {
        method:"POST",
        headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},
        body:JSON.stringify({workId,previewPageCount:sampleCount}),
      });
      const data = await response.json();
      if (!response.ok || !data.preview) throw new Error(data.message ?? "試し読みを取得できませんでした。");
      setPreview(data.preview);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "試し読みを取得できませんでした。");
    } finally {
      setPreviewing(false);
    }
  }

  const editWorkSale = React.useCallback((product: Product) => {
    setMode(product.billing_interval==="monthly"?"monthly":"work");
    setEditingProduct(product);
    setWorkId(product.work_id ?? "");
    setName(product.name);
    setDescription(product.description ?? "");
    setAmount(String(product.amount));
    setListingVisibility(product.listing_visibility ?? "unlisted");
    setPreviewPageCount(String(product.preview_page_count ?? 1));
    setPreview(null);
    document.getElementById("work-sale-form")?.scrollIntoView({block:"start"});
  }, []);

  const load = React.useCallback(async () => {
    setLoading(true);
    setMessage("");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!user || !session?.access_token) {
        setMessage("販売管理にはログインが必要です。");
        return;
      }

      const [
        worksResult,
        subscriptionResult,
        productResponse,
      ] = await Promise.all([
          supabase
            .from("parari_books")
            .select("id,title,visibility,is_public")
            .eq("owner", user.id)
            .or("is_deleted.is.null,is_deleted.eq.false")
            .order("updated_at", { ascending: false }),
          supabase
            .from("commerce_subscriptions")
            .select(
              "id,product_id,buyer_email,status,canceled_at,last_payment_at,billing_amount,billing_currency,created_at",
            )
            .eq("owner_user_id", user.id)
            .order("created_at", {
              ascending: false,
            }),
          fetch("/api/commerce/products", {
            headers: {
              Authorization:
                `Bearer ${session.access_token}`,
            },
            cache: "no-store",
          }),
        ]);

      if (worksResult.error) {
        throw worksResult.error;
      }

      setWorks((worksResult.data ?? []) as Work[]);

      const productResult =
        await productResponse.json().catch(() => null);

      if (!productResponse.ok || !productResult?.ok) {
        throw new Error(
          productResult?.message ??
            "販売商品を取得できませんでした。",
        );
      }

      setProducts(
        (productResult.products ?? []) as Product[],
      );

      setSalesLoaded(true);

      setPlan(
        productResult.plan?.effectivePlan ??
          "free",
      );
      setFeeBps(
        Number(
          productResult.plan?.salesFeeBps ??
            1000,
        ),
      );
      setCanRecurring(
        productResult.plan
          ?.canUseRecurringSales === true,
      );

      if (subscriptionResult.error) {
        console.warn(
          "[my/sales] subscriptions load failed:",
          subscriptionResult.error,
        );
        setSubscriptions([]);
      } else {
        setSubscriptions(
          (subscriptionResult.data ?? []) as SellerSubscription[],
        );
      }
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "販売情報を確認できませんでした。",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void load();
  }, [load]);

  React.useEffect(() => {
    if (!requestedWorkId) {
      handledWorkId.current = "";
      return;
    }
    if (!salesLoaded || loading || handledWorkId.current === requestedWorkId) return;
    handledWorkId.current = requestedWorkId;
    const work = works.find(item => item.id === requestedWorkId);
    if (!work) {
      setMessage("指定された作品は販売管理で開けません。");
      return;
    }

    const product = products.find(item => item.work_id === work.id && item.billing_interval === (requestedNewsletter?"monthly":"one_time"));
    if (product) {
      editWorkSale(product);
      return;
    }

    setMode(requestedNewsletter?"monthly":"work");
    setEditingProduct(null);
    selectWork(work);
    setAmount("");
    setDescription("");
  }, [editWorkSale, loading, products, requestedWorkId, requestedNewsletter, salesLoaded, selectWork, works]);

  async function saveProduct() {
    setSaving(true);
    setMessage("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error("ログイン情報を確認できませんでした。");
      }

      const price = Number(amount);

      if (!name.trim() || !Number.isFinite(price) || price <= 0) {
        throw new Error("商品名と正しい金額を入力してください。");
      }

      if ((mode === "work" || requestedNewsletter) && !workId) {
        throw new Error("販売する作品を選んでください。");
      }

      const response = await fetch(
        "/api/commerce/products",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization:
              `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            productId:editingProduct?.id,
            active:editingProduct?.active ?? true,
            listingVisibility:mode === "work" ? listingVisibility : undefined,
            previewPageCount:mode === "work" ? sampleCount : undefined,
            workId:
              mode === "work" || requestedNewsletter || editingProduct?.billing_interval==="monthly"
                ? workId || null
                : null,
            name: name.trim(),
            description:
              description.trim() || null,
            amount: price,
            currency: "JPY",
            billingInterval:
              mode === "monthly"
                ? "monthly"
                : "one_time",
          }),
        },
      );

      const result =
        await response.json().catch(() => null);

      if (!response.ok || !result?.ok) {
        throw new Error(
          result?.message ??
            "商品を保存できませんでした。",
        );
      }

      setEditingProduct(null);
      setPreview(null);
      setMode("work");
      setWorkId("");
      setName("");
      setDescription("");
      setAmount("");
      setMessage("販売商品を作成しました。");
      await load();
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "商品を保存できませんでした。",
      );
    } finally {
      setSaving(false);
    }
  }

  async function toggleProductActive(
    product: Product,
  ) {
    const nextActive = !product.active;
    const confirmed =
      nextActive ||
      window.confirm(
        product.billing_interval === "monthly"
          ? "新規の月謝・定期申込を停止しますか？\n既存の定期契約者への自動課金は継続します。"
          : "この商品の新規販売を停止しますか？\n購入済みの方の閲覧権は維持されます。",
      );

    if (!confirmed) return;

    setUpdatingProductId(product.id);
    setMessage("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error(
          "ログイン情報を確認できませんでした。",
        );
      }

      const response = await fetch(
        "/api/commerce/products",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization:
              `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            productId: product.id,
            workId: product.work_id,
            name: product.name,
            description:
              product.description,
            amount:
              Number(product.amount),
            currency:
              product.currency,
            billingInterval:
              product.billing_interval,
            active: nextActive,
          }),
        },
      );

      const result =
        await response.json().catch(() => null);

      if (!response.ok || !result?.ok) {
        throw new Error(
          result?.message ??
            "販売状態を変更できませんでした。",
        );
      }

      setProducts((current) =>
        current.map((item) =>
          item.id === product.id
            ? {
                ...item,
                active: nextActive,
              }
            : item,
        ),
      );

      setMessage(
        nextActive
          ? "販売を再開しました。"
          : "新規販売を停止しました。",
      );
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "販売状態を変更できませんでした。",
      );
    } finally {
      setUpdatingProductId(null);
    }
  }

  async function copyUrl(productId: string) {
    const url =
      `${window.location.origin}/buy/${productId}`;

    try {
      await navigator.clipboard.writeText(url);
      setCopiedId(productId);
      window.setTimeout(() => {
        setCopiedId((current) =>
          current === productId ? null : current,
        );
      }, 1600);
    } catch {
      window.prompt("このURLをコピーしてください", url);
    }
  }

  return (
    <main className="min-h-screen bg-neutral-50 text-slate-900">
      <div className="mx-auto w-full max-w-[768px] px-4 py-6 sm:px-6 sm:py-8">
        <MyAreaHeader title="販売管理" area="studio" navigation={<ManagementTabs active="sales" embedded />} />

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.15fr]">
          <section id="work-sale-form" className="rounded-3xl bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold tracking-[0.18em] text-slate-400">
              NEW PRODUCT
            </p>
            <h1 className="mt-2 text-2xl font-bold">
              {editingProduct ? "販売設定を編集" : "販売する"}
            </h1>

            <div className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm leading-7 text-slate-600">
              現在のプラン：
              <strong className="ml-1 text-slate-900">
                {plan.toUpperCase()}
              </strong>
              <br />
              販売手数料：
              <strong className="ml-1 text-slate-900">
                {feeBps / 100}%
              </strong>
            </div>

            <div className="mt-6 grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
              <button
                type="button"
                disabled={Boolean(editingProduct) || previewing || requestedNewsletter}
                onClick={() => setMode("work")}
                className={`rounded-xl px-3 py-2 text-sm font-bold ${mode === "work" ? "bg-white shadow-sm" : "text-slate-500"}`}
              >
                作品
              </button>
              <button
                type="button"
                disabled={Boolean(editingProduct) || previewing}
                onClick={() => setMode("monthly")}
                className={`rounded-xl px-3 py-2 text-sm font-bold ${mode === "monthly" ? "bg-white shadow-sm" : "text-slate-500"}`}
              >
                月謝・定期
              </button>
            </div>

            {mode === "monthly" && !canRecurring ? (
              <div className="mt-5 rounded-2xl bg-amber-50 p-4 text-sm leading-7 text-amber-900">
                月謝・定期サービスはOrganizerから利用できます。
                <div className="mt-2">
                  <Link
                    href="/billing"
                    className="font-bold underline"
                  >
                    Organizerを見る
                  </Link>
                </div>
              </div>
            ) : null}

            <div className="mt-5 space-y-4">
              {mode==="monthly"&&workId&&(requestedNewsletter||editingProduct?.work_id)&&<p className="text-sm text-slate-700">NEWSLETTER：{works.find(w=>w.id===workId)?.title||"定期購読"}</p>}
              {mode === "work" ? (
                <>
                <div className="rounded-2xl bg-amber-50 p-4 text-xs leading-6 text-amber-900">
                  販売中は、誰でも試し読みでき、購入した人は全文を読めます。公開範囲は試し読み・購入ページに適用されます。
                </div>
                <label className="block">
                  <span className="text-sm font-bold">
                    販売する作品
                  </span>
                  <select
                    value={workId}
                    disabled={Boolean(editingProduct) || previewing}
                    onChange={event=>selectWork(works.find(work=>work.id===event.target.value))}
                    className="mt-2 w-full rounded-xl border border-slate-200 bg-white px-3 py-3 text-sm"
                  >
                    <option value="">
                      作品を選択
                    </option>
                    {works.map((work) => (
                      <option
                        key={work.id}
                        value={work.id}
                      >
                        {work.title || "Untitled"}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="block">
                  <span className="text-sm font-bold">試し読み・購入ページの公開範囲</span>
                  <select value={listingVisibility} onChange={event=>setListingVisibility(event.target.value === "public" ? "public" : "unlisted")}
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm">
                    <option value="unlisted">限定公開（URLを知っている人）</option>
                    <option value="public">公開（プロフィール掲載時は作品検索の対象）</option>
                  </select>
                </label>
                {isBook ? <label className="block">
                  <span className="text-sm font-bold">試し読みの範囲（先頭から何PAGEまで）</span>
                  <input type="number" min={1} max={MAX_PREVIEW_PAGES} value={previewPageCount} disabled={previewing}
                    onChange={event=>{setPreviewPageCount(event.target.value);setPreview(null);}}
                    className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm" />
                </label> : workFormat==="page" ? <p className="text-sm text-slate-600">PAGE作品は本文の先頭約200字を試し読みできます。</p> : null}
                {workFormat==="web" && <p role="status" className="text-sm text-slate-600">試し読み販売はBOOKとPAGEが対象です。</p>}
                {workFormat==="error" && <p role="status" className="text-sm text-slate-600">作品形式を確認できませんでした。</p>}
                <button type="button" disabled={!canSample || invalidCount || previewing}
                  onClick={()=>void loadPreview()} className="rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:opacity-40">
                  {previewing ? "試し読みを作成中…" : "読者に見える試し読みを確認"}
                </button>
                {preview && <>
                  <p className="text-xs text-slate-600">設定した範囲に本文全体が収まる作品は、試し読みで全文を表示できます。</p>
                  <WorkSample preview={preview} />
                </>}
                </>
              ) : null}

              <label className="block">
                <span className="text-sm font-bold">
                  商品名
                </span>
                <input
                  value={name}
                  onChange={(event) =>
                    setName(event.target.value)
                  }
                  placeholder={
                    mode === "monthly"
                      ? "例：季節のお花教室 月謝"
                      : "販売タイトル"
                  }
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                />
              </label>

              <label className="block">
                <span className="text-sm font-bold">
                  説明（任意）
                </span>
                <textarea
                  value={description}
                  onChange={(event) =>
                    setDescription(event.target.value)
                  }
                  rows={3}
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                />
              </label>

              <label className="block">
                <span className="text-sm font-bold">
                  {mode === "monthly"
                    ? "月額"
                    : "価格"}
                  （円）
                </span>
                <input
                  inputMode="numeric"
                  value={amount}
                  onChange={(event) =>
                    setAmount(event.target.value)
                  }
                  placeholder="5000"
                  className="mt-2 w-full rounded-xl border border-slate-200 px-3 py-3 text-sm"
                />
              </label>

              <button
                type="button"
                disabled={
                  saving || previewing || (requestedNewsletter && !workId) || (mode === "work" && (!canSample || invalidCount)) ||
                  (mode === "monthly" &&
                    !canRecurring)
                }
                onClick={() => {
                  void saveProduct();
                }}
                className="w-full rounded-xl bg-slate-950 px-4 py-3 text-sm font-bold text-white disabled:opacity-40"
              >
                {saving
                  ? "保存しています…"
                  : editingProduct ? "販売設定を保存" : "販売を開始"}
              </button>
              {editingProduct && <button type="button" className="text-sm underline" onClick={()=>{
                setEditingProduct(null);selectWork(requestedNewsletter?works.find(w=>w.id===requestedWorkId):undefined);setDescription("");setAmount("");
              }}>編集をやめる</button>}
            </div>
          </section>

          <section className="rounded-3xl bg-white p-6 shadow-sm">
            <p className="text-xs font-semibold tracking-[0.18em] text-slate-400">
              PRODUCTS
            </p>
            <h2 className="mt-2 text-2xl font-bold">
              商品
            </h2>

            {loading ? (
              <p className="mt-6 text-sm text-slate-500">
                読み込んでいます…
              </p>
            ) : products.length === 0 ? (
              <p className="mt-6 text-sm text-slate-500">
                まだ販売商品はありません。
              </p>
            ) : (
              <div className="mt-6 space-y-3">
                {products.map((product) => (
                  <article
                    key={product.id}
                    className="rounded-2xl border border-slate-200 p-4"
                  >
                    <div className="flex items-start justify-between gap-4">
                      <div>
                        <div className="font-bold">
                          {product.name}
                        </div>
                        <div className="mt-1 text-sm text-slate-500">
                          ¥{Number(product.amount).toLocaleString("ja-JP")}
                          {product.billing_interval === "monthly"
                            ? " / 月"
                            : ""}
                        </div>
                      </div>
                      <div className="flex flex-col items-end gap-2">
                        <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-600">
                          {product.billing_interval === "monthly"
                            ? "定期"
                            : "単発"}
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold ${
                            product.active
                              ? "bg-emerald-50 text-emerald-700"
                              : "bg-slate-100 text-slate-500"
                          }`}
                        >
                          {product.active
                            ? "販売中"
                            : "停止中"}
                        </span>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {product.work_id && <button type="button" onClick={()=>editWorkSale(product)}
                        className="rounded-full border border-slate-300 px-3 py-2 text-xs font-bold">{product.billing_interval==="monthly"?"商品・料金設定":"試し読み設定"}</button>}
                      {product.active ? (
                        <Link
                          href={`/buy/${product.id}`}
                          className="rounded-full border border-slate-300 px-3 py-2 text-xs font-bold"
                        >
                          購入ページを見る
                        </Link>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => {
                          void copyUrl(product.id);
                        }}
                        className="rounded-full border border-slate-300 px-3 py-2 text-xs font-bold"
                      >
                        {copiedId === product.id
                          ? "コピーしました"
                          : "URLをコピー"}
                      </button>
                      <button
                        type="button"
                        disabled={
                          updatingProductId ===
                          product.id
                        }
                        onClick={() => {
                          void toggleProductActive(
                            product,
                          );
                        }}
                        className="rounded-full border border-slate-300 px-3 py-2 text-xs font-bold disabled:opacity-40"
                      >
                        {updatingProductId ===
                        product.id
                          ? "変更中…"
                          : product.active
                            ? "販売を停止"
                            : "販売を再開"}
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>

        <section className="mt-6 rounded-3xl bg-white p-6 shadow-sm">
          <p className="text-xs font-semibold tracking-[0.18em] text-slate-400">
            RECURRING CUSTOMERS
          </p>
          <h2 className="mt-2 text-2xl font-bold">
            定期契約者
          </h2>
          <p className="mt-2 text-sm leading-7 text-slate-500">
            月謝・定期サービスの契約者と現在の状態を確認できます。表示するメールは取引時の記録で、販促メールの許諾とは異なります。
          </p>

          {subscriptions.length === 0 ? (
            <p className="mt-6 rounded-2xl bg-slate-50 p-5 text-sm text-slate-500">
              まだ定期契約者はいません。
            </p>
          ) : (
            <div className="mt-6 overflow-x-auto">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="border-b border-slate-200 text-xs text-slate-400">
                  <tr>
                    <th className="px-3 py-3 font-semibold">
                      サービス
                    </th>
                    <th className="px-3 py-3 font-semibold">
                      契約者
                    </th>
                    <th className="px-3 py-3 font-semibold">
                      状態
                    </th>
                    <th className="px-3 py-3 font-semibold">
                      最終決済
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {subscriptions.map((subscription) => {
                    const product =
                      products.find(
                        (item) =>
                          item.id ===
                          subscription.product_id,
                      );
                    const status =
                      String(
                        subscription.status ?? "",
                      ).toUpperCase();

                    return (
                      <tr
                        key={subscription.id}
                        className="border-b border-slate-100"
                      >
                        <td className="px-3 py-4 font-semibold text-slate-900">
                          <div>
                            {product?.name ??
                              "定期サービス"}
                          </div>
                          <div className="mt-1 text-xs font-normal text-slate-500">
                            ¥{Number(
                              subscription.billing_amount,
                            ).toLocaleString(
                              "ja-JP",
                            )} / 月
                          </div>
                        </td>
                        <td className="px-3 py-4 text-slate-600">
                          {subscription.buyer_email ??
                            "メール未確認"}
                        </td>
                        <td className="px-3 py-4 text-slate-600">
                          {subscription.canceled_at
                            ? "解約予定"
                            : status === "ACTIVE"
                              ? "継続中"
                              : status || "確認中"}
                        </td>
                        <td className="px-3 py-4 text-slate-500">
                          {subscription.last_payment_at
                            ? new Date(
                                subscription.last_payment_at,
                              ).toLocaleDateString(
                                "ja-JP",
                              )
                            : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        {message ? (
          <p className="mt-5 rounded-2xl bg-white px-4 py-3 text-sm text-slate-700 shadow-sm">
            {message}
          </p>
        ) : null}
      </div>
    </main>
  );
}
