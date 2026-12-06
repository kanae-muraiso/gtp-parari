"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import ClassBusinessFrontView from "@/components/parari/classes/ClassBusinessFrontView";
import type { RecruitmentMailPreviewData } from "@/components/parari/classes/ClassRecruitmentMailPreview";
import ClassBusinessRecruitmentMenu from "@/components/parari/classes/ClassBusinessRecruitmentMenu";
import { classFrontPublishIssues } from "@/lib/classSetup";
import { classRequest } from "@/lib/classRequests";
import {
  recruitmentMenuItems, classBusinessFrontPath, selectClassBusinessFrontLinks,
  type ClassBusinessFront, type ClassBusinessFrontContent, type ClassBusinessFrontLink,
} from "@/lib/classBusinessFront";

export type FrontSettings = { front: ClassBusinessFront; links: ClassBusinessFrontLink[] };
type FrontAction = "saveFront" | "publishFront" | "unpublishFront";
const button = "w-fit rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm disabled:opacity-50";

export default function ClassBusinessFrontPanel({ schoolId, name, products, onOpenRecruitment, onOpenSchedule, guided = false, onSaved, onSaveError, publicationBlockers = [], availableLinks, simple = false, selectedServiceKey, onSelectService, draftServices = [], flowSteps, onOpenRecruitmentDesign, bookingSettings, bookingSlots, mailPreview, participationGuides, participationSchedules }: {
  bookingSettings?: ReactNode;
  mailPreview?: RecruitmentMailPreviewData;
  participationGuides?: Record<string, string>;
  participationSchedules?: Record<string, string[]>;
  bookingSlots?: { id: string; starts_at: string }[];
  flowSteps?: Record<string, string[]>;
  onOpenRecruitmentDesign?: (key: string) => void;
  draftServices?: { id: string; title: string; open: () => void }[];
  selectedServiceKey?: string | null;
  onSelectService?: (key: string | null) => void;
  simple?: boolean; guided?: boolean; onSaved?: () => void; onSaveError?: () => void; publicationBlockers?: string[]; availableLinks?: ClassBusinessFrontLink[];
  schoolId: string; name: string; products: { id: string; name: string }[]; onOpenRecruitment: () => void; onOpenSchedule: () => void;
}) {
  const [settings, setSettings] = useState<FrontSettings | null>(null);
  const [content, setContent] = useState<ClassBusinessFrontContent>({ introduction: "", entries: [] });
  const [preview, setPreview] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [reload, setReload] = useState(0);

  useEffect(() => {
    const request = new AbortController();
    void classRequest<FrontSettings>("/front", undefined, request.signal).then(result => {
      if (!request.signal.aborted) {
        setSettings(result);
        setContent((guided || simple && result.front.revision === 0) && !result.front.draft.entries.length ? { ...result.front.draft, entries: result.links.map(link => link.key) } : result.front.draft);
      }
    }).catch(() => { if (!request.signal.aborted) setError("フロントページの設定を取得できませんでした。"); });
    return () => request.abort();
  }, [schoolId, reload, guided, simple]);

  async function save(action: FrontAction) {
    if (!settings || busy) return false;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const { front } = await classRequest<{ front: ClassBusinessFront }>("/front", { action, revision: settings.front.revision, content: simple ? { ...content, standardPage: true } : content, validateEnrollment: guided });
      setSettings({ ...settings, front });
      if (action !== "unpublishFront") setContent(front.draft);
      setNotice({ saveFront: "下書きを保存しました。", publishFront: "フロントページを公開しました。",
        unpublishFront: "フロントページを非公開にしました。" }[action]);
      onSaved?.();
      return true;
    } catch (cause) {
      onSaveError?.();
      setError(cause instanceof Error ? cause.message : "フロントページを保存できませんでした。");
      return false;
    } finally { setBusy(false); }
  }

  async function openSettings(open: () => void) {
    if (!settings) return;
    if (JSON.stringify(content) === JSON.stringify(settings.front.draft) || await save("saveFront")) open();
  }

  function retry() {
    setError("");
    setSettings(null);
    setReload(value => value + 1);
  }

  if (!settings) return <section className="grid gap-2 rounded-xl border p-4">
    <p role={error ? "alert" : "status"}>{error || "フロントページの設定を読み込んでいます…"}</p>
    {error && <button type="button" className={button} onClick={retry}>再読み込み</button>}
  </section>;

  const links = availableLinks ?? settings.links;
  const href = classBusinessFrontPath(schoolId);
  const chosen = selectClassBusinessFrontLinks(content.entries, links);
  const menuItems = simple ? recruitmentMenuItems(chosen, links) : [];
  const readyMenuItems = simple ? recruitmentMenuItems(links, links) : [];
  const readyMenuKeys = new Set(readyMenuItems.map(item => item.key));
  const pendingMenuItems = draftServices.filter(service => !readyMenuKeys.has(service.id));
  const visibleKeys = new Set(chosen.map(link => link.key));
  const publicationIssues = guided ? [...publicationBlockers, ...classFrontPublishIssues(content, links)] : [];
  const selectedOffering = chosen.some(link => Boolean(link.course) || link.key.startsWith("event:"));
  const selectedCourseWithoutIntake = chosen.some(link => Boolean(link.course && !link.course.walkIn && !link.course.intakes?.length));
  const simplePublishBlocker = simple && !menuItems.length
    ? !links.length
      ? pendingMenuItems.length
        ? "サービスは設計されていますが、公開できる申込リンクがありません。募集設計で申込手順を整え、受付を公開してください。"
        : "公開できるサービス・受付がありません。設計でサービスを作り、募集受付またはイベントを公開してください。"
      : !selectedOffering
        ? "掲載するコースやイベントが選ばれていません。「掲載サービスを変更する」で掲載項目にチェックを入れてください。"
        : selectedCourseWithoutIntake
          ? "選択したコースに公開済みの入会受付がつながっていません。募集・入会設定で受付を公開し、このコースを対象にしてください。"
          : "公開できる申込リンクがありません。募集・入会設定とサービスの受付状態を確認してください。"
    : "";
  const unavailable = content.entries.filter(key => !visibleKeys.has(key));
  return <section className="grid gap-4 rounded-xl border p-4" aria-labelledby="class-front-settings">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 id="class-front-settings" className="font-semibold">教室トップページ</h3>
      <span className="text-sm text-neutral-600">{settings.front.published ? "公開中" : "非公開"}</span>
    </div>
    {simple&&
      <ClassBusinessRecruitmentMenu name={name} introduction={content.introduction} schoolId={schoolId} items={menuItems} selectedServiceKey={selectedServiceKey} onSelectService={onSelectService} serviceItems={readyMenuItems} draftServices={pendingMenuItems} flowSteps={flowSteps} onOpenRecruitmentDesign={async key=>{
        if (JSON.stringify(content) !== JSON.stringify(settings.front.draft) && !await save("saveFront")) return;
        onOpenRecruitmentDesign?.(key);
      }} participationGuides={participationGuides} participationSchedules={participationSchedules} bookingSettings={bookingSettings} mailPreview={mailPreview} bookingSlots={bookingSlots} onIntroductionChange={introduction=>setContent(current=>({...current,introduction}))} onSave={()=>void save("saveFront")} saving={busy} preview />}
    <fieldset className="grid min-w-0 gap-4" disabled={busy}>
      {simple&&<details>
        <summary className="cursor-pointer font-medium">掲載サービスを変更する</summary>
        <div className="mt-3 grid gap-4">
          <fieldset className="grid gap-2 text-sm"><legend>掲載項目</legend>
            {links.map(link => <label key={link.key} className="flex items-start gap-2">
              <input type="checkbox" checked={content.entries.includes(link.key)} onChange={event => setContent({ ...content, entries: event.target.checked ? [...content.entries, link.key] : content.entries.filter(key => key !== link.key) })} />
              {link.title}
            </label>)}
          </fieldset>
          <button type="button" className={button} onClick={() => void save("saveFront")}>下書きを保存</button>
        </div>
      </details>}
      {simple&&!menuItems.length&&!pendingMenuItems.length&&<div className="grid gap-2 text-sm">
        <p>掲載できるサービスを用意すると、ここに募集ページへのリンクが表示されます。</p>
        <button type="button" className={button} onClick={onOpenRecruitment}>サービスの募集設定を開く</button>
      </div>}
      {!simple&&<>
      <label className="grid gap-1 text-sm">紹介文
        <textarea rows={4} maxLength={3000} className="w-full rounded-lg border border-neutral-300 px-3 py-2"
          value={content.introduction} onChange={event => setContent({ ...content, introduction: event.target.value })} />
      </label>
      <fieldset className="grid gap-2 text-sm">
        <legend className="mb-2 font-medium">掲載項目</legend>
        {links.map(link => <label key={link.key} className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={content.entries.includes(link.key)} onChange={event =>
            setContent({ ...content, entries: event.target.checked ? [...content.entries, link.key]
              : content.entries.filter(key => key !== link.key) })} />
          <span>{link.title}{link.title !== link.label && <span className="ml-2 text-neutral-600">{link.label}</span>}</span>
        </label>)}
        {!links.length && <div className="grid gap-2">
          <p className="text-neutral-600">公開ページに載せたい内容から設定できます。</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={button} onClick={() => void openSettings(onOpenSchedule)}>日程・会場・参加費を見せる</button>
            <button type="button" className={button} onClick={() => void openSettings(onOpenRecruitment)}>申し込みを受け付ける</button>
          </div>
        </div>}
        {unavailable.map(key => {
          const [kind, id] = key.split(":");
          const product = (kind === "schedule" || kind === "product") ? products.find(item => item.id === id) : undefined;
          const title = kind === "intake" ? "募集ページ" : (kind === "schedule" || kind === "product")
            ? (product ? product.name + "の日程案内" : "以前追加したクラスの日程案内") : "イベント・講習会";
          const reason = (kind === "schedule" || kind === "product")
            ? (product ? "このクラスの設定を読み直すと、現在の掲載状態を確認できます。"
              : "この事業に該当のクラスが見つかりません。")
            : kind === "intake" ? "募集の公開状態と案内文を「募集・入会設定」で確認してください。"
              : "公開中の開催予定にこのイベント・講習会が見つかりません。";
          return <div key={key} className="grid gap-2 rounded-lg bg-neutral-50 p-3">
            <p className="font-medium">{title}（掲載停止中）</p>
            <p className="text-neutral-600">{reason}</p>
            <div className="flex flex-wrap gap-3">
              {kind === "intake" && <button type="button" className="underline"
                onClick={() => void openSettings(onOpenRecruitment)}>募集・入会設定を開く</button>}
              <button type="button" className="underline"
                onClick={() => setContent({ ...content, entries: content.entries.filter(value => value !== key) })}>
                この項目を下書きから外す
              </button>
            </div>
          </div>;
        })}
      </fieldset>
      </>}
      {error && <p role="alert" className="text-sm text-red-700">{error} <button type="button" className="underline" onClick={retry}>再読み込み</button></p>}
      {notice && <p role="status" className="text-sm text-green-800">{notice}</p>}
      {simplePublishBlocker && <p role="status" className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-950">{simplePublishBlocker}</p>}
      {publicationIssues.length > 0 && <ul className="grid gap-1 rounded-lg bg-amber-50 p-3 text-sm text-amber-950" aria-label="公開前に必要な設定">
        {publicationIssues.map(issue => <li key={issue}>{issue}</li>)}
      </ul>}
      <div className="flex flex-wrap gap-2">
        {!simple&&<><button type="button" className={button} aria-expanded={preview} onClick={() => setPreview(value => !value)}>
          {preview ? "プレビューを閉じる" : "プレビュー"}
        </button>
        <button type="button" data-setup-save className={button} onClick={() => void save("saveFront")}>下書きを保存</button></>}
        <button type="button" className="w-fit rounded-lg bg-neutral-900 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50"
          disabled={publicationIssues.length > 0 || simple&&!menuItems.length} onClick={() => void save("publishFront")}>{settings.front.published ? "トップページの変更を公開する" : "教室トップページを公開する"}</button>
        {settings.front.published && <button type="button" className={button} onClick={() => void save("unpublishFront")}>非公開にする</button>}
      </div>
    </fieldset>
    {settings.front.published && <div className="flex flex-wrap items-center gap-3 text-sm">
      <Link href={href} target="_blank" rel="noreferrer" className="underline">公開中の教室トップページを開く</Link>
      <button type="button" className={button} onClick={async () => {
        setError("");
        setNotice("");
        try {
          await navigator.clipboard.writeText(new URL(href, window.location.origin).href);
          setNotice("公開URLをコピーしました。");
        } catch { setError("公開ページを開き、アドレスをコピーしてください。"); }
      }}>募集URLをコピー</button>
    </div>}
    {preview && <section aria-label="フロントページのプレビュー" className="rounded-xl bg-neutral-50 p-4 sm:p-6">
      <ClassBusinessFrontView name={name} introduction={content.introduction} links={chosen} />
    </section>}
  </section>;
}
