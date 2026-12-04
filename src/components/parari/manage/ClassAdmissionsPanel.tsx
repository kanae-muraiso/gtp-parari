"use client";
import { applicationFields, type ApplicationField } from "@/lib/classBriefingWorkflow";

import { useEffect, useState, type FormEvent } from "react";
import { classRequest } from "@/lib/classRequests";
import { type AdmissionsData, type AdmissionCase } from "@/lib/classAdmissions";

const panel = "grid gap-3 rounded-2xl border border-neutral-200 bg-white p-5";
const field = "block w-full rounded border border-neutral-300 p-2 text-sm";
const button = "w-fit rounded-lg bg-neutral-900 px-3 py-2 text-sm text-white disabled:opacity-50";
const path = "/admissions";
const options = {
  briefing: { pending: "日時未定", booked: "予約済み", done: "参加済み", missed: "欠席", skip: "省略" },
  test: { pending: "当日実施待ち", graded: "結果記録済み", skip: "実施しない" },
  decision: { pending: "確認待ち", approved: "案内可", held: "保留", rejected: "不合格", waitlist: "空き待ち", withdrawn: "辞退" },
  payment: { free: "支払い不要", advance: "入会前の入金確認", onsite: "現地で受領" },
  source: { public: "公開募集", referral: "紹介", invite: "先生からの招待" },
};
const paymentMethodLabels: Record<string, string> = {
  onsite: "現地払い", bank_transfer: "銀行振込", credit_card: "クレジットカード",
};
const admissionBlockerLabels: Record<string, string> = {
  approval_pending: "運営者の承認待ち", briefing_pending: "説明会・体験の完了待ち", test_pending: "テスト結果の記録待ち",
  start_date_missing: "参加開始日の未設定", terms_not_confirmed: "現在の規約への同意待ち", deadline_expired: "回答期限切れ",
  payment_unconfirmed: "入金確認待ち", applicant_account_unverified: "申込者アカウントの確認待ち",
  application_incomplete: "入会申込フォームの完了待ち", case_missing: "申込記録が見つかりません",
  card_payment_unavailable: "カード決済連携が未接続のため、受講開始を確定できません",
};
function receiptPrompt(method: AdmissionCase["payment_method"]) {
  if (method === "onsite") return "現地で参加費を受領した";
  if (method === "bank_transfer") return "銀行振込の着金を確認した";
  return "初回費用の入金を確認した";
}
function paymentSummary(row: AdmissionCase) {
  if (row.payment_method === "credit_card") return "カード決済連携未接続・受講開始は保留";
  if (row.payment === "free") return "支払い不要";
  return row.received_at ? "受領済み" : "入金確認待ち";
}
function AdmissionReadiness({ candidate }: { candidate: AdmissionCase }) {
  if (!candidate.eligibility) return null;
  if (candidate.eligibility.eligible) return <p className="rounded-lg bg-emerald-50 p-3 text-sm font-medium text-emerald-900">受講条件を満たしています。名簿登録が可能です。</p>;
  const blockers = candidate.eligibility.blockers.map(code => admissionBlockerLabels[code] ?? code);
  return <div className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
    <p className="font-medium">受講開始前に確認が必要です</p>
    <ul className="mt-1 list-inside list-disc">{blockers.map((blocker, index) => <li key={index}>{blocker}</li>)}</ul>
  </div>;
}

