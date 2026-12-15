"use client";

import { PageOpeningLanguageContext } from "@/components/parari/panels/pageinfo/PageOpeningLanguageContext";
import type {PageOpeningLanguage} from "@/lib/parari/i18n/pageViewerLanguage";
import { pageTranslationSourceOnly,readPageTranslationFooter } from "@/lib/parari/i18n/pageTranslationSsot";
import { WorkLimitsNotice, DraftRecovery } from "@/components/parari/WorkLimitsNotice";
import { isLegacyBookSsot, isReferenceBookSsot } from "@/lib/parari/book/pageRefs";
import {isWebLikeSsot} from "@/components/parari/viewer-v2/web/webSsot";
import { isContributionBook } from "@/lib/parari/book/contributions";
import { useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter,usePathname } from "next/navigation";
import {isVideoPage} from "@/lib/parari/video/videoPage";
import { useParticipationLeaveGuard } from "@/components/parari/navigation/ParticipationProvider";
import { supabase } from "@/lib/supabaseClient";
import { VideoMixerOwnerContext } from "@/components/parari/panels/videoMixer/VideoMixerPanel";
import {canEditVideoWork,videoOfflineExpiry} from "@/lib/billing/videoAccess";
import {loadVideoAccess} from "@/lib/billing/loadVideoAccess";
import {useMultilingualExtension,useVideoMixerExtension} from "@/components/parari/settings/LectureExtensionOption";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import CanonicalSsotInspector from "@/components/parari/writing/CanonicalSsotInspector";

import { isPageLocalizationEligible } from "@/lib/parari/i18n/pageContentLocale";
import { issueContext, issueParent } from "@/lib/parari/newsletter/issueNavigation";
import {usesStandardPageEditor} from "@/lib/parari/authoring/pageEditorMode";
import { PagePanelComposer } from "@/components/parari/mvp/PagePanelComposer";
import {canSetWorkPalette,readWorkPalette,workPaletteStyle,writeWorkPalette} from "@/lib/parari/ssot-v2/workPalette";
import {WorkPalettePicker} from "@/components/parari/panels/shared/WorkPalettePicker";
import WritingSsotSurface from "@/components/parari/writing/WritingSsotSurface";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { ParariOwnerTopBar, ParariTopBarButton } from "@/components/parari/ParariTopBars";

type WorkRow = {
  id: string;
  owner: string;
  title: string | null;
  content: string | null;
  revision: number;
  visibility: string|null;
  created_at: string | null;
};

