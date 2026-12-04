"use client";

import { useEffect, useState } from "react";
import { classRequest } from "@/lib/classRequests";
import { defaultClassSlotSettings, describeClassProduct, maxClassParticipationGuideLength, type ClassSlotDefaults, type ClassProduct, type NamedClassProduct } from "@/lib/classProduct";
import { classParticipationFormat } from "@/lib/classBusinessFront";
import { compareClassWeeklySchedule, type SchoolClass } from "@/lib/classes";
import {defaultServiceLabels,type ServiceLabels} from "@/lib/classServiceLabels";

const field = "block min-h-11 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base";
const panel = "grid gap-4 rounded-2xl border border-neutral-200 bg-white p-5";
const button = "w-fit min-h-11 rounded-lg bg-neutral-900 px-4 py-2 text-base text-white disabled:opacity-50";
const standardDurations = [30, 60, 90, 120, 150, 180];

export default function ClassProductPanel({ classes, initialProduct, initialClass, onSaved, onSaveError, onDraftChange, allowProductSelection = true,labels=defaultServiceLabels,legacySettings }: {
  classes: SchoolClass[]; initialProduct?: string | null; initialClass?: string; onSaved?: (id: string) => void; onSaveError?: () => void; onDraftChange?: () => void; allowProductSelection?: boolean; labels?:ServiceLabels; legacySettings?:Partial<ClassProduct>;
}) {
  const [product, setProduct] = useState<ClassProduct | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const [retry, setRetry] = useState(0);
  const [products, setProducts] = useState<NamedClassProduct[]>([]);
  const [productId, setProductId] = useState("");
  const [name, setName] = useState("");
  const base: ClassProduct = { applicationRoute: "direct", reviewPolicy: "operator", testPolicy: "none", termsRequired: false,
    termsText: "", paymentMethods: [], paymentInstructions: "", classIds: [], description: "", capacity: 10, monthlyFee: 0, monthlyVisits: 4,
    booking: "fixed", extraFee: null, makeup: "none", makeupExpiry: "next_month" };

  useEffect(() => {
    const request = new AbortController();
    void classRequest<{ design: ClassProduct | null; products: NamedClassProduct[] }>("?product=1", undefined, request.signal)
      .then(({ design, products }) => {
        if (request.signal.aborted) return;
        const initial = products.find(item => item.id === initialProduct);
        setProducts(products);
        setProductId(initial?.id ?? "");
        setName(initial?.name ?? "");
        setProduct(initial ? { ...legacySettings, ...initial.design } : { ...(initialClass && design?.classIds.includes(initialClass) ? design : base),
          classIds: initialClass ? [initialClass] : [] });
      }).catch(cause => { if (!request.signal.aborted) setError(cause.message); });
    return () => request.abort();
  }, [initialProduct, initialClass, retry, legacySettings]);

  if (!product) return <section className={panel}>
    <p role={error ? "alert" : "status"}>{error || "コース設定を読み込んでいます…"}</p>
    {error && <button className={button} onClick={() => { setError(""); setRetry(value => value + 1); }}>再読み込み</button>}
  </section>;

  function patch<K extends keyof ClassProduct>(key: K, value: ClassProduct[K]) {
    setProduct(current => current ? { ...current, [key]: value } : current);
    setSaved(false);
  }
  const slotDefaults = product.slotDefaults ?? defaultClassSlotSettings;
  function patchSlotDefaults(values: Partial<ClassSlotDefaults>) {
    patch("slotDefaults", { ...slotDefaults, ...values });
  }
  const available = classes.filter(item => !item.product_id || item.product_id === productId).sort(compareClassWeeklySchedule);
  const selected = available.filter(item => product.classIds.includes(item.id));
  return <form className={panel} onChange={onDraftChange} onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const id = productId || crypto.randomUUID();
      setProductId(id);
      const normalized:ClassProduct={...legacySettings,...product,
        applicationRoute:product.applicationRoute??legacySettings?.applicationRoute??"direct",
        reviewPolicy:product.reviewPolicy??legacySettings?.reviewPolicy??"operator",
        testPolicy:product.testPolicy??legacySettings?.testPolicy??"none",
        termsRequired:product.termsRequired??legacySettings?.termsRequired??false,
        termsText:product.termsText??legacySettings?.termsText??"",
        paymentMethods:product.paymentMethods?.length?product.paymentMethods:legacySettings?.paymentMethods?.length?legacySettings.paymentMethods:(product.walkInFee!=null||product.monthlyFee>0?["onsite"]:[])};
      const result = await classRequest<{ design: ClassProduct }>("", { action: "saveContentProduct", productId: id, name,
        design: { ...normalized, slotDefaults, classIds: selected.map(item => item.id) } });
      setProducts(current => [...current.filter(item => item.id !== id), { id, name, design: result.design }]);
      onSaved?.(id);
      setProduct(result.design);
      setSaved(true);
    } catch (cause) { onSaveError?.(); setError(cause instanceof Error ? cause.message : "保存できませんでした。"); }
    finally { setBusy(false); }
  }}>
    {allowProductSelection&&<h3 className="font-bold">{labels.course}設定</h3>}
    <fieldset disabled={busy} className="grid min-w-0 gap-4">
      {allowProductSelection && <label>{labels.course}を選ぶ<select className={field} value={products.some(item => item.id === productId) ? productId : ""} onChange={event => {
        const existing = products.find(item => item.id === event.target.value);
        setProductId(existing?.id ?? ""); setName(existing?.name ?? ""); setProduct(existing?.design ?? base); setSaved(false);
      }}>
        <option value="">新しい{labels.course}</option>{products.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
      </select></label>}
      <fieldset className="grid gap-3 border-b border-neutral-200 pb-4"><legend className="mb-2 font-bold text-lg">内容・対象</legend>
      <label>{labels.course}名<input className={field} value={name} required maxLength={120} placeholder="中学英語 / 初級など"
        onChange={event => { setName(event.target.value); setSaved(false); }} /></label>
      <label>受講対象<select name="classAudience" className={field} required value={product.audience ?? ""}
        onChange={event => patch("audience", event.target.value as ClassProduct["audience"])}>
        <option value="">受講対象を選んでください</option><option value="adult">成人向け</option><option value="minor">未成年向け</option>
      </select></label>
      <p className="text-sm text-neutral-600">申込書はこの設定を引き継ぎます。未成年向けは保護者の氏名・メール・電話・住所が必須になり、連絡は本人と保護者の両方に届きます。</p>
      <label>内容<textarea className={field} rows={3} maxLength={1000} value={product.description} onChange={event => patch("description", event.target.value)} /></label>
      {product.walkInFee == null && <label className="grid gap-1">参加案内（任意）
        <textarea className={field} rows={4} maxLength={maxClassParticipationGuideLength}
          value={product.participationGuide ?? ""} onChange={event => patch("participationGuide", event.target.value)} />
        <span className="text-sm text-neutral-600">持ち物や初日の流れなどを、入会後の受講者ページと入会確定メールで案内できます。</span>
      </label>}
      </fieldset>
      <fieldset className="grid gap-3 border-b border-neutral-200 pb-4"><legend className="mb-2 font-bold text-lg">申込・確認の設計</legend>
        <label>申込経路<select className={field} value={product.applicationRoute ?? "direct"}
          onChange={event => patch("applicationRoute", event.target.value as NonNullable<ClassProduct["applicationRoute"]>)}>
          <option value="direct">募集案内から直接申し込む</option>
          <option value="briefing_then_apply">体験・説明会を経て申し込む</option>
        </select></label>
        <label>申込後の確認<select className={field} value={product.reviewPolicy ?? "operator"}
          onChange={event => patch("reviewPolicy", event.target.value as NonNullable<ClassProduct["reviewPolicy"]>)}>
          <option value="automatic">自動で受付を確定する</option><option value="operator">運営者が内容を確認する</option>
        </select></label>
        <label>テスト<select className={field} value={product.testPolicy ?? "none"}
          onChange={event => patch("testPolicy", event.target.value as NonNullable<ClassProduct["testPolicy"]>)}>
          <option value="none">テストなし</option><option value="optional">希望者にテストを案内する</option><option value="required">テスト後に申込を確定する</option>
        </select></label>
        <label>決済方法<select className={field} value={product.paymentMethods?.[0] ?? ((product.walkInFee??product.monthlyFee)>0?"onsite":"free")}
          onChange={event => patch("paymentMethods", event.target.value==="free"?[]:[event.target.value as "onsite" | "bank_transfer" | "credit_card"])}>
          <option value="free" disabled={(product.walkInFee??product.monthlyFee)>0}>無料・決済なし</option><option value="onsite">現地払い</option><option value="bank_transfer">銀行振込</option><option value="credit_card">クレジットカード決済</option>
        </select></label>
        {product.paymentMethods?.[0] === "bank_transfer" && <label>振込先・支払期限の案内<textarea className={field} rows={4} maxLength={2000} required
          placeholder="金融機関名・支店・口座種別・口座番号・名義・振込期限を記入"
          value={product.paymentInstructions ?? ""} onChange={event => patch("paymentInstructions", event.target.value)} />
          <span className="text-sm text-neutral-600">申込後の画面と確認メールに表示します。入金確認後に名簿登録できます。</span>
        </label>}
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" checked={product.termsRequired ?? false}
          onChange={event => patch("termsRequired", event.target.checked)} /> 申込時に規約への同意を必須にする</label>
        {product.termsRequired&&<label>規約<textarea className={field} rows={5} maxLength={8000} required value={product.termsText ?? ""}
          onChange={event => patch("termsText", event.target.value)} /></label>}
        <p className="text-sm text-neutral-600">募集フローと申込画面は、ここで決めた申込経路・確認・テスト・決済・規約を使います。</p>
      </fieldset>
      <fieldset className="grid gap-3 border-b border-neutral-200 pb-4"><legend className="mb-2 font-bold text-lg">開催・通い方</legend>
      <fieldset className="grid gap-2"><legend className="mb-1 text-sm font-medium">同じ内容を教える{labels.class}</legend>
        {available.map(item => <label key={item.id} className="text-sm">
          <input type="checkbox" checked={product.classIds.includes(item.id)} onChange={event => patch("classIds",
            event.target.checked ? [...product.classIds, item.id] : product.classIds.filter(id => id !== item.id))} /> {item.name} · {item.starts_at.slice(0, 5)}{item.location ? " · " + item.location : ""}
        </label>)}
      </fieldset>
      <label>通い方<select className={field} value={classParticipationFormat(product)} onChange={event => {
        const value = event.target.value;
        setSaved(false);
        setProduct(current => current ? { ...current, walkInFee: null,
          booking: value === "open" ? "flexible" : current.booking === "multiple" ? "multiple" : "fixed" } : current);
      }}>
        <option value="open">好きな回を予約する</option><option value="fixed">決まった枠に通う</option>
      </select></label>
      {product.walkInFee != null && <div className="grid gap-2 text-sm">
        <p>現在は予約不要の当日参加で案内中です。</p>
        <button className="w-fit underline" type="button" onClick={() => {
          onDraftChange?.();
          setProduct({ ...product, booking: "flexible", walkInFee: null });
          setSaved(false);
        }}>都度予約に切り替える</button>
      </div>}
      {product.booking === "multiple" && <p className="text-sm text-neutral-600">登録済みの複数枠は名簿で確認できます。</p>}
      <fieldset className="grid gap-2">
        <legend className="mb-2 text-sm font-semibold">予約・開催の標準設定</legend>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>所要時間<select className={field} required
            value={standardDurations.includes(slotDefaults.duration) ? String(slotDefaults.duration) : "custom"}
            onChange={event => {
              if (event.target.value !== "custom") patchSlotDefaults({ duration: Number(event.target.value) });
            }}>
            {standardDurations.map(minutes => <option key={minutes} value={minutes}>{minutes < 60 ? minutes + "分" : Math.floor(minutes / 60) + "時間" + (minutes % 60 ? "30分" : "")}</option>)}
            <option value="custom">3時間より長い時間を設定</option>
          </select>
          {slotDefaults.duration > 180 || !standardDurations.includes(slotDefaults.duration) ? <input aria-label="3時間を超える所要時間（30分単位）"
            className={field} type="number" min={210} max={480} step={30} required
            value={slotDefaults.duration || ""} onChange={event => patchSlotDefaults({ duration: Number(event.target.value) })} /> : null}
          </label>
          <label>方法<select className={field} value={slotDefaults.delivery}
            onChange={event => patchSlotDefaults({ delivery: event.target.value as ClassSlotDefaults["delivery"] })}>
            <option value="onsite">対面</option><option value="online">オンライン</option><option value="hybrid">対面とオンライン</option>
          </select></label>
          {slotDefaults.delivery !== "online" && <label>会場<input className={field} maxLength={200} required={slotDefaults.delivery === "hybrid"}
            value={slotDefaults.location} onChange={event => patchSlotDefaults({ location: event.target.value })} /></label>}
        </div>
        <p className="text-sm text-neutral-600">新しいクラスや開催頻度に、ここで設定した内容と{product.walkInFee != null ? "基本参加費" : "月謝"}を使います。</p>
      </fieldset>
      </fieldset>
      <fieldset className="grid gap-3 border-b border-neutral-200 pb-4"><legend className="mb-2 font-bold text-lg">料金・定員</legend>
      {product.walkInFee != null ? <>
        <label>当日の基本参加費（円）<input className={field} type="number" min={0} max={1000000} required
          value={product.walkInFee} onChange={event => patch("walkInFee", Number(event.target.value))} /></label>
        <p className="text-sm">保存すると、事業名・クラス名・日程・会場・参加費を案内ページに掲載します。</p>
      </> : <>
      <div className="grid gap-3 sm:grid-cols-3">
        <label>各回の定員<input className={field} type="number" min={1} max={1000} required value={product.capacity || ""} onChange={event => patch("capacity", Number(event.target.value))} /></label>
        <label>月謝（円）<input className={field} type="number" min={0} max={1000000} required value={product.monthlyFee} onChange={event => patch("monthlyFee", Number(event.target.value))} /></label>
        <label>{product.booking === "flexible" ? "月謝に含まれる予約回数" : "月の標準受講回数"}<input className={field} type="number" min={1} max={100} required value={product.monthlyVisits || ""} onChange={event => patch("monthlyVisits", Number(event.target.value))} /></label>
      </div>
      <label><input type="checkbox" checked={product.extraFee !== null} onChange={event => patch("extraFee", event.target.checked ? 0 : null)} /> 別料金で追加受講を受け付ける</label>
      {product.extraFee !== null && <label>追加受講１回の料金（円）<input className={field} type="number" min={1} max={1000000} required
        value={product.extraFee || ""} onChange={event => patch("extraFee", Number(event.target.value))} /></label>}
      </>}
      </fieldset>
      {product.walkInFee==null&&<fieldset className="grid gap-3 border-b border-neutral-200 pb-4"><legend className="mb-2 font-bold text-lg">欠席・振替</legend>
      <label>欠席時の振替<select className={field} value={product.makeup} onChange={event => patch("makeup", event.target.value as ClassProduct["makeup"])}>
        <option value="none">振替なし</option><option value="approval">先生が承認して付与</option><option value="notice">事前連絡のある欠席に付与</option>
      </select></label>
      {product.makeup !== "none" && <label>振替期限<select className={field} value={product.makeupExpiry}
        onChange={event => patch("makeupExpiry", event.target.value as ClassProduct["makeupExpiry"])}>
        <option value="same_month">欠席した月の末日</option><option value="next_month">欠席した月の翌月末</option><option value="second_month">欠席した月の翌々月末</option>
      </select></label>}
      </fieldset>}
      {selected.length > 0 && <details className="rounded-lg bg-neutral-50 p-4">
        <summary className="min-h-11 cursor-pointer font-medium">受講条件の案内文を見る</summary>
        <p className="whitespace-pre-line text-sm leading-6">{describeClassProduct(product, selected.map(item => item.name))}</p>
      </details>}
      <button className={button}>保存</button>
    </fieldset>
    {saved && <p role="status">コース設定を保存しました。</p>}
    {error && <p role="alert">{error}</p>}
  </form>;
}