function Select({ name, label, values, initial }: { name: string; label: string; values: Record<string, string>; initial?: string }) {
  return <label className="text-sm">{label}<select className={field} name={name} defaultValue={initial}>
    {Object.entries(values).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
  </select></label>;
}

export default function ClassAdmissionsPanel({ mode, onRosterChanged, onSaved, onSaveError }: { mode: "settings" | "admissions" | "labels"; onRosterChanged?: () => void; onSaved?: () => void; onSaveError?: () => void }) {
  const [data, setData] = useState<AdmissionsData | null>(null);
  const [selected, setSelected] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [generation, setGeneration] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    void classRequest<AdmissionsData>(mode === "admissions" ? path : path + "?settings=1", undefined, controller.signal).then(setData).catch(cause => {
      if (!controller.signal.aborted) setError(cause.message);
    });
    return () => controller.abort();
  }, [generation, mode]);

  async function save(action: string, values: object) {
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const result = await classRequest<{ mailed?: boolean | null; enrolled?: boolean }>(path, { action, ...values });
      setData(await classRequest<AdmissionsData>(mode === "admissions" ? path : path + "?settings=1"));
      if (action === "finish" || action === "completeDirect") onRosterChanged?.();
      setMessage(result.enrolled ? (result.mailed === false ? "入会は確定しました。初回案内を送信できませんでした。「初回案内を送る」から再試行できます。" : result.mailed ? "入会を確定し、初回案内を送りました。" : "入会を確定しました。") : result.mailed === false ? "案内リンクを作成しました。メールを送信できなかったため、リンクをコピーしてお渡しください。"
        : result.mailed || action === "email" ? "メールを送信しました。" : "保存しました。");
      onSaved?.();
      return true;
    } catch (cause) {
      onSaveError?.();
      setError(cause instanceof Error ? cause.message : "保存できませんでした。");
      return false;
    } finally {
      setBusy(false);
    }
  }

  if (!data) return <section className={panel}><p role={error ? "alert" : "status"}>{error || "入会の工程を読み込んでいます…"}</p>
    {error && <button className={button} onClick={() => { setError(""); setGeneration(value => value + 1); }}>再読み込み</button>}</section>;

  const { settings, cases } = data;
  const { labels } = settings;
  if (mode === "labels") return <section className={panel}>
    <h3 className="font-bold">呼び方</h3>
    <form onSubmit={event => {
      event.preventDefault();
      void save("labels", { labels: Object.fromEntries(new FormData(event.currentTarget)) });
    }}>
      <fieldset className="grid gap-2" disabled={busy}>
          {Object.entries({ operator: "運営者の呼び方", learner: "参加する人の呼び方", proxy: "代理申込者の呼び方", admission: "手続きの呼び方" }).map(([key, title]) =>
            <label key={key} className="text-sm">{title}<input className={field} name={key} defaultValue={labels[key as keyof typeof labels]} maxLength={24} required /></label>)}
        <button className={button}>呼び方を保存</button>
      </fieldset>
    </form>
    {error && <p role="alert" className="text-sm text-red-800">{error}</p>}
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
  </section>;

  const candidate = cases.find(row => row.id === selected);
  return <section className={panel}>
    <h3 className="font-bold">{labels.admission}{mode === "settings" ? "設定" : "手続き"}</h3>
    {mode === "settings" ? <>
      <form className="mt-3 grid gap-2" onSubmit={event => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        void save("settings", { terms: form.get("terms"), briefing: settings.briefing, test: form.has("test"), proxy: true });
      }}>
        <fieldset className="grid gap-2" disabled={busy}>
          <label className="text-sm"><input type="checkbox" name="test" defaultChecked={settings.test} /> 説明会・体験の場でテストを実施する</label>
          <p className="text-sm text-neutral-600">テストは先生が対面で実施し、結果を記録します。オンライン試験・自動採点はビジネスパックの範囲として扱います。</p>
          <p className="text-sm text-neutral-600">主催者が各クラスを成人向け・未成年向けに設定します。未成年は保護者の氏名・メール・電話・住所が必須で、連絡は本人と保護者の両方に届きます。</p>
          <label className="text-sm">同意する規約<textarea className={field} name="terms" rows={3} maxLength={8000} defaultValue={settings.terms} /></label>
          <button className={button}>設定を保存</button>
        </fieldset>
      </form>
      <p className="text-sm text-neutral-600">候補者登録 → {settings.test ? "テスト・採点 → " : ""}{labels.operator}の確認 → 同意・支払い → 名簿登録</p>
    </> : <>
    <form className="grid gap-2" onSubmit={async event => {
      event.preventDefault();
      const form = event.currentTarget;
      const id = form.dataset.requestId || crypto.randomUUID();
      form.dataset.requestId = id;
      if (await save("create", { ...Object.fromEntries(new FormData(form)), id })) {
        delete form.dataset.requestId;
        form.reset();
        setSelected(id);
      }
    }}>
      <fieldset className="grid gap-2" disabled={busy}>
        <label className="text-sm">{labels.learner}の名前<input className={field} name="name" maxLength={120} required /></label>
        <label className="text-sm">{settings.proxy ? labels.proxy : labels.learner}の連絡先<input className={field} name="contact" maxLength={300} /></label>
        <Select name="source" label="受付経路" values={options.source} />
        <button className={button}>候補者を追加</button>
      </fieldset>
    </form>
    <label className="text-sm">候補者<select className={field} value={selected} onChange={event => setSelected(event.target.value)}>
      <option value="">選択してください</option>
      {cases.map(row => <option key={row.id} value={row.id}>{row.name} · {row.enrollment_id ? "在籍登録済み" : options.decision[row.decision]}{row.briefing_at && " · " + toJapanTime(row.briefing_at)}</option>)}
    </select></label>
    {candidate && <Candidate key={candidate.id + ":" + candidate.revision} candidate={candidate} data={data} busy={busy} save={save} />}
    </>}
    {error && <p role="alert" className="text-sm text-red-800">{error} <button className="underline" type="button" onClick={() => { setError(""); setGeneration(value => value + 1); }}>再読み込み</button></p>}
    {message && <p role="status" className="text-sm text-emerald-800">{message}</p>}
  </section>;
}