export default function WritingWorkPage() {
  const router = useRouter();
  const params = useParams<{ id: string }>();
  const workId = decodeURIComponent(params.id);
  const isInstantNew = workId === "new";
  const instantBlankSsot = createBlankPageSsot();

  const {t,locale}=usePreferredUiLocale("ja");
  const multilingualExtension=useMultilingualExtension();
  const videoMixerExtension=useVideoMixerExtension();
  const [mixerAllowed,setMixerAllowed]=useState(false);
  const mixerCreationEnabled=mixerAllowed&&!videoMixerExtension.loading&&videoMixerExtension.enabled;
  const [mixerAccessUntil,setMixerAccessUntil]=useState(0);
  const fromVideo=usePathname().startsWith("/my/video-mixer/edit/");
  const [mixerBusy,setMixerBusy]=useState(false);
  const [privatizing,setPrivatizing]=useState(false);
  const [work, setWork] = useState<WorkRow | null>(isInstantNew ? {id:"new",owner:"",title:null,content:instantBlankSsot,revision:0,visibility:"unlisted",created_at:null} : null);
  const [openingLanguage,setOpeningLanguage]=useState<PageOpeningLanguage>("original");
  const openingLanguageRef=useRef<PageOpeningLanguage>("original");
  // 2026-12-15 JST | Keep the verified BOOK separate from editable PAGE content.
  const [parentBook,setParentBook] = useState<{id:string;owner:string;title:string|null;content:string}|null>(null);
  const [contribution,setContribution]=useState<{bookId:string;deliveredAt:string|null}|null>(null);
  const [delivering,setDelivering]=useState(false);
  const deliveryLock=useRef(false);
  useEffect(()=>{let live=true;setContribution(null);if(isInstantNew)return()=>{live=false;};async function check(){try{const {data:{session}}=await supabase.auth.getSession();if(!session)return;const r=await fetch("/api/collaboration/contribution-status?pageId="+encodeURIComponent(workId),{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});const j=await r.json();if(live&&r.ok&&j.ok)setContribution(j.contribution);}catch{}}void check();return()=>{live=false;};},[workId,isInstantNew]);
  const [title, setTitle] = useState("");
  const [mainImageUrl, setMainImageUrl] = useState("");
  const [showTitle, setShowTitle] = useState(false);
  const [ssot, setSsot] = useState(isInstantNew ? instantBlankSsot : "");
  const parentId = useMemo(()=>issueParent(ssot),[ssot]);
  const currentIssue = useMemo(()=>parentBook && work?.id===workId && parentBook.owner===work.owner && parentBook.id===parentId
    ? issueContext(parentBook,workId) : null,[parentBook,workId,work,parentId]);
  const bookSource = currentIssue ? parentBook?.content : undefined;
  useEffect(()=>{
    setParentBook(null);
    if(!parentId || work?.id!==workId || !work.owner)return;
    let cancelled=false;
    const owner=work.owner;
    void supabase.from("parari_books").select("id,owner,title,content")
      .eq("id",parentId).eq("owner",owner).or("is_deleted.is.null,is_deleted.eq.false")
      .maybeSingle().then(({data:parent,error})=>{
        if(!cancelled&&!error&&parent?.owner===owner&&parent.id===parentId&&typeof parent.content==="string")
          setParentBook(parent);
      });
    return ()=>{cancelled=true;};
  },[parentId,work?.id,work?.owner,workId]);
  const [state, setState] = useState<"loading" | "idle" | "saving" | "saved" | "error">(isInstantNew ? "idle" : "loading");
  const [message, setMessage] = useState("");
  const [editingPinned, setEditingPinned] = useState(false);
  const [focusWriting,setFocusWriting]=useState(isInstantNew);
  const [legacyRecovery,setLegacyRecovery]=useState(false);
  const [extractingPage, setExtractingPage] = useState(false);
  const [lastExtractedPageId, setLastExtractedPageId] = useState<string | null>(null);
  const [promotingToBook, setPromotingToBook] = useState(false);

  const workRef = useRef<WorkRow | null>(null);
  const instantCreatePromiseRef = useRef<Promise<WorkRow> | null>(null);
  const ssotRef = useRef(isInstantNew ? instantBlankSsot : "");
  const titleRef = useRef("");
  const mainImageUrlRef = useRef("");
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const saveLockRef = useRef(false);
  const savePromiseRef = useRef<Promise<boolean> | null>(null);
  const savedSnapshotRef = useRef<{ title: string; ssot: string; openingLanguage:PageOpeningLanguage } | null>(isInstantNew ? {title:"",ssot:instantBlankSsot,openingLanguage:"original"} : null);
  const navigationLockRef = useRef(false);
  const [showInternalSsotUi, setShowInternalSsotUi] = useState(false);
  const controlCandidateRef = useRef(false);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (isInstantNew) {
        const createTask = instantCreatePromiseRef.current ?? (async (): Promise<WorkRow> => {
          const {data:{session},error:sessionError}=await supabase.auth.getSession();
          if(sessionError||!session?.access_token)throw new Error(t("library.loginNeeded"));
          const createRequestId=crypto.randomUUID();
          const response=await fetch("/api/works/create",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({createRequestId,stableSlug:`page-${createRequestId.replace(/-/g,"").slice(0,12)}`,template:{kind:"page",initialTitle:"",ssot:instantBlankSsot}})});
          const result=await response.json().catch(()=>null);
          if(!response.ok||!result?.ok||!result.id)throw new Error(result?.message??t("studio.saveFailed"));
          const {data,error}=await supabase.from("parari_books").select("id,owner,title,content,revision,visibility,created_at").eq("id",result.id).maybeSingle<WorkRow>();
          if(error||!data)throw new Error(t("studio.openFailed"));
          return data;
        })();
        instantCreatePromiseRef.current=createTask;
        void createTask.then(async created=>{
          if(cancelled)return;
          workRef.current=created;setWork(created);
          const saved=await flushSave();
          if(!cancelled&&saved&&!navigationLockRef.current)router.replace(`/writing/${encodeURIComponent(created.id)}`);
        }).catch(error=>{
          if(cancelled)return;
          setState("error");setMessage(error instanceof Error?error.message:t("studio.saveFailed"));
        });
        return;
      }
      const { data: { session }, error: sessionError } = await supabase.auth.getSession();
      const user = session?.user ?? null;
      if (sessionError || !user || cancelled) {
        setState("error");
        setMessage(t("library.loginNeeded"));
        return;
      }

      const { data, error } = await supabase
        .from("parari_books")
        .select("id,owner,title,content,revision,visibility,created_at")
        .eq("id", workId)
        .or("is_deleted.is.null,is_deleted.eq.false")
        .maybeSingle<WorkRow>();

      if (cancelled) return;

      if (!error && data && isContributionBook(data.content)) {
        router.replace(`/collaboration/book/${encodeURIComponent(data.id)}`);
        return;
      }
      if (error || !data || data.owner !== user.id) {
        setState("error");
        setMessage(t("studio.openFailed"));
        return;
      }

      if(fromVideo&&!isVideoPage(data.content)){setState("error");setMessage(t("studio.notVideo"));return;}
      if (isReferenceBookSsot(data.content ?? "")) {
        router.replace(`/editor/book/${encodeURIComponent(data.id)}`);
        return;
      }
      if (isLegacyBookSsot(data.content ?? "") || isWebLikeSsot(data.content ?? "")) {
        router.replace(`/editor-v2/${encodeURIComponent(data.id)}`);
        return;
      }

      // VIDEO quota is optional for the initial writing surface. Start its check in parallel
      // and let ordinary PAGE authors begin typing while the quota request completes.
      const accessPromise=loadVideoAccess().catch(()=>null);
      const loadedSsot = pageTranslationSourceOnly(data.content ?? createBlankPageSsot());
      const existingMixer=parseBlocks(loadedSsot).some(b=>b.kind==="panel"&&b.tag==="VIDEO_MIXER");
      const applyMixerAccess=(access: Awaited<typeof accessPromise>)=>{
        if(cancelled)return;
        const allowed=!!access&&(existingMixer?canEditVideoWork(access,workId):access.canCreate);
        setMixerAllowed(allowed);setMixerAccessUntil(allowed?videoOfflineExpiry():0);
      };
      if(fromVideo||existingMixer){
        applyMixerAccess(await accessPromise);
        if(cancelled)return;
      }else{
        void accessPromise.then(applyMixerAccess);
      }
      const parsed = parsePageMeta(loadedSsot);
      const resolvedTitle =
        parsed.title ||
        (issueParent(loadedSsot) && /^author:/i.test(data.title?.trim()??"") ? "" :
        (String(data.title ?? "").toLowerCase() === "untitled"
          ? ""
          : String(data.title ?? "")));


      // Ordinary PAGEs now open in the single writing surface by default.
      // The prior editor remains reachable explicitly as ?mode=legacy.
      const query=new URLSearchParams(window.location.search);const requestedMode=fromVideo?"editing":query.get("mode");
      setLegacyRecovery(requestedMode==="legacy"&&!fromVideo&&!existingMixer);
      setFocusWriting(usesStandardPageEditor(loadedSsot,requestedMode,fromVideo));
      setEditingPinned(requestedMode==="legacy"||requestedMode==="editing"||(hasPageBodyContent(loadedSsot) && requestedMode !== "writing"));

      workRef.current = data;
      ssotRef.current = loadedSsot;
      titleRef.current = resolvedTitle;
      mainImageUrlRef.current = parsed.mainImageUrl;
      const opening=readPageTranslationFooter(data.content??"")?.index?.openingLanguage??"original";
      openingLanguageRef.current=opening;setOpeningLanguage(opening);
      savedSnapshotRef.current = { title: issueParent(loadedSsot) ? resolvedTitle.trim() : String(data.title ?? "").trim(), ssot: loadedSsot,openingLanguage:opening };

      setWork(data);
      setSsot(loadedSsot);
      setTitle(resolvedTitle);
      setMainImageUrl(parsed.mainImageUrl);
      setShowTitle(Boolean(resolvedTitle));
      setState("idle");
    }

    void load();

    return () => {
      cancelled = true;
    };
  }, [router, workId,fromVideo]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Control" && !event.repeat) {
        controlCandidateRef.current = true;
        return;
      }

      if (event.ctrlKey) {
        controlCandidateRef.current = false;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key !== "Control") return;

      const shouldToggle = controlCandidateRef.current;
      controlCandidateRef.current = false;

      if (shouldToggle&&legacyRecovery&&!focusWriting) {
        setEditingPinned((current) => !current);
      }
    };

    const onBlur = () => {
      controlCandidateRef.current = false;
    };

    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("keyup", onKeyUp, true);
    window.addEventListener("blur", onBlur);

    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("keyup", onKeyUp, true);
      window.removeEventListener("blur", onBlur);
    };
  }, [focusWriting,legacyRecovery]);

  // Save the latest title and SSOT together. A single in-flight writer also
  // serializes edits made while the network request is running.
  function scheduleSave(nextSsot: string) {
    ssotRef.current = nextSsot;
    setSsot(nextSsot);
    const panelTitle = parsePageMeta(nextSsot).title;
    if (panelTitle !== titleRef.current) {
      titleRef.current = panelTitle;
      setTitle(panelTitle);
      setShowTitle(Boolean(panelTitle));
    }
    setState("idle");
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => { void flushSave(); }, 900);
  }

  function changeOpeningLanguage(value:PageOpeningLanguage){
    openingLanguageRef.current=value;setOpeningLanguage(value);
    setState("idle");
    if(saveTimerRef.current)clearTimeout(saveTimerRef.current);
    saveTimerRef.current=setTimeout(()=>{void flushSave();},900);
  }

  async function flushSave(): Promise<boolean> {
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
      saveTimerRef.current = null;
    }
    if (savePromiseRef.current) return savePromiseRef.current;
    if (!workRef.current && isInstantNew && instantCreatePromiseRef.current) {
      try {
        const created=await instantCreatePromiseRef.current;
        if(!workRef.current){workRef.current=created;setWork(created);}
      } catch { return false; }
    }
    if (!workRef.current) return false;

    const task = (async (): Promise<boolean> => {
      while (true) {
        const currentWork = workRef.current;
        if (!currentWork) return false;
        const content = ssotRef.current;
        const opening=openingLanguageRef.current;
        const currentTitle = titleRef.current.trim();
        if (savedSnapshotRef.current?.ssot === content &&
            savedSnapshotRef.current.title === currentTitle && savedSnapshotRef.current.openingLanguage===opening) return true;

        setState("saving");
        setMessage("");
        try {
          const { data: { session } } = await supabase.auth.getSession();
          if (!session?.access_token) throw new Error(t("studio.verifySession"));

          const response = await fetch("/api/works/update", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              workId: currentWork.id,
              title: currentTitle,
              content,
              ...(savedSnapshotRef.current?.openingLanguage!==opening?{openingLanguage:opening}:{}),
              expectedRevision: currentWork.revision,
            }),
          });
          const result = await response.json().catch(() => null);
          if (!response.ok || !result?.ok || typeof result.revision !== "number") {
            throw new Error(result?.message ?? t("studio.saveFailed"));
          }

          const nextWork: WorkRow = {
            ...currentWork, title: currentTitle, content, revision: result.revision,
          };
          workRef.current = nextWork;
          savedSnapshotRef.current = { title: currentTitle, ssot: content,openingLanguage:opening };
          setWork(nextWork);

          // If another change arrived during this request, send it with the
          // new revision before allowing navigation.
          if (ssotRef.current === content && titleRef.current.trim() === currentTitle && openingLanguageRef.current===opening) {
            setState("saved");
            return true;
          }
        } catch (error) {
          setState("error");
          setMessage(error instanceof Error ? error.message : t("studio.saveFailed"));
          return false;
        }
      }
    })();
    savePromiseRef.current = task;
    try {
      return await task;
    } finally {
      if (savePromiseRef.current === task) savePromiseRef.current = null;
    }
  }

  // The participation switcher uses its own navigation guard.
  async function deliverContribution(){
    if(!contribution||contribution.deliveredAt||deliveryLock.current)return;
    deliveryLock.current=true;setDelivering(true);
    try{
      if(!await flushSave())return;
      const {data:{session}}=await supabase.auth.getSession();if(!session)throw Error("auth");
      const r=await fetch("/api/collaboration/contributions",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({action:"deliver",bookId:contribution.bookId,pageId:workId})});
      const j=await r.json();if(!r.ok||!j.ok){setMessage(t(j.code==="CONTRIBUTION_EMPTY_PAGE"?"notification.emptyDraft":"notification.error"));setState("error");return;}
      setContribution(old=>old?{...old,deliveredAt:j.deliveredAt}:old);setMessage(t("notification.sent"));setState("saved");
    }catch{setMessage(t("notification.error"));setState("error");}finally{deliveryLock.current=false;setDelivering(false);}
  }
  useParticipationLeaveGuard(async()=>!mixerBusy&&await flushSave());

  // Browser refresh/close cannot wait for a network save; protect dirty work.
  useEffect(() => {
    const beforeUnload = (event: BeforeUnloadEvent) => {
      const snapshot = savedSnapshotRef.current;
      if (!snapshot || (snapshot.ssot === ssotRef.current &&
          snapshot.title === titleRef.current.trim() && snapshot.openingLanguage===openingLanguageRef.current)) return;
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", beforeUnload);
    return () => {
      window.removeEventListener("beforeunload", beforeUnload);
      if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    };
  }, []);

  // Only internal PARARI administrators may inspect raw SSOT.
  useEffect(() => {
    if (!work || isInstantNew) return;
    let cancelled = false;
    void (async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token) return;
        const response = await fetch("/api/internal/admin-status", {
          headers: { Authorization: `Bearer ${session.access_token}` },
          cache: "no-store",
        });
        const result = await response.json().catch(() => null);
        if (!cancelled) setShowInternalSsotUi(response.ok && result?.isAdmin === true);
      } catch {
        if (!cancelled) setShowInternalSsotUi(false);
      }
    })();
    return () => { cancelled = true; };
  }, [work?.id,isInstantNew]);

  // Intercept the ordinary editor links (works list, viewer, etc.) so the
  // pending debounced save finishes before the browser leaves the editor.
  async function handleNavigationClick(event: React.MouseEvent<HTMLElement>) {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey ||
        event.ctrlKey || event.shiftKey || event.altKey) return;
    const target = event.target;
    if (!(target instanceof Element)) return;
    const link = target.closest("a[href]");
    if (!(link instanceof HTMLAnchorElement) || link.target === "_blank" ||
        link.hasAttribute("download")) return;
    const destination = new URL(link.href, window.location.href);
    if (destination.origin !== window.location.origin ||
        (destination.pathname === window.location.pathname &&
         destination.search === window.location.search &&
         destination.hash)) return;
    event.preventDefault();
    if (navigationLockRef.current||mixerBusy) return;
    navigationLockRef.current = true;
    try {
      if (!workRef.current || await flushSave()) window.location.assign(destination.href);
    } finally {
      navigationLockRef.current = false;
    }
  }

  function changeTitle(nextTitle: string) {
    titleRef.current = nextTitle;
    setTitle(nextTitle);

    const nextSsot = updatePageMeta(
      ssotRef.current,
      nextTitle,
      mainImageUrlRef.current,
    );

    scheduleSave(nextSsot);
  }

  async function makePrivateForMixer(){
    if(!workRef.current||workRef.current.visibility==="private"||!mixerCreationEnabled||hasPageBodyContent(ssotRef.current)||mixerBusy||privatizing)return;
    if(!window.confirm(t("studio.privateRequired")+"\n\n"+t("studio.privateConfirm")))return;
    setPrivatizing(true);
    try{
      if(!await flushSave())return;
      const current=workRef.current;
      const {data:{session}}=await supabase.auth.getSession();
      if(!session||session.user.id!==current.owner)throw Error(t("local.signAgain"));
      const response=await fetch("/api/works/visibility",{method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},body:JSON.stringify({workId:current.id,visibility:"private"})});
      const result=await response.json();
      if(!response.ok||result.visibility!=="private")throw Error(result.message||"Visibility change failed.");
      // Reload the verified row, including any revision increment.
      const nextUrl=new URL(location.href);nextUrl.searchParams.set("mode",focusActive?"focus":"editing");location.assign(nextUrl.href);
    }catch(e){setMessage(e instanceof Error?e.message:String(e));setState("error");}
    finally{setPrivatizing(false)}
  }
  async function extractSelectionToPage({
    selectedText,
  }: {
    selectedText: string;
  }): Promise<boolean> {
    if (extractingPage) {
      return false;
    }

    const normalized = String(selectedText ?? "")
      .replace(/\r\n/g, "\n")
      .trim();

    if (!normalized) {
      return false;
    }

    setExtractingPage(true);
    setLastExtractedPageId(null);
    setMessage("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error(t("studio.verifySession"));
      }

      const pageDraft = createPageFromSelection({
        selectedText: normalized,
        originPageId: workId,
      });

      const response = await fetch("/api/works/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          sourcePageId: workId,
          stableSlug: createPageStableSlug(),
          template: {
            kind: "page",
            initialTitle: pageDraft.title,
            ssot: pageDraft.ssot,
          },
        }),
      });

      const result = await response
        .json()
        .catch(() => null);

      if (!response.ok || !result?.ok || !result.id) {
        throw new Error(
          result?.message ??
            "新しいPAGEを作成できませんでした。",
        );
      }

      setLastExtractedPageId(result.id);
      setState("saved");
      setMessage("選択部分から派生PAGEを作成しました。");
      return true;
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "新しいPAGEを作成できませんでした。",
      );
      return false;
    } finally {
      setExtractingPage(false);
    }
  }

  async function splitPageToBook({
    beforeBodySsot,
    afterBodySsot,
  }: {
    beforeBodySsot: string;
    afterBodySsot: string;
  }): Promise<boolean> {
    const currentWork = workRef.current;

    if (!currentWork || promotingToBook) {
      return false;
    }

    setPromotingToBook(true);
    setMessage("");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error(
          t("studio.verifySession"),
        );
      }

      const quotaResponse = await fetch("/api/works/limits", {headers:{Authorization:`Bearer ${session.access_token}`}});
      const quota = await quotaResponse.json();
      if (!quotaResponse.ok || !quota.ok) throw new Error("利用上限を確認できませんでした。");
      if (quota.limits.bookLimit !== null && quota.usage.bookCount >= quota.limits.bookLimit)
        throw new Error(`BOOKは${quota.limits.bookLimit}冊までです。元のPAGEはそのまま保持されています。`);

      const sourceTitle =
        titleRef.current.trim() ||
        "無題のPAGE";

      const firstTitle = sourceTitle;
      const secondTitle =
        derivePageTitleFromBody(
          afterBodySsot,
          "新しいPAGE",
        );

      const firstPageId =
        await createDerivedPageWork({
          accessToken: session.access_token,
          title: firstTitle,
          bodySsot: beforeBodySsot,
          originPageId: currentWork.id,
        });

      const secondPageId =
        await createDerivedPageWork({
          accessToken: session.access_token,
          title: secondTitle,
          bodySsot: afterBodySsot,
          originPageId: currentWork.id,
        });

      const bookTitle =
        sourceTitle || "新しいBOOK";

      const response = await fetch("/api/works/create", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:
            `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          stableSlug:
            createBookStableSlug(),
          template: {
            kind: "book",
            initialTitle: bookTitle,
            ssot:
              createReferenceBookSsotFromPages({
                title: bookTitle,
                pageIds: [
                  firstPageId,
                  secondPageId,
                ],
                originPageId:
                  currentWork.id,
              }),
          },
        }),
      });

      const result = await response
        .json()
        .catch(() => null);

      if (
        !response.ok ||
        !result?.ok ||
        !result.id
      ) {
        throw new Error(
          result?.message ??
            "BOOKを作成できませんでした。",
        );
      }

      router.push(
        `/editor/book/${result.id}`,
      );

      return true;
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "PAGEを分割してBOOKを作成できませんでした。",
      );
      return false;
    } finally {
      setPromotingToBook(false);
    }
  }

  const hasMixer=parseBlocks(ssot).some(b=>b.kind==="panel"&&b.tag==="VIDEO_MIXER");
  const focusActive=focusWriting&&!fromVideo&&!hasMixer;
  const workPalette=readWorkPalette(ssot);
  const editingActive = fromVideo||editingPinned||hasMixer||focusActive;

  const statusText = useMemo(
    () =>
      state === "saving"
        ? t("studio.saveInProgress")
        : state === "saved"
          ? t("studio.saved")
          : state === "error"
            ? message
            : "",
    [state, message,t],
  );

  if (state === "loading") {
    return <main className="min-h-screen bg-white" />;
  }

  return (
    <main className="min-h-screen bg-white" onClickCapture={handleNavigationClick}>
      <ParariOwnerTopBar
        title={currentIssue ? [currentIssue.title, title || (locale==="ja" ? "第"+currentIssue.number+"号" : "No. "+currentIssue.number)].filter(Boolean).join("　") : title || t("studio.editWork")}
        quiet={focusActive}
        suppressParticipationReturn={fromVideo}
        leftHref={fromVideo?"/my/video-mixer":"/my/works"}
        leftLabel={fromVideo?"My LOCAL":t("studio.myWorks")}
        actions={
          <>
            <span className={focusActive?"hidden text-xs text-neutral-400 sm:inline":"hidden text-xs text-white/60 sm:inline"} aria-live="polite">
              {statusText}
            </span>
            {currentIssue&&<ParariTopBarButton quiet={focusActive} href={currentIssue.manage}>{locale==="ja"?"発行・誌の管理":"Publish & manage"}</ParariTopBarButton>}
            {contribution&&<><ParariTopBarButton quiet={focusActive} href={"/collaboration/book/"+encodeURIComponent(contribution.bookId)}>{t("collaboration.openBook")}</ParariTopBarButton>{contribution.deliveredAt?<span className={focusActive?"text-xs text-neutral-500":"text-xs text-white/80"}>{t("notification.sent")}</span>:<ParariTopBarButton quiet={focusActive} onClick={()=>void deliverContribution()} disabled={delivering}>{t("notification.deliver")}</ParariTopBarButton>}</>}
            {legacyRecovery&&!fromVideo&&!focusActive&&<div className="flex items-center gap-1.5">
              <span className="hidden text-xs font-medium text-white/65 lg:inline">
                {t("studio.workspace")}
              </span>
              <div
                role="group"
                aria-label={t("studio.switchWorkspace")}
                className="inline-flex items-center gap-0.5 rounded-lg border border-white/25 bg-white/10 p-0.5"
              >
                <button
                  type="button"
                  aria-pressed={!editingPinned}
                  disabled={hasMixer||mixerBusy} onClick={() => setEditingPinned(false)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 sm:text-sm ${
                    !editingPinned
                      ? "bg-white text-neutral-950 shadow-sm"
                      : "text-white/85 hover:bg-white/15 hover:text-white"
                  }`}
                >
                  <span aria-hidden="true">✎</span>
                  {t("studio.writing")}
                </button>
                <button
                  type="button"
                  aria-pressed={editingPinned}
                  onClick={() => setEditingPinned(true)}
                  className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition sm:px-3 sm:text-sm ${
                    editingPinned
                      ? "bg-white text-neutral-950 shadow-sm"
                      : "text-white/85 hover:bg-white/15 hover:text-white"
                  }`}
                >
                  <span aria-hidden="true">▦</span>
                  {t("studio.editing")}
                </button>
              </div>
            </div>}
            {!fromVideo&&!hasMixer&&!focusActive&&usesStandardPageEditor(ssot,null,fromVideo)&&<button type="button" className="px-2 py-1 text-xs text-white/70 hover:text-white" onClick={()=>{setLegacyRecovery(false);setFocusWriting(true);const u=new URL(location.href);u.searchParams.delete("mode");history.replaceState(null,"",u);}}>{locale==="ja"?"標準エディタ":"Standard editor"}</button>}
            {!focusActive&&<span className="mx-0.5 hidden h-6 w-px bg-white/25 sm:block" aria-hidden="true" />}
            {work?.id!=="new"&&<ParariTopBarButton quiet={focusActive} href={hasMixer?`/my/video-mixer?view=${encodeURIComponent(workId)}`:`/p/${workId}`}>
              <span className="inline-flex items-center gap-1.5">
                <span aria-hidden="true">◉</span>
                {t("studio.view")}
              </span>
            </ParariTopBarButton>}
          </>
        }
      />
      <div data-parari-work-palette={workPalette} style={workPaletteStyle(workPalette)} className="mx-auto flex min-h-screen w-full max-w-[760px] flex-col px-5 pb-24 sm:px-8">
        {work&&!hasMixer&&!focusActive&&canSetWorkPalette(ssot)&&<div className="mt-3 flex justify-end"><WorkPalettePicker value={workPalette} locale={locale} onChange={palette=>scheduleSave(writeWorkPalette(ssotRef.current,palette))}/></div>}
        {!hasMixer&&!focusActive&&<WorkLimitsNotice source={ssot} />}
        {!focusActive && showInternalSsotUi && work ? (
          <CanonicalSsotInspector workId={work.id} bookSource={bookSource} ownerId={work.owner} revision={work.revision}
            source={ssot} onChangeSource={scheduleSave} locale={locale} />
        ) : null}
        <DraftRecovery workId={workId} source={state === "error" && work ? ssot : ""} />
        {state === "error" && !work ? (
          <p className="mt-12 text-sm text-red-600">{message}</p>
        ) : editingActive && work ? (
          <section className={focusActive?"mt-1 flex-1 bg-white":"mt-8 flex-1 rounded-2xl bg-neutral-100 p-3 sm:p-5"}>
            {!hasMixer&&!focusActive&&<div className="mb-3"><div className="text-xs font-bold tracking-[0.16em] text-neutral-400">{t("studio.composition")}</div></div>}

            {lastExtractedPageId ? (
              <div className="mb-3 flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 text-[11px] text-neutral-500 ring-1 ring-neutral-200">
                <span>{t("studio.derived")}</span>
                <a
                  href={`/writing/${lastExtractedPageId}`}
                  className="font-bold text-neutral-800 hover:underline"
                >
                  {t("studio.openPage")}
                </a>
              </div>
            ) : null}

            {!focusActive&&<PublicLocaleSelect locale={locale} inPlace/>}
            {hasMixer&&<a className="ml-3 text-sm underline" href="/my/video-mixer">My LOCAL</a>}
            <VideoMixerOwnerContext.Provider value={work.visibility==="private"&&(mixerAllowed||hasMixer)?{ownerId:work.owner,workId:work.id,title,accessUntil:mixerAccessUntil,onRestoreTitle:changeTitle,onBusy:setMixerBusy}:null}>
            <PageOpeningLanguageContext.Provider value={{value:openingLanguage,onChange:changeOpeningLanguage}}>
            <PagePanelComposer
              key={focusActive?"focus":"standard"}
              issueBook={currentIssue??undefined}
              focusWriting={focusActive}
              focusToolbar={focusActive&&canSetWorkPalette(ssot)?<WorkPalettePicker value={workPalette} locale={locale} align="left" onChange={palette=>scheduleSave(writeWorkPalette(ssotRef.current,palette))}/>:undefined}
              focusPrefix={focusActive?<><WorkLimitsNotice source={ssot} compact/>{showInternalSsotUi&&<CanonicalSsotInspector compact bookSource={bookSource} workId={work.id} ownerId={work.owner} revision={work.revision} source={ssot} onChangeSource={scheduleSave} locale={locale}/>}</>:undefined}
              pageLocalizationEligible={!isInstantNew&&!multilingualExtension.loading && multilingualExtension.enabled && !fromVideo && !hasMixer && isPageLocalizationEligible(work.created_at)}
              onOpenPageTranslations={()=>{void (async()=>{if(!mixerBusy && await flushSave()) router.push(`/writing/${encodeURIComponent(work.id)}/translations`);})();}}
              allowVideoMixer={mixerCreationEnabled&&work.visibility==="private"}
              onRequestVideoMixerPrivate={mixerCreationEnabled&&work.visibility!=="private"&&!hasPageBodyContent(ssot)?makePrivateForMixer:undefined}
              videoTitleDisabled={mixerBusy||(hasMixer&&!mixerAllowed)}
              value={ssot}
              onChange={scheduleSave}
              onExtractSelectionToPage={fromVideo?undefined:extractSelectionToPage}
              onSplitPageToBook={hasMixer||fromVideo?undefined:splitPageToBook}
            />
            </PageOpeningLanguageContext.Provider>
            </VideoMixerOwnerContext.Provider>
          </section>
        ) : (
          <article className="mt-10 flex-1">
            {showTitle || title ? (
              <input
                value={title}
                onChange={(event) => changeTitle(event.target.value)}
                placeholder={t("studio.title")}
                className="mb-7 w-full border-0 bg-transparent p-0 text-3xl font-bold leading-tight text-neutral-950 outline-none placeholder:text-neutral-300"
              />
            ) : (
              <button
                type="button"
                onClick={() => setShowTitle(true)}
                className="mb-5 text-xs font-bold text-neutral-300 transition hover:text-neutral-600"
              >
                {t("studio.addTitle")}
              </button>
            )}

            {mainImageUrl ? (
              <div className="relative mb-7">
                <img
                  src={mainImageUrl}
                  alt=""
                  className="max-h-[420px] w-full rounded-xl object-contain"
                />

                <button
                  type="button"
                  onClick={() => {
                    mainImageUrlRef.current = "";
                    setMainImageUrl("");
                    scheduleSave(
                      updatePageMeta(
                        ssotRef.current,
                        titleRef.current,
                        "",
                      ),
                    );
                  }}
                  aria-label={t("studio.removeImage")}
                  title={t("studio.removeImage")}
                  className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-xl leading-none text-neutral-500 shadow-sm ring-1 ring-neutral-200 hover:text-rose-600"
                >
                  <span aria-hidden="true">×</span>
                </button>
              </div>
            ) : null}

            <WritingSsotSurface
              value={ssot}
              onChange={scheduleSave}
            />
          </article>
        )}


      </div>
    </main>
  );
}

function parsePageMeta(content: string) {
  const lines = String(content ?? "").replace(/\r\n/g, "\n").split("\n");
  const pageIndex = lines.findIndex((line) =>
    /^\s*\[(PAGE|PAGEINFO)\b/i.test(line),
  );
  const pageHeader = pageIndex >= 0
    ? lines[pageIndex]?.match(/^\s*\[(?:PAGE|PAGEINFO)(?::[^\]]+)?\]\s*(.*)$/i)?.[1]?.trim() ?? ""
    : "";

  let metaEnd = lines.length;
  for (let index = pageIndex + 1; pageIndex >= 0 && index < lines.length; index += 1) {
    if (/^\s*\[[A-Za-z][A-Za-z0-9_]*(?::[^\]]+)?\]/.test(lines[index] ?? "")) {
      metaEnd = index;
      break;
    }
  }

  const pageMeta = pageIndex >= 0 ? lines.slice(pageIndex + 1, metaEnd).join("\n") : "";
  const title =
    pageMeta.match(/^title:[ \t]*(.*)$/im)?.[1]?.trim() ||
    pageHeader;
  const mainImageUrl =
    pageMeta.match(/^mainImage:[ \t]*(.*)$/im)?.[1]?.trim() ?? "";

  return {
    title,
    mainImageUrl,
  };
}

function updatePageMeta(
  source: string,
  title: string,
  mainImageUrl: string,
) {
  const normalized = String(
    source || createBlankPageSsot(),
  ).replace(/\r\n/g, "\n");

  const lines = normalized.split("\n");
  const pageIndex = lines.findIndex((line) =>
    /^\s*\[(PAGE|PAGEINFO)\b/i.test(line),
  );

  if (pageIndex < 0) {
    return [
      "[PAGE]",
      `title: ${escapeMeta(title)}`,
      "subtitle:",
      mainImageUrl.trim()
        ? `mainImage: ${mainImageUrl.trim()}`
        : "mainImage:",
      "titleAlign: left",
      "visibility: unlisted",
      "workType: page",
      "",
      normalized.trimStart(),
    ].join("\n");
  }

  let metaEnd = lines.length;

  for (
    let index = pageIndex + 1;
    index < lines.length;
    index += 1
  ) {
    if (
      /^\s*\[[A-Za-z][A-Za-z0-9_]*(?::[^\]]+)?\]/.test(
        lines[index] ?? "",
      )
    ) {
      metaEnd = index;
      break;
    }
  }

  const metaLines = lines.slice(
    pageIndex + 1,
    metaEnd,
  );

  const upsertMeta = (
    key: string,
    value: string,
  ) => {
    const index = metaLines.findIndex((line) =>
      new RegExp(
        `^\\s*${key}\\s*:`,
        "i",
      ).test(line),
    );

    const nextLine = `${key}: ${value}`;

    if (index >= 0) {
      metaLines[index] = nextLine;
    } else {
      metaLines.push(nextLine);
    }
  };

  upsertMeta(
    "title",
    escapeMeta(title),
  );
  upsertMeta(
    "mainImage",
    mainImageUrl.trim(),
  );

  return [
    ...lines.slice(0, pageIndex + 1),
    ...metaLines,
    ...lines.slice(metaEnd),
  ].join("\n");
}

function hasPageBodyContent(source: string): boolean {
  // PAGE/PAGEINFO carry metadata rather than body content. A blank [T]
  // placeholder (even with zero-width characters) is still a white page.
  // Other content panels and an attached main image make it a worked-on PAGE.
  if (parsePageMeta(source).mainImageUrl) return true;

  return parseBlocks(source).some((block) => {
    if (block.kind === "text") {
      return block.raw.replace(/[\s\u200B\uFEFF]/g, "").length > 0;
    }
    return !["PAGE", "PAGEINFO"].includes(block.tag.toUpperCase());
  });
}

function createBlankPageSsot() {
  return [
    "[PAGE]",
    "title:",
    "subtitle:",
    "mainImage:",
    "titleAlign: left",
    "visibility: unlisted",
    "workType: page",
    "",
    "[T]",
    "",
  ].join("\n");
}

function escapeMeta(value: string) {
  return value.replace(/\r?\n/g, " ").trim();
}




function createBookStableSlug(): string {
  if (
    typeof crypto !== "undefined" &&
    "randomUUID" in crypto
  ) {
    return `book-${crypto
      .randomUUID()
      .replace(/-/g, "")
      .slice(0, 12)}`;
  }

  return `book-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function createReferenceBookSsotFromPages({
  title,
  pageIds,
  originPageId,
}: {
  title: string;
  pageIds: string[];
  originPageId?: string;
}): string {
  const safeTitle =
    String(title ?? "")
      .replace(/\r?\n/g, " ")
      .trim() || "新しいBOOK";

  const refs = pageIds
    .map((id) =>
      String(id ?? "").trim(),
    )
    .filter(Boolean)
    .map(
      (id) => `[PAGE_REF id=${id}]`,
    );

  return [
    "[BOOK]",
    `title: ${safeTitle}`,
    "subtitle:",
    "author:",
    "coverImage:",
    "cover: true",
    "titlePage: true",
    "toc: true",
    "renderMode: page",
    "defaultReadingMode: paged",
    "physicalPagination: true",
    originPageId
      ? `originPageId: ${escapeMeta(originPageId)}`
      : "",
    "",
    ...refs,
    "",
  ]
    .filter(
      (line, index, all) =>
        line !== "" ||
        index === all.length - 1 ||
        all[index - 1] !== "",
    )
    .join("\n");
}

