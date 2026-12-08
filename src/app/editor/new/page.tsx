// src/app/editor/new/page.tsx
// PART: PARARI new work template installer
// コメント:
// - 新規作成はテンプレートをparari_booksへinsertする
// - Page作品 / Book作品 / テンプレート利用 の入口
// - 作成後は editor-v2/[id] へ移動する

"use client";

import React from "react";
import type {VideoAccess} from "@/lib/billing/videoAccess";
import {loadVideoAccess} from "@/lib/billing/loadVideoAccess";
import {isVideoPage} from "@/lib/parari/video/videoPage";
import {useUiLanguage,UiLanguageSwitch} from "@/components/parari/settings/UiLanguage";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import { useRouter,usePathname } from "next/navigation";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";
import { supabase } from "@/lib/supabaseClient";
import {useCalendarPageExtension,useExchangeDiaryExtension,useLectureExtension,useVideoMixerExtension,useCollaborationExtension} from "@/components/parari/settings/LectureExtensionOption";
import {isExtensionId,extensionSetup,extensionStartHref} from "@/lib/parari/extensions/setup";
import {availableDiaryModes,makeDiaryTemplate,type DiaryMode} from "@/lib/parari/templates/diaryTemplates";
import {BookWritingHint} from "@/components/parari/panels/bookinfo/BookWritingHint";
import { ParticipationReturn } from "@/components/parari/navigation/ParticipationNav";
import { useParticipationLeaveGuard } from "@/components/parari/navigation/ParticipationProvider";
import {
  defaultParariTemplates,
  type ParariTemplate,
} from "@/lib/parari/templates/defaultTemplates";

type CreateState =
  | { type: "idle"; message: string }
  | { type: "creating"; message: string }
  | { type: "error"; message: string };

type CreateWorkResponse = {
  ok?: boolean;
  id?: string;
  message?: string;
  code?: string;
  plan?: string;
  currentCount?: number;
  limit?: number | null;
};

