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
import {localizeTemplate,createErrorKey} from "@/lib/parari/templates/localizeTemplate";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import { useRouter,usePathname } from "next/navigation";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";
import { supabase } from "@/lib/supabaseClient";
import {useCalendarPageExtension,useExchangeDiaryExtension,useLectureExtension,useVideoMixerExtension,useCollaborationExtension,useFortuneExtension,useGameExtension,useMultilingualExtension,useNewsletterExtension,useStepbookExtension} from "@/components/parari/settings/LectureExtensionOption";
import {makeStepbookTemplate} from "@/lib/parari/templates/stepbookTemplate";
import {makeNewsletterBookTemplate} from "@/lib/parari/templates/newsletterTemplate";
import {newsletterBookCopy} from "@/lib/parari/extensions/newsletterCopy";
import {createGameConfig,serializeGamePanel} from "@/components/parari/panels/game/gameConfig";
import {createFortunePanel} from "@/components/parari/panels/fortune/fortuneSsot";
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
  const {t:msg,locale}=usePreferredUiLocale("ja");
  const videoOnly=usePathname()==="/my/video-mixer/new";
  const diary=useCalendarPageExtension(),exchange=useExchangeDiaryExtension();
  const lecture=useLectureExtension(),video=useVideoMixerExtension(),collaboration=useCollaborationExtension();
  const fortune=useFortuneExtension(),game=useGameExtension();
  const multilingual=useMultilingualExtension();
  const newsletter=useNewsletterExtension();
  const stepbook=useStepbookExtension();
  const [selectedExtension,setSelectedExtension]=React.useState<string|null>(null);
  React.useEffect(()=>{const id=new URLSearchParams(location.search).get("extension");if(isExtensionId(id))setSelectedExtension(id);},[]);
  const [diaryDialog,setDiaryDialog]=React.useState<DiaryMode|null>(null);
  const [diaryTitle,setDiaryTitle]=React.useState("");
  const diaryRequest=React.useRef<{id:string;slug:string}|null>(null);
  const diaryCreating=React.useRef(false);
  const diaryModes=availableDiaryModes(!diary.loading&&diary.enabled,!exchange.loading&&exchange.enabled);
  const extensionPreferences={"calendar-panel":diary,"exchange-diary":exchange,lecture,"video-mixer":video,collaboration,fortune,game,multilingual,newsletter,stepbook};
  const extensionCardsVisible=Object.values(extensionPreferences).some(pref=>!pref.loading&&pref.enabled);
  const selectedPreference=isExtensionId(selectedExtension)?extensionPreferences[selectedExtension]:null;
  const selectedExtensionNeedsSetup=!!selectedPreference&&!selectedPreference.loading&&!selectedPreference.enabled;
  const [videoAccess,setVideoAccess]=React.useState<VideoAccess|null>(null);
  React.useEffect(()=>{let live=true;void loadVideoAccess().then(a=>{if(live)setVideoAccess(a)}).catch(()=>{});return()=>{live=false};},[]);
  React.useEffect(()=>{router.prefetch("/writing/new");},[router]);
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
      message: msg("diary.creating"),
    });

    setWebSlugError("");
    const localized=localizeTemplate(template,locale);

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      setState({
        type: "error",
        message: msg("create.sessionFailed"),
      });
      return;
    }

    if(videoOnly){try{await rememberVideoHome();}catch{setState({type:"error",message:msg("extensions.saveFailed")});return;}}
    try {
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
          initialTitle: localized.initialTitle,
          ssot: localized.ssot,
          ...(template.id==="video-composition"?{videoComposition:true}:{}),
          ...(template.id==="lecture"?{lectureComposition:true}:{}),
          ...(template.id==="collaboration-book"?{collaborationComposition:true}:{}),
          ...((template.id==="newsletter"||template.id==="newsletter-book")?{privateWork:true}:{}),
          ...(template.id==="stepbook"?{privateWork:true}:{}),
          ...(template.id==="game"?{privateWork:true}:{}),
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
        setWebSlugError(result.code==="WEB_LIMIT_REACHED"?"limit":"invalid");
        setState({
          type: "idle",
          message: "",
        });
        return;
      }

      setState({
        type: "error",
        message:
          msg(createErrorKey(result?.code,response.status)),
      });
      return;
    }

    router.push(
      videoOnly?`/my/video-mixer/edit/${encodeURIComponent(result.id)}`:template.id==="collaboration-book"?`/editor-v2/${encodeURIComponent(result.id)}`:template.kind === "book"
        ? `/editor/book/${result.id}`
        : `/writing/${result.id}${template.id==="video-composition"?("?mode=editing"+(videoOnly?"&from=video":"")):(template.id==="game"||template.id==="fortune"||template.id==="multilingual"||template.id==="newsletter")?"?mode=editing":""}`,
    );
    } catch { setState({type:"error",message:msg("create.createFailed")}); }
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
      if(!response.ok||!result?.ok||!result.id)throw Error(msg(createErrorKey(result?.code,response.status)));
      // The existing activation RPC is the sole authority for contribution permissions.
      // If it is temporarily unavailable, the same empty private BOOK opens for retry.
      if(mode==="exchange"){
        try{await fetch("/api/collaboration/contributions",{method:"POST",headers,body:JSON.stringify({action:"activate",bookId:result.id})});}catch{}
        router.push("/collaboration/book/"+encodeURIComponent(result.id));
      }else router.push("/editor/book/"+encodeURIComponent(result.id));
    }catch(error){const text=error instanceof Error?error.message:"";setState({type:"error",message:[msg("library.loginNeeded"),msg("diary.plusRequired"),msg("create.limitReached"),msg("create.createFailed")].includes(text)?text:msg("diary.createFailed")});}
    finally{diaryCreating.current=false;}
  }

  const createFromTemplate = async (template: ParariTemplate) => {
    if (template.id === "page-basic" && template.kind === "page") {
      router.push("/writing/new");
      return;
    }
    if (state.type === "creating") {
      return;
    }

    // PAGE and BOOK creation already authenticates in submitCreate and again on the server.
    // Reserve this preliminary user lookup for WEB's username requirement only.
    if (template.kind !== "web") {
      await submitCreate(template, createStableSlug(template.kind));
      return;
    }

    setState({
      type: "creating",
      message: msg("diary.creating"),
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setState({
        type: "error",
        message: msg("library.loginNeeded"),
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
            msg("create.usernameCheckFailed"),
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

  };

  return (
    <main lang={locale} className="min-h-screen bg-neutral-100 px-4 py-8">
      <div className="mx-auto max-w-3xl">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <a
            href={videoOnly?"/my/video-mixer":"/my/works"}
            className="text-xs font-bold text-neutral-400 transition hover:text-neutral-700"
          >
            {videoOnly?"← My LOCAL":"← "+msg("studio.myWorks")}
          </a>
          <PublicLocaleSelect locale={locale} inPlace disabled={state.type==="creating"}/>
          {!videoOnly&&<ParticipationReturn />}
        </div>

        <section className="rounded-3xl bg-white p-6 shadow-sm">
          <div className="mb-6">
            <div className="text-xs font-bold tracking-[0.2em] text-neutral-400">
              {videoOnly?"PARARI · LOCAL":"PARARI · STUDIO · "+msg("create.title")}
            </div>
            <h1 className="mt-2 text-2xl font-bold text-neutral-950">
              {msg("create.title")}
            </h1>
            <p className="mt-3 text-sm leading-7 text-neutral-500">
              {msg("create.intro")}
            </p>
          </div>

          {!videoOnly&&process.env.NEXT_PUBLIC_PARARI_PHOTO_DIARY_ENABLED==="1"&&<div className="mb-4 rounded-2xl border border-blue-200 bg-blue-50/50 p-4">
            <div className="font-bold text-neutral-900">{msg("photoDiary.title")}</div>
            <p className="mt-1 text-sm text-neutral-600">{msg("photoDiary.description")}</p>
            <a href="/my/photo-diary" className="mt-3 inline-flex rounded-full border border-blue-300 bg-white px-4 py-2 text-sm font-semibold text-blue-900 hover:bg-blue-100">{msg("photoDiary.select")}</a>
          </div>}
          {!videoOnly&&<div className="mb-4 rounded-2xl border border-emerald-200 bg-emerald-50/40 p-4">
            <div className="font-bold text-neutral-900">{msg("create.pdfTitle")}</div>
            <p className="mt-1 text-sm leading-6 text-neutral-600">
              {msg("create.pdfDescription")}
            </p>
            <a href="/my/import-pdf" className="mt-3 inline-flex rounded-full border border-emerald-300 bg-white px-4 py-2 text-sm font-semibold text-emerald-900 hover:bg-emerald-100">
              {msg("create.pdfAction")}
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
                  {template.id==="page-basic"?msg("create.pageTitle"):template.id==="book-basic"?msg("create.bookTitle"):template.title}
                </div>
                <div className="mt-2 text-xs leading-6 text-neutral-500">
                  {template.id==="video-composition"?msg("create.video"):template.id==="lecture"?msg("create.lecture"):template.id==="page-basic"?msg("create.pageDescription"):msg("create.bookDescription")}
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
            {extensionCardsVisible?<div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h2 className="text-sm font-bold text-neutral-700">PARARI EXTENSIONS</h2><a href="/my/settings#extensions" className="rounded-lg border px-3 py-2 text-xs font-semibold">{msg("common.settings")}</a></div>:<a href="/my/settings#extensions" className="text-xs font-semibold text-neutral-600 underline underline-offset-4">EXTENSIONS · {msg("common.settings")}</a>}
            {extensionCardsVisible&&<div className="grid gap-3 sm:grid-cols-2">
             {defaultParariTemplates.filter(template=>template.id==="collaboration-book"&&!collaboration.loading&&collaboration.enabled).map(template=>{
               const id="collaboration";
               return <button key={template.id} type="button" disabled={state.type==="creating"} onClick={()=>void createFromTemplate(template)} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension===id?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}>
                 <span className="block font-bold">COLLABORATION</span><span className="mt-2 block text-sm text-neutral-600">{msg("extensions.collaboration.description")}</span>
               </button>;
             })}
             {diaryModes.map(mode=><button key={mode} type="button" disabled={state.type==="creating"} onClick={()=>openDiary(mode)} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension===(mode==="personal"?"calendar-panel":"exchange-diary")?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}>
              <span className="block text-base font-bold text-neutral-900">{mode==="personal"?"CALENDAR PANEL":msg("diary.exchangeName")}</span>
              <span className="mt-2 block text-sm leading-6 text-neutral-600">{msg(mode==="personal"?"diary.description":"diary.exchangeDescription")}</span>
             </button>)}
             {!game.loading&&game.enabled&&<button type="button" disabled={state.type==="creating"} onClick={()=>void createFromTemplate({id:"game",kind:"page",title:"GAME PANEL",description:msg("extensions.game.description"),initialTitle:"GAME PANEL",ssot:"[PAGE]\ntitle: GAME PANEL\nvisibility: private\n\n"+serializeGamePanel(createGameConfig())})} className={"rounded-2xl border bg-emerald-50 p-5 text-left hover:bg-emerald-100 disabled:opacity-50 "+(selectedExtension==="game"?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}><span className="block font-bold">GAME PANEL</span><span className="mt-2 block text-sm text-neutral-600">{msg("extensions.game.description")}</span></button>}
             {!fortune.loading&&fortune.enabled&&<button type="button" disabled={state.type==="creating"} onClick={()=>void createFromTemplate({id:"fortune",kind:"page",title:"FORTUNE PANEL",description:msg("extensions.fortune.description"),initialTitle:"FORTUNE PANEL",ssot:"[PAGE]\ntitle: FORTUNE PANEL\nvisibility: private\n\n"+createFortunePanel()})} className={"rounded-2xl border bg-purple-50 p-5 text-left hover:bg-purple-100 disabled:opacity-50 "+(selectedExtension==="fortune"?"border-purple-700 ring-2 ring-purple-200":"border-purple-200")}><span className="block font-bold">FORTUNE PANEL</span><span className="mt-2 block text-sm text-neutral-600">{msg("extensions.fortune.description")}</span></button>}
             {!multilingual.loading&&multilingual.enabled&&<button type="button" disabled={state.type==="creating"} onClick={()=>void createFromTemplate({id:"multilingual",kind:"page",title:"MULTILINGUAL",description:msg("extensions.multilingual.description"),initialTitle:msg("create.newPage"),ssot:"[PAGE]\ntitle: "+msg("create.newPage")+"\nvisibility: private\nmultilingual: true\n\n[T]\n"+msg("create.bodyPrompt")})} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension==="multilingual"?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}><span className="block font-bold">MULTILINGUAL</span><span className="mt-2 block text-sm text-neutral-600">{msg("extensions.multilingual.description")}</span></button>}
             {!stepbook.loading&&stepbook.enabled&&<button type="button" disabled={state.type==="creating"} onClick={()=>void createFromTemplate(makeStepbookTemplate(locale))} className="rounded-2xl border border-blue-200 bg-blue-50/50 p-5 text-left hover:bg-blue-50 disabled:opacity-50"><span className="block font-bold">STEPBOOK</span><span className="mt-2 block text-sm text-neutral-600">{msg("extensions.stepbook.description")}</span></button>}
             {!newsletter.loading&&newsletter.enabled&&<button type="button" disabled={state.type==="creating"} onClick={()=>void createFromTemplate(makeNewsletterBookTemplate(locale))} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension==="newsletter"?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}>
               <span className="block font-bold">NEWSLETTER</span><span className="mt-2 block text-sm text-neutral-600">{msg("extensions.newsletter.description")}</span><span className="mt-2 block text-xs leading-5 text-neutral-500">{newsletterBookCopy[locale][1]}</span>
             </button>}
               {defaultParariTemplates.filter(template=>template.id==="lecture"&&!lecture.loading&&lecture.enabled).map(template=>{
               const id="lecture";
               return <button key={template.id} type="button" disabled={state.type==="creating"} onClick={()=>void createFromTemplate(template)} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension===id?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}>
                 <span className="block font-bold">LECTURE</span><span className="mt-2 block text-sm text-neutral-600">{msg("create.lecture")}</span>
               </button>;
             })}
             {defaultParariTemplates.filter(template=>template.id==="video-composition"&&!video.loading&&video.enabled).map(template=><button key={template.id} type="button" disabled={state.type==="creating"||!videoAccess?.canCreate} onClick={()=>void createFromTemplate(template)} className={"rounded-2xl border bg-emerald-50/50 p-5 text-left hover:bg-emerald-50 disabled:opacity-50 "+(selectedExtension==="video-mixer"?"border-emerald-700 ring-2 ring-emerald-200":"border-emerald-200")}>
               <span className="block font-bold">VIDEO MIXER</span><span className="mt-2 block text-sm text-neutral-600">{msg("create.video")}</span>
             </button>)}
            </div>}
            {isExtensionId(selectedExtension)&&selectedExtensionNeedsSetup&&<a href={extensionStartHref(selectedExtension,locale)} className="mt-3 block w-fit rounded-lg border px-3 py-2 text-sm">{extensionSetup[selectedExtension].name} · {msg("common.settings")}</a>}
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
            <button type="button" disabled={state.type==="creating"} onClick={()=>{setDiaryDialog(null);diaryRequest.current=null;setState({type:"idle",message:""});}} className="rounded-xl border px-4 py-2 text-sm">{msg("common.cancel")}</button>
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
              {msg("create.webCreate")}
            </div>

            <p className="mt-3 text-sm leading-7 text-neutral-600">
              {msg("create.webChooseUrl")}
            </p>

            <label className="mt-5 block">
              <span className="text-xs font-bold text-neutral-700">
                {msg("create.publicUrl")}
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
              {msg("create.webSlugHelp")}
            </p>

            {webSlugError ? (
              <div className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs leading-6 text-red-700">
                {msg(webSlugError==="limit"?"create.limitReached":"create.webUnavailable")}
              </div>
            ) : (
              <div className="mt-3 rounded-xl bg-green-50 px-3 py-2 text-xs leading-6 text-green-700">
                {msg("create.webCheck")}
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
                {msg("common.cancel")}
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
                  ? msg("diary.creating")
                  : msg("create.createAction")}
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
              {msg("create.usernameRequired")}
            </div>

            <p className="mt-3 text-sm leading-7 text-neutral-600">
              {msg("create.usernameExplain")}
            </p>

            <div className="mt-2 rounded-2xl bg-neutral-100 px-4 py-3 text-xs leading-6 text-neutral-500">
              {msg("create.publicUrl")}:
              <br />
              https://www.parari.app/username/site-name
            </div>

            <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => {
                  setShowUsernameRequiredDialog(false);
                }}
                className="rounded-xl border border-neutral-200 px-4 py-2.5 text-sm font-bold text-neutral-600 transition hover:bg-neutral-50"
              >
                {msg("common.cancel")}
              </button>

              <button
                type="button"
                onClick={() => {
                  router.push("/my/profile");
                }}
                className="rounded-xl bg-neutral-900 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-neutral-700"
              >
                {msg("create.setUsername")}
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
    return "invalid";
  }

  if (slug.length > 50) {
    return "invalid";
  }

  if (
    !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)
  ) {
    return "invalid";
  }

  if (RESERVED_WEB_SLUGS.has(slug)) {
    return "invalid";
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