async function createDerivedPageWork({
  accessToken,
  title,
  bodySsot,
  originPageId,
}: {
  accessToken: string;
  title: string;
  bodySsot: string;
  originPageId: string;
}): Promise<string> {
  const safeTitle =
    escapeMeta(title) || "新しいPAGE";

  const normalizedBody =
    String(bodySsot ?? "")
      .replace(/\r\n/g, "\n")
      .trim();

  const ssot = [
    "[PAGE]",
    `title: ${safeTitle}`,
    "subtitle:",
    "mainImage:",
    "titleAlign: left",
    "visibility: unlisted",
    "workType: page",
    `originPageId: ${escapeMeta(originPageId)}`,
    "",
    normalizedBody ||
      "[T]\n\u200B",
    "",
  ].join("\n");

  const response = await fetch("/api/works/create", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization:
        `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      sourcePageId: originPageId,
      stableSlug:
        createPageStableSlug(),
      template: {
        kind: "page",
        initialTitle: safeTitle,
        ssot,
      },
    }),
  });

  const result = await response
    .json()
    .catch(() => null);

  if (
    !response.ok ||
    !result?.ok ||
    !result.id
  ) {
    throw new Error(
      result?.message ??
        "派生PAGEを作成できませんでした。",
    );
  }

  return String(result.id);
}

function derivePageTitleFromBody(
  bodySsot: string,
  fallback: string,
): string {
  const visible = String(bodySsot ?? "")
    .replace(/\r\n/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (line) =>
        line.length > 0 &&
        !/^\[[A-Za-z][^\]]*\]/.test(line) &&
        !/^[A-Za-z][A-Za-z0-9_-]*\s*:/.test(line),
    )
    .map((line) =>
      line
        .replace(/^#{1,6}\s+/, "")
        .replace(/!![^|]+\|([^!]+)!!/g, "$1")
        .replace(/\*\*([^*]+)\*\*/g, "$1")
        .replace(/\*([^*]+)\*/g, "$1")
        .replace(/\[\[([^\]]+)\]\]\([^)]+\)/g, "$1")
        .replace(/\[\[([^\]]+)\]\]\{[^}]+\}/g, "$1")
        .trim(),
    )
    .find(Boolean);

  return (
    visible?.slice(0, 100) ||
    fallback
  );
}

function createPageStableSlug(): string {
  if (
    typeof crypto !== "undefined" &&
    "randomUUID" in crypto
  ) {
    return `page-${crypto
      .randomUUID()
      .replace(/-/g, "")
      .slice(0, 12)}`;
  }

  return `page-${Date.now().toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 8)}`;
}

function createPageFromSelection({
  selectedText,
  originPageId,
}: {
  selectedText: string;
  originPageId: string;
}): {
  title: string;
  ssot: string;
} {
  const normalized = String(selectedText ?? "")
    .replace(/\r\n/g, "\n")
    .trim();

  const lines = normalized.split("\n");
  const firstNonEmptyIndex = lines.findIndex(
    (line) => line.trim().length > 0,
  );

  const firstLine =
    firstNonEmptyIndex >= 0
      ? lines[firstNonEmptyIndex].trim()
      : "";

  const hasRemainingText =
    firstNonEmptyIndex >= 0 &&
    lines
      .slice(firstNonEmptyIndex + 1)
      .some((line) => line.trim().length > 0);

  const title =
    firstLine.slice(0, 100) ||
    "新しいPAGE";

  const body = hasRemainingText
    ? lines
        .slice(firstNonEmptyIndex + 1)
        .join("\n")
        .trim()
    : normalized;

  return {
    title,
    ssot: [
      "[PAGE]",
      `title: ${escapeMeta(title)}`,
      "subtitle:",
      "mainImage:",
      "titleAlign: left",
      "visibility: unlisted",
      "workType: page",
      `originPageId: ${escapeMeta(originPageId)}`,
      "",
      "[T]",
      body,
      "",
    ].join("\n"),
  };
}