export default function EditorNewPage() {
  const router = useRouter();
  const {t}=useUiLanguage();
  const {t:msg,locale}=usePreferredUiLocale("ja");
  const videoOnly=usePathname()==="/my/video-mixer/new";
  const diary=useCalendarPageExtension(),exchange=useExchangeDiaryExtension();
  const lecture=useLectureExtension(),video=useVideoMixerExtension(),collaboration=useCollaborationExtension();
  const [selectedExtension,setSelectedExtension]=React.useState<string|null>(null);
  React.useEffect(()=>{const id=new URLSearchParams(location.search).get("extension");if(isExtensionId(id))setSelectedExtension(id);},[]);
  const [diaryDialog,setDiaryDialog]=React.useState<DiaryMode|null>(null);
  const [diaryTitle,setDiaryTitle]=React.useState("");
  const diaryRequest=React.useRef<{id:string;slug:string}|null>(null);
  const diaryCreating=React.useRef(false);
  const diaryModes=availableDiaryModes(!diary.loading&&diary.enabled,!exchange.loading&&exchange.enabled);
  const [videoAccess,setVideoAccess]=React.useState<VideoAccess|null>(null);
  React.useEffect(()=>{let live=true;void loadVideoAccess().then(a=>{if(live)setVideoAccess(a)}).catch(()=>{});return()=>{live=false};},[]);
  const [state, setState] = React.useState<CreateState>({
    type: "idle",
    message: "",
  });

  const [
    showUsernameRequiredDialog,
    setShowUsernameRequiredDialog,
  ] = React.useState(false);

  const [
    pendingWebTemplate,
    setPendingWebTemplate,
  ] = React.useState<ParariTemplate | null>(null);

  const [webUsername, setWebUsername] = React.useState("");
  const [webSlug, setWebSlug] = React.useState("web");
  const [webSlugError, setWebSlugError] = React.useState("");
  useParticipationLeaveGuard(async () => state.type !== "creating");

  const submitCreate = async (
    template: ParariTemplate,
    stableSlug: string,
  ) => {
    if (state.type === "creating" || (videoOnly&&!isVideoPage(template.ssot)) || (template.id==="video-composition"&&!videoAccess?.canCreate)) {
      return;
    }

    setState({
      type: "creating",
      message: t(`${template.title} を作成しています...`,`Creating ${template.title}…`),
    });

    setWebSlugError("");

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      setState({
        type: "error",
        message: t("ログインセッションを確認できませんでした。","Could not verify your session."),
      });
      return;
    }

    if(videoOnly){try{await rememberVideoHome();}catch{setState({type:"error",message:t("起動設定を保存できませんでした。","Could not save VIDEO startup preference.")});return;}}
    const response = await fetch("/api/works/create", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
      body: JSON.stringify({
        stableSlug,
        template: {
          kind: template.kind,
          initialTitle: template.initialTitle,
          ssot: template.ssot,
          ...(template.id==="video-composition"?{videoComposition:true}:{}),
          ...(template.id==="lecture"?{lectureComposition:true}:{}),
          ...(template.id==="collaboration-book"?{collaborationComposition:true}:{}),
        },
      }),
    });

    const result = (await response.json().catch(() => null)) as
      | CreateWorkResponse
      | null;

    if (!response.ok || !result?.ok || !result.id) {
      if (
        template.kind === "web" &&
        (
          result?.code === "WEB_SLUG_ALREADY_USED" ||
          result?.code === "INVALID_WEB_SLUG" ||
          result?.code === "WEB_LIMIT_REACHED"
        )
      ) {
        setWebSlugError(
          result.message ??
            t("このURL名は使用できません。","This URL is unavailable."),
        );
        setState({
          type: "idle",
          message: "",
        });
        return;
      }

      setState({
        type: "error",
        message:
          result?.code==="COLLABORATION_REQUIRES_PLUS"?msg("diary.plusRequired"):result?.message ??
          t("作品作成に失敗しました。","Could not create the work."),
      });
      return;
    }

    router.push(
      videoOnly?`/my/video-mixer/edit/${encodeURIComponent(result.id)}`:template.id==="collaboration-book"?`/editor-v2/${encodeURIComponent(result.id)}`:template.kind === "book"
        ? `/editor/book/${result.id}`
        : `/writing/${result.id}${template.id==="video-composition"?("?mode=editing"+(videoOnly?"&from=video":"")):""}`,
    );
  };

  function openDiary(mode:DiaryMode){
    if(videoOnly||!diaryModes.includes(mode)||state.type==="creating")return;
    diaryRequest.current=null;
    setDiaryDialog(mode);setDiaryTitle(msg(mode==="personal"?"diary.name":"diary.exchangeName"));
    setState({type:"idle",message:""});
  }
  async function createDiary(){
    if(!diaryDialog||!diaryModes.includes(diaryDialog)||diaryCreating.current||!diaryTitle.trim())return;
    diaryCreating.current=true;setState({type:"creating",message:msg("diary.creating")});
    const mode=diaryDialog,template=makeDiaryTemplate(mode,diaryTitle);
    const pending=diaryRequest.current??{id:crypto.randomUUID(),slug:createStableSlug("book")};diaryRequest.current=pending;
    try{
      const {data:{session}}=await supabase.auth.getSession();if(!session?.access_token)throw Error(msg("library.loginNeeded"));
      const headers={Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"};
      const response=await fetch("/api/works/create",{method:"POST",headers,body:JSON.stringify({createRequestId:pending.id,stableSlug:pending.slug,template:{kind:template.kind,initialTitle:template.initialTitle,ssot:template.ssot,diaryMode:mode}})});
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result?.ok||!result.id)throw Error(result?.code==="COLLABORATION_REQUIRES_PLUS"?msg("diary.plusRequired"):result?.message??msg("diary.createFailed"));
      // The existing activation RPC is the sole authority for contribution permissions.
      // If it is temporarily unavailable, the same empty private BOOK opens for retry.
      if(mode==="exchange"){
        try{await fetch("/api/collaboration/contributions",{method:"POST",headers,body:JSON.stringify({action:"activate",bookId:result.id})});}catch{}
        router.push("/collaboration/book/"+encodeURIComponent(result.id));
      }else router.push("/editor/book/"+encodeURIComponent(result.id));
    }catch(error){setState({type:"error",message:error instanceof Error?error.message:msg("diary.createFailed")});}
    finally{diaryCreating.current=false;}
  }

  const createFromTemplate = async (template: ParariTemplate) => {
    if (state.type === "creating") {
      return;
    }

    setState({
      type: "creating",
      message: t(`${template.title} を作成しています...`,`Creating ${template.title}…`),
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setState({
        type: "error",
        message: t("作品を作成するにはログインが必要です。","Sign in to create a work."),
      });
      return;
    }

    if (template.kind === "web") {
      const {
        data: profile,
        error: profileError,
      } = await supabase
        .from("profiles")
        .select("username")
        .eq("user_id", user.id)
        .maybeSingle<{ username: string | null }>();

      if (profileError) {
        console.error(
          "[editor/new] username load failed:",
          profileError,
        );

        setState({
          type: "error",
          message:
            t("ユーザー名の登録状況を確認できませんでした。","Could not check your username."),
        });
        return;
      }

      const username = String(
        profile?.username ?? "",
      ).trim();

      if (!username) {
        setState({
          type: "idle",
          message: "",
        });
        setShowUsernameRequiredDialog(true);
        return;
      }

      setWebUsername(username);
      setWebSlug("web");
      setWebSlugError("");
      setPendingWebTemplate(template);
      setState({
        type: "idle",
        message: "",
      });
      return;
    }

    await submitCreate(
      template,
      createStableSlug(template.kind),
    );
  };

  return (
    <main className="min-h-screen bg-neutral-100 px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <a
            href={videoOnly?"/my/video-mixer":"/my/works"}
            className="text-xs font-bold text-neutral-400 transition hover:text-neutral-700"
          >
            {videoOnly?"← My LOCAL":t("← 作品リストへ","← My WORKS")}
          </a>
          {videoOnly?<PublicLocaleSelect locale={locale} inPlace/>:<UiLanguageSwitch />}
          {!videoOnly&&<ParticipationReturn />}
        </div>

        <section className="rounded-3xl bg-white p-6 shadow-sm">
          <div className="mb-6">
            <div className="text-xs font-bold tracking-[0.2em] text-neutral-400">
              {videoOnly?"PARARI · LOCAL":t("PARARI · STUDIO · 新しい作品","PARARI · STUDIO · New work")}
            </div>
            <h1 className="mt-2 text-2xl font-bold text-neutral-950">
              {msg("create.title")}
            </h1>
            <p className="mt-3 text-sm leading-7 text-neutral-500">
              {msg("create.intro")}
            </p>
          </div>

          {!videoOnly&&<div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
            <div className="font-bold text-neutral-900">{t("PDFの文章を取り込む（有料会員向け）","Import PDF text (paid members)")}</div>
            <p className="mt-1 text-sm leading-6 text-neutral-600">
              {t("PDFの文字を抽出し、編集できる非公開PAGEを作ります。画像やレイアウトは取り込みません。","Extract text into an editable private PAGE. Images and layout are not imported.")}
            </p>
            <a href="/my/import-pdf" className="mt-3 inline-flex rounded-full border border-emerald-300 bg-white px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100">
              {t("PDFから作成","Create from PDF")}
            </a>
          </div>}

          {videoOnly&&videoAccess&&!videoAccess.canCreate&&<p className="mb-4 text-sm text-neutral-600">{msg("create.freeLimit")} <a href={"/video-mixer?lang="+locale} className="font-bold underline">{msg("local.viewPlan")}</a></p>}
          <div className="grid gap-3 md:grid-cols-3">
            {defaultParariTemplates.filter((template) => template.kind !== "web" && template.id !== "blank-basic" && (videoOnly?isVideoPage(template.ssot):template.id==="page-basic"||template.id==="book-basic")).map((template) => (
              <button
                key={template.id}
                type="button"
                onClick={() => createFromTemplate(template)}
                disabled={state.type === "creating"||(template.id==="video-composition"&&!videoAccess?.canCreate)}
                className={"rounded-3xl border bg-white p-5 text-left shadow-sm transition hover:-translate-y-0.5 hover:border-neutral-300 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60 "+(videoOnly&&((selectedExtension==="video-mixer"&&template.id==="video-composition")||(selectedExtension==="lecture"&&template.id==="lecture"))?"border-emerald-700 ring-2 ring-emerald-200":"border-neutral-200")}
              >
                <div className="text-sm font-bold text-neutral-950">
                  {template.id==="page-basic"?t(template.title,"Create a PAGE"):template.id==="book-basic"?t(template.title,"Create a BOOK"):template.title}
                </div>
                <div className="mt-2 text-xs leading-6 text-neutral-500">
                  {template.id==="video-composition"?msg("create.video"):template.id==="lecture"?msg("create.lecture"):template.description}
                </div>
              </button>
            ))}

            {videoOnly&&<button
              type="button"
              disabled
              aria-disabled="true"
              className="rounded-3xl border border-neutral-200 bg-neutral-100 p-5 text-left text-neutral-400 cursor-not-allowed"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-bold">DANCE PAD</span>
                <span className="rounded-full bg-neutral-200 px-2 py-0.5 text-[10px] font-semibold text-neutral-500">{msg("packages.soon")}</span>
              </div>
              <div className="mt-2 text-xs leading-6">
                {msg("create.dance")}
              </div>
            </button>}

          </div>
          {!videoOnly&&<section id="extensions" className="mt-7 scroll-mt-4 border-t border-neutral-200 pt-5">
            <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold text-neutral-700">PARARI EXTENSIONS</h2><a href="/my/settings#extensions" className="rounded-lg border px-3 py-2 text-xs font-semibold">{msg("common.settings")}</a></div>
            <div className="grid gap-3 sm:grid-cols-2">
             {defaultParariTemplates.filter(template=>template.id==="video-composition"&&!video.loading&&video.enabled||template.id==="lecture"&&!lecture.loading&&lecture.enabled||template.id==="collaboration-book"&&!collaboration.loading&&collaboration.enabled).map(template=>{
               const id=template.id==="video-composition"?"video-mixer":template.id==="lecture"?"lecture":"collaboration";
               return <button key={template.id} type="button" disabled={state.type==="creating"||(id==="video-mixer"&&!videoAccess?.canCreate)} onClick={()=>void createFromTemplate(template)} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension===id?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}>
                 <span className="block font-bold">{id==="video-mixer"?"VIDEO MIXER":id==="lecture"?"LECTURE":"COLLABORATION"}</span><span className="mt-2 block text-sm text-neutral-600">{msg(id==="video-mixer"?"create.video":id==="lecture"?"create.lecture":"extensions.collaboration.description")}</span>
               </button>;
             })}
             {diaryModes.map(mode=><button key={mode} type="button" disabled={state.type==="creating"} onClick={()=>openDiary(mode)} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension===(mode==="personal"?"calendar-panel":"exchange-diary")?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}>
              <span className="block text-base font-bold text-neutral-900">{mode==="personal"?"CALENDAR PANEL":msg("diary.exchangeName")}</span>
              <span className="mt-2 block text-sm leading-6 text-neutral-600">{msg(mode==="personal"?"diary.description":"diary.exchangeDescription")}</span>
             </button>)}
            </div>
            {!video.enabled&&!lecture.enabled&&!collaboration.enabled&&!diaryModes.length&&<p className="mt-3 text-sm text-neutral-500"><a href="/extension" className="underline">{msg("extensions.tools")} →</a></p>}
            {isExtensionId(selectedExtension)&&!(selectedExtension==="calendar-panel"?diary.enabled:selectedExtension==="exchange-diary"?exchange.enabled:selectedExtension==="video-mixer"?video.enabled:selectedExtension==="lecture"?lecture.enabled:collaboration.enabled)&&<a href={extensionStartHref(selectedExtension,locale)} className="mt-3 inline-flex rounded-lg border px-3 py-2 text-sm">{extensionSetup[selectedExtension].name} · {msg("common.settings")}</a>}
          </section>}

          {state.message ? (
            <div
              className={[
                "mt-5 rounded-2xl px-4 py-3 text-sm leading-6",
                state.type === "error"
                  ? "bg-red-50 text-red-700"
                  : state.type === "creating"
                    ? "bg-neutral-900 text-white"
                    : "bg-neutral-100 text-neutral-500",
              ].join(" ")}
            >
              {state.message}
            </div>
          ) : null}
        </section>
      </div>

      {diaryDialog&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
        <div role="dialog" aria-modal="true" aria-labelledby="diary-format-title" className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl bg-white p-5 shadow-xl">
          <h2 id="diary-format-title" className="text-xl font-bold">{msg(diaryDialog==="personal"?"diary.name":"diary.exchangeName")}</h2>
          <BookWritingHint mode={diaryDialog}/>
          <label className="mt-4 block text-sm font-bold">{msg("diary.title")}<input value={diaryTitle} onChange={e=>setDiaryTitle(e.target.value)} disabled={state.type==="creating"||!!diaryRequest.current} maxLength={120} autoFocus className="mt-2 block w-full rounded-xl border px-3 py-2 text-base font-normal"/></label>
          {diaryDialog==="exchange"&&<p className="mt-3 text-xs text-neutral-600">{msg("diary.plusRequired")}</p>}
          {state.message&&<p role="status" className={"mt-3 text-sm "+(state.type==="error"?"text-red-700":"text-neutral-500")}>{state.message}</p>}
          <div className="mt-5 flex justify-end gap-2">
            <button type="button" disabled={state.type==="creating"} onClick={()=>{setDiaryDialog(null);diaryRequest.current=null;setState({type:"idle",message:""});}} className="rounded-xl border px-4 py-2 text-sm">{t("キャンセル","Cancel")}</button>
            <button type="button" disabled={!diaryTitle.trim()||state.type==="creating"} onClick={()=>void createDiary()} className="rounded-xl bg-[#18332b] px-4 py-2 text-sm font-bold text-white disabled:opacity-50">{msg("create.title")}</button>
          </div>
        </div>
      </div>}
      {pendingWebTemplate ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="presentation"
          onMouseDown={(event) => {
            if (
              event.target === event.currentTarget &&
              state.type !== "creating"
            ) {
              setPendingWebTemplate(null);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="web-create-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div
              id="web-create-title"
              className="text-lg font-bold text-neutral-950"
            >
              {t("WEBサイトを作成","Create a website")}
            </div>

            <p className="mt-3 text-sm leading-7 text-neutral-600">
              {t("WEBサイトで使用する公開URLを決めてください。","Choose your website URL.")}
            </p>

            <label className="mt-5 block">
              <span className="text-xs font-bold text-neutral-700">
                {t("公開URL","Public URL")}
              </span>

              <div className="mt-2 rounded-2xl border border-neutral-200 bg-neutral-50 p-3">
                <div className="break-all text-xs leading-6 text-neutral-500">
                  https://www.parari.app/{webUsername}/
                </div>

                <input
                  type="text"
                  value={webSlug}
                  maxLength={50}
                  autoFocus
                  disabled={state.type === "creating"}
                  onChange={(event) => {
                    const nextValue =
                      normalizeWebSlugInput(
                        event.target.value,
                      );

                    setWebSlug(nextValue);
                    setWebSlugError(
                      getWebSlugError(nextValue),
                    );
                  }}
                  className="mt-2 w-full rounded-xl border border-neutral-300 bg-white px-3 py-2.5 text-sm font-bold text-neutral-950 outline-none transition focus:border-neutral-600 disabled:opacity-60"
                  placeholder="web"
                />
              </div>
            </label>

            <p className="mt-2 text-xs leading-6 text-neutral-500">
              半角英小文字・数字・ハイフンが使えます。
              3〜50文字で入力してください。
            </p>

            {webSlugError ? (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs leading-6 text-red-700">
                {webSlugError}
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-green-50 px-3 py-2 text-xs leading-6 text-green-700">
                作成時にURLが利用可能か確認します。
              </div>
            )}

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                disabled={state.type === "creating"}
                onClick={() => {
                  setPendingWebTemplate(null);
                  setWebSlugError("");
                }}
                className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold text-neutral-600 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {t("キャンセル","Cancel")}
              </button>

              <button
                type="button"
                disabled={
                  state.type === "creating" ||
                  Boolean(getWebSlugError(webSlug))
                }
                onClick={async () => {
                  const error = getWebSlugError(
                    webSlug,
                  );

                  if (error) {
                    setWebSlugError(error);
                    return;
                  }

                  await submitCreate(
                    pendingWebTemplate,
                    webSlug,
                  );
                }}
                className="rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {state.type === "creating"
                  ? "作成しています..."
                  : "作成する"}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {showUsernameRequiredDialog ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              setShowUsernameRequiredDialog(false);
            }
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="username-required-title"
            className="w-full max-w-md rounded-3xl bg-white p-6 shadow-2xl"
          >
            <div
              id="username-required-title"
              className="text-lg font-bold text-neutral-950"
            >
              {t("ユーザー名の設定が必要です","A username is required")}
            </div>

            <p className="mt-3 text-sm leading-7 text-neutral-600">
              WEBサイトの公開URLにはユーザー名を使用します。
              WEBサイトを作成する前に、ユーザー名を設定してください。
            </p>

            <div className="mt-2 rounded-2xl bg-neutral-100 px-4 py-3 text-xs leading-6 text-neutral-500">
              公開URL：
              <br />
              https://www.parari.app/ユーザー名/サイト名
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowUsernameRequiredDialog(false);
                }}
                className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold text-neutral-600 transition hover:bg-neutral-50"
              >
                {t("キャンセル","Cancel")}
              </button>

              <button
                type="button"
                onClick={() => {
                  router.push("/my/profile");
                }}
                className="rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-700"
              >
                {t("ユーザー名を設定する","Set username")}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </main>
  );
}