const toJapanTime = (value: string) => new Date(value).toLocaleString("ja-JP", { timeZone: "Asia/Tokyo" });

function Candidate({ candidate: row, data, busy, save }: {
  candidate: AdmissionCase; data: AdmissionsData; busy: boolean; save: (action: string, values: object) => Promise<boolean>;
}) {
  const [correction, setCorrection] = useState(false);
  const [validHours, setValidHours] = useState(72);
  const { labels } = data.settings;
  const terms = row.current_terms ?? data.settings.terms;
  if (row.enrollment_id) return <div className="grid gap-2"><p>名簿に登録済みです。</p>
    {row.applicant_email && <button type="button" className={button} disabled={busy} onClick={() => void save("email", { id: row.id, kind: "account" })}>受講者ページの登録案内を送る</button>}
    {row.applicant_email && row.starts_on && <button type="button" className={button} disabled={busy}
      onClick={() => void save("resendEnrollment", { id: row.id })}>初回案内を送る</button>}
    {row.applicant_email && <MailForm title="初回の日程をメールで案内" busy={busy} onSend={instructions => save("email", { id: row.id, kind: "start", instructions })} />}
  </div>;
  const simpleDirect = row.source === "public" && row.applicant_audience && row.briefing === "skip" &&
    row.test === "skip" && !row.invite_token && !row.briefing_followup && ["pending", "approved"].includes(row.decision);
  const interviewSubmitted = row.briefing === "done" && row.decision === "approved" &&
    Boolean(row.briefing_followup?.expiresAt && row.consent_at && row.applicant_user_id);
  if ((simpleDirect || interviewSubmitted) && !correction) return <div className="grid gap-3 border-t pt-3 text-sm">
    <AdmissionReadiness candidate={row} />
    {row.requested_class_id && <p>希望クラス　{data.classes?.find(item => item.id === row.requested_class_id)?.name}</p>}
    {row.requested_class_id && <p>コース設計の決済方法　{paymentMethodLabels[row.payment_method ?? ""] ?? "申込時点の方法は未記録"}　／　{paymentSummary(row)}</p>}
    {row.application_fields && <dl className="grid gap-1">
      {Object.entries(row.application_fields).map(([key, value]) => <div className="flex flex-wrap gap-2" key={key}>
        <dt>{applicationFields[key as ApplicationField] ?? key}</dt><dd>{value}</dd>
      </div>)}
    </dl>}
    {!row.applicant_user_id ? <>
      <p>申込者のアカウント確認を待っています。</p>
      {row.applicant_email && <button type="button" className={button} disabled={busy}
        onClick={() => void save("email", { id: row.id, kind: "account" })}>アカウントの登録案内を再送する</button>}
    </> : <form className="grid gap-2" onSubmit={event => {
      event.preventDefault();
      const form = new FormData(event.currentTarget);
      void save("completeDirect", { id: row.id, startsOn: form.get("startsOn"), receipt: form.has("receipt") });
    }}>
      <label>参加開始日<input className={field} type="date" name="startsOn" defaultValue={row.starts_on ?? ""} required /></label>
      {row.payment_method === "credit_card" && <p className="rounded bg-amber-50 p-3 text-amber-950">カード決済はまだ接続されていません。入金を手動記録して受講開始に進めることはできません。</p>}
      {(row.payment_method === "onsite" || row.payment_method === "bank_transfer" || (!row.payment_method && row.payment === "advance")) && !row.received_at && <label><input name="receipt" type="checkbox" required /> {receiptPrompt(row.payment_method)}</label>}
      <button type="submit" className={button} disabled={busy || row.payment_method === "credit_card"}>内容を確認して名簿に登録</button>
    </form>}
    <button type="button" className="w-fit underline" onClick={() => setCorrection(true)}>詳細を修正する</button>
  </div>;
  const interviewDecision = row.intake_slot_id && row.applicant_email && !row.consent_at &&
    row.decision !== "withdrawn" && ["booked", "done"].includes(row.briefing);
  if (interviewDecision && !correction) {
    const expiresAt = row.briefing_followup?.expiresAt;
    const decide = (decision: string) => void save("interviewDecision", { id: row.id, revision: row.revision, decision, validHours });
    return <div className="grid gap-3 border-t pt-3 text-sm">
      <p>面接申込時のメールアドレス　{row.applicant_email}</p>
      <p>{row.applicant_user_id ? "申込者のPARARIアカウントを確認済み" : "メールアドレスは手続き時に確認します。"}</p>
      {row.briefing_at && <p>面接日時　{toJapanTime(row.briefing_at)}</p>}
      {row.requested_class_id && <p>希望クラス　{data.classes?.find(item => item.id === row.requested_class_id)?.name}</p>}
      {row.requested_class_id && <p>コース設計の決済方法　{paymentMethodLabels[row.payment_method ?? ""] ?? "申込時点の方法は未記録"}</p>}
      <p>面接後の結果　{row.decision === "approved" ? "入会許可" : row.decision === "held" ? "保留" : row.decision === "rejected" ? "今回は入会しない" : "未確定"}</p>
      {expiresAt && row.invite_token && <>
        <p>入会URLの有効期限　{toJapanTime(expiresAt)}（日本時間）</p>
        <label>入会URL<input className={field} readOnly value={typeof window === "undefined" ? "" : window.location.origin + "/class-admission#" + row.invite_token}
          onFocus={event => event.currentTarget.select()} /></label>
      </>}
      <label>入会URLの有効期間
        <select className={field} value={validHours} onChange={event => setValidHours(Number(event.target.value))}>
          <option value={24}>24時間</option><option value={72}>72時間</option>
        </select>
      </label>
      <p>「入会許可」を押すと、上のアドレスにPARARIの登録・ログイン方法と入会URLが届きます。保留・今回は入会しない場合は、結果を記録します。</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={button} disabled={busy || !data.briefingDesign || !["skip", "graded"].includes(row.test)}
          onClick={() => decide("approved")}>{expiresAt ? "入会URLを再発行して送る" : "入会許可"}</button>
        <button type="button" className={button} disabled={busy} onClick={() => decide("held")}>保留</button>
        <button type="button" className={button} disabled={busy} onClick={() => decide("rejected")}>今回は入会しない</button>
      </div>
      {!data.briefingDesign && <p>「入会方法」で説明会後の申込書を保存すると、入会案内を送れます。</p>}
      {!["skip", "graded"].includes(row.test) && <p>テストの結果を「詳細を修正する」で保存してください。</p>}
      <button type="button" className="w-fit underline" onClick={() => setCorrection(true)}>詳細を修正する</button>
    </div>;
  }
  const showBriefing = row.briefing !== "skip" || correction;
  const showTest = row.test !== "skip" || correction;
  const agreed = row.consent_at && row.agreed_terms === terms && (!row.applicant_audience || row.applicant_user_id);
  const toTimestamp = (value: FormDataEntryValue | null) => value ? String(value) + ":00+09:00" : null;
  const toLocal = (value: string | null) => value ? new Date(Date.parse(value) + 9 * 3600000).toISOString().slice(0, 16) : "";
  const needsReceipt = row.payment_method != null || row.payment === "advance";
  const canFinish = row.decision === "approved" && row.starts_on &&
    ["skip", "done"].includes(row.briefing) && ["skip", "graded"].includes(row.test);
  const canInvite = canFinish && row.deadline && !row.briefing_followup;
  const design = data.briefingDesign;
  const briefingWorkflow = Boolean(!row.briefing_followup?.expiresAt && design && row.applicant_email && ["booked", "done"].includes(row.briefing) &&
    !["withdrawn", "rejected"].includes(row.decision));

  function update(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form);
    void save("update", { ...values, id: row.id, revision: row.revision, name: values.name ?? row.name, contact: values.contact ?? row.contact,
      briefing: values.briefing ?? row.briefing, test: values.test ?? row.test, briefing_at: showBriefing ? toTimestamp(form.get("briefing_at")) : row.briefing_at,
      test_at: showTest ? toTimestamp(form.get("test_at")) : row.test_at, score: values.score ?? row.score,
      confirmConsent: form.has("consent"), confirmReceipt: form.has("receipt"), issueInvite: (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value") === "issue" });
  }

  return <div className="grid gap-3 border-t pt-3">
    <AdmissionReadiness candidate={row} />
    {row.requested_class_id && <p className="text-sm">希望クラス　{data.classes?.find(item => item.id === row.requested_class_id)?.name}</p>}
    {row.requested_class_id && <p className="text-sm">コース設計の決済方法　{paymentMethodLabels[row.payment_method ?? ""] ?? "申込時点の方法は未記録"}　／　{paymentSummary(row)}</p>}
    {row.applicant_audience === "minor" && !row.applicant_user_id && <p className="text-sm">正式な入会には、保護者が案内リンクからPARARIに登録・ログインして同意する必要があります。</p>}
    {row.applicant_email && !row.applicant_user_id && <div className="grid gap-2 rounded border p-3 text-sm"><p>PARARIの申込情報との接続は確認待ちです。</p><button type="button" className={button} disabled={busy} onClick={() => void save("email", { id: row.id, kind: "account" })}>アカウントの登録案内を送る</button></div>}
    {row.applicant_name && <p className="text-sm">申込者 {row.applicant_name} · {row.applicant_email}{row.applicant_phone ? " · " + row.applicant_phone : ""}</p>}
      {row.applicant_audience && <p className="text-sm">{row.applicant_audience === "minor" ? "未成年 · 本人と保護者へ連絡" : "成人"}</p>}
      {row.application_fields && <dl className="grid gap-1 text-sm">
        {Object.entries(row.application_fields).map(([key, value]) => <div key={key} className="flex flex-wrap gap-2">
          <dt>{applicationFields[key as ApplicationField] ?? key}</dt><dd>{value}</dd>
        </div>)}
      </dl>}
    {briefingWorkflow && design && <section className="grid gap-3 rounded-lg border bg-neutral-50 p-3" aria-label="説明会後の対応">
      <h4 className="text-sm font-semibold">説明会後の対応</h4>
      {row.trial_dates?.map(at => <p key={at} className="text-sm">体験日時 {toJapanTime(at)}</p>)}
      {!agreed && design.allowTrials && <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
        event.preventDefault();
        const at = toTimestamp(new FormData(event.currentTarget).get("trial"));
        void save("trial", { id: row.id, revision: row.revision, at });
      }}>
        <label className="text-sm">次の体験日時（日本時間）<input className={field} name="trial" type="datetime-local" required /></label>
        <button disabled={busy} className={button}>体験日時を追加</button>
      </form>}
      {!agreed && <form className="grid gap-2" onSubmit={event => {
        event.preventDefault();
        const payload = new FormData(event.currentTarget);
        const delivery = (event.nativeEvent as SubmitEvent).submitter?.getAttribute("value");
        void save("briefingFollowup", { id: row.id, revision: row.revision, email: delivery === "mail",
          firstDays: payload.getAll("firstDay").filter(Boolean), deadline: payload.get("deadline") });
      }}>
        <label className="text-sm">回答期限<input className={field} name="deadline" type="date" required
          defaultValue={row.deadline ?? new Date(Date.now() + 7 * 86400000 + 9 * 3600000).toISOString().slice(0, 10)} /></label>
        {Array.from({ length: design.firstDay === "choose" ? 3 : 1 }, (_, index) =>
          <label className="text-sm" key={index}>{design.firstDay === "choose" ? "初日の候補 " + (index + 1) : "初日の指定"}
            <input className={field} name="firstDay" type="date" required={index === 0} defaultValue={row.briefing_followup?.firstDays[index] ?? (index === 0 ? row.starts_on ?? "" : "")} /></label>)}
        <div className="flex flex-wrap gap-2">
          <button className={button} disabled={busy} value="onsite">その場で入会手続き</button>
          <button className={button} disabled={busy} value="mail">入会案内を送る</button>
        </div>
      </form>}
      {!agreed && row.briefing_followup && row.invite_token && <div className="grid gap-1 text-sm">
        <a className="underline" href={"/class-admission#" + row.invite_token} target="_blank" rel="noreferrer">申込フォームを表示</a>
        <label>申込者の端末で開くリンク<input className={field} readOnly value={typeof window === "undefined" ? "" :
          window.location.origin + "/class-admission#" + row.invite_token} onFocus={event => event.currentTarget.select()} /></label>
      </div>}
      {agreed && <p className="text-sm">申込受付済み{row.starts_on ? " ／ 初日 " + row.starts_on : ""}</p>}

    </section>}
    <button type="button" className="w-fit text-sm underline" onClick={() => setCorrection(value => !value)}>{correction ? "通常の表示に戻る" : "修正する"}</button>
    <form onSubmit={update}>
      <fieldset disabled={busy} className="grid gap-2">
        {correction && <>
          <label className="text-sm">{labels.learner}の名前<input className={field} name="name" defaultValue={row.name} maxLength={120} required /></label>
          <label className="text-sm">連絡先<input className={field} name="contact" defaultValue={row.contact} maxLength={300} /></label>
        </>}
        {showBriefing && <>
          <Select name="briefing" label="説明会・体験" values={options.briefing} initial={row.briefing} />
          <label className="text-sm">説明会の日時（日本時間）<input className={field} type="datetime-local" name="briefing_at" defaultValue={toLocal(row.briefing_at)} /></label>
        </>}
        {showTest && <>
          <Select name="test" label="説明会・体験当日のテスト" values={{ ...options.test, ...(row.test === "booked" ? { booked: "予約済み（以前の記録）" } : row.test === "taken" ? { taken: "受験済み（以前の記録）" } : {}) }} initial={row.test} />
          <p className="text-xs text-neutral-600">当日、先生が実施して結果を入力します。別のテスト予約は不要です。</p>
          <input type="hidden" name="test_at" value={toLocal(row.test_at ?? row.briefing_at)} />
          <label className="text-sm">採点・結果<input className={field} name="score" defaultValue={row.score} maxLength={120} /></label>
        </>}
        <Select name="decision" label={labels.operator + "の確認"} values={options.decision} initial={row.decision} />
        <details open={row.decision === "approved" || undefined}>
          <summary className="cursor-pointer text-sm">{labels.admission}案内・正式手続き</summary>
          <div className="mt-2 grid gap-2">
            <label className="text-sm">開始予定日<input className={field} type="date" name="starts_on" defaultValue={row.starts_on ?? ""} /></label>
            <label className="text-sm">回答期限<input className={field} type="date" name="deadline" defaultValue={row.deadline ?? ""} /></label>
            {row.requested_class_id ? <><input type="hidden" name="payment" value={row.payment} />
              <p className="text-sm">入会確定に必要な支払条件　{paymentMethodLabels[row.payment_method ?? ""] ?? (row.payment === "free" ? "支払い不要" : "事前入金の確認")}</p></> :
              <Select name="payment" label="入会確定に必要な支払条件" values={options.payment} initial={row.payment === "free" && row.decision === "pending" && row.briefing !== "skip" ? data.paymentMode ?? row.payment : row.payment} />}
            {terms && <p className="whitespace-pre-wrap rounded bg-neutral-50 p-2 text-sm">{terms}</p>}
            {agreed ? <p className="text-sm">同意済み</p> : !row.briefing_followup && !row.applicant_audience && <label className="text-sm"><input type="checkbox" name="consent" /> 本人または{data.settings.proxy ? labels.proxy : labels.learner}の同意を確認した</label>}
            {row.received_at && row.payment_method !== "credit_card" ? <p className="text-sm">受領記録あり（{toJapanTime(row.received_at)}）</p> : null}
            {row.payment_method === "credit_card" ? <p className="rounded bg-amber-50 p-2 text-sm text-amber-950">カード決済連携は未接続です。手動で受領済みにせず、連携完了まで入会を保留してください。</p>
              : !row.received_at && (row.payment_method === "onsite" || row.payment_method === "bank_transfer" || (!row.payment_method && row.payment !== "free")) && <label className="text-sm"><input type="checkbox" name="receipt" /> {receiptPrompt(row.payment_method)}</label>}
          </div>
        </details>
        <div className="flex flex-wrap gap-2">
          <button className={button}>保存</button>
          {canInvite && <button className={button} value="issue">{row.invite_token ? "案内リンクを再発行" : "案内リンクを発行"}</button>}
        </div>
      </fieldset>
    </form>
    {row.invite_token && canInvite && <label className="text-sm">本人に渡す案内リンク<input className={field} readOnly
      value={typeof window === "undefined" ? "" : window.location.origin + "/class-admission#" + row.invite_token}
      onFocus={event => event.currentTarget.select()} /></label>}
    {row.applicant_email && row.invite_token && canInvite && <button type="button" disabled={busy} className={button}
      onClick={() => void save("email", { id: row.id, kind: "invite" })}>申込者に入会案内をメールで送る</button>}
    {row.applicant_email && agreed && row.payment !== "free" && row.payment_method !== "credit_card" && <MailForm title="初回費用をメールで案内" busy={busy}
      onSend={instructions => save("email", { id: row.id, kind: "payment", instructions })} />}
    {canFinish && agreed && row.payment_method !== "credit_card" && (!needsReceipt || row.received_at) && <button type="button" className={button} disabled={busy}
      onClick={() => void save("finish", { id: row.id })}>名簿に登録</button>}
  </div>;
}


function MailForm({ title, busy, onSend }: { title: string; busy: boolean; onSend: (text: string) => Promise<boolean> }) {
  return <form className="grid gap-2" onSubmit={event => {
    event.preventDefault();
    void onSend(String(new FormData(event.currentTarget).get("instructions") ?? ""));
  }}>
    <label className="text-sm">{title}<textarea className={field} name="instructions" rows={3} required maxLength={2000} /></label>
    <button className={button} disabled={busy}>メールを送る</button>
  </form>;
}