const RESERVED_WEB_SLUGS = new Set([
  "admin",
  "api",
  "billing",
  "dev",
  "editor",
  "editor-v2",
  "login",
  "my",
  "new",
  "p",
  "profile",
  "settings",
  "signup",
  "tools",
  "works",
]);

function normalizeWebSlugInput(
  value: string,
): string {
  return String(value ?? "")
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9-]/g, "")
    .replace(/-{2,}/g, "-")
    .slice(0, 50);
}

function getWebSlugError(
  value: string,
): string {
  const slug = String(value ?? "").trim();

  if (slug.length < 3) {
    return "URL名は3文字以上で入力してください。";
  }

  if (slug.length > 50) {
    return "URL名は50文字以内で入力してください。";
  }

  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return "先頭・末尾にハイフンは使えません。";
  }

  if (RESERVED_WEB_SLUGS.has(slug)) {
    return "このURL名は予約されているため使用できません。";
  }

  return "";
}

function createStableSlug(kind: string): string {
  const prefix =
    kind === "book"
      ? "book"
      : kind === "web"
        ? "web"
        : "page";

  if (typeof crypto !== "undefined" && "randomUUID" in crypto) {
    return `${prefix}-${crypto.randomUUID().replace(/-/g, "").slice(0, 12)}`;
  }

  return `${prefix}-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}
