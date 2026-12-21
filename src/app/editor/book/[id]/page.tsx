"use client";

import { EnglishAuthoringProvider } from "@/components/parari/english/EnglishAuthoringProvider";

import { NewsletterAnalytics } from "@/components/parari/newsletter/NewsletterAnalytics";
import { NewsletterIssueOperations } from "@/components/parari/newsletter/NewsletterIssueOperations";
import { WorkLimitsNotice, DraftRecovery } from "@/components/parari/WorkLimitsNotice";
import React from "react";
import { useOutsideClick } from "@/components/parari/hooks/useOutsideClick";
import { useCalendarPageExtension, useNewsletterExtension } from "@/components/parari/settings/LectureExtensionOption";
import { CalendarPageHeader, useCalendarPageLabels } from "@/components/parari/book/CalendarPageHeader";
import { readCalendarStamp, writeCalendarStamp, localCalendarStamp, calendarTitle, sortCalendarOutline, type CalendarStamp } from "@/lib/parari/page/calendarPage";
import dynamic from "next/dynamic";
import { BookSsotInspector } from "@/components/parari/BookSsotInspector";
import { EpubExportButton } from "@/components/parari/EpubExportButton";
import { useParams } from "next/navigation";
import { isContributionBook } from "@/lib/parari/book/contributions";
import {readDiaryMode} from "@/lib/parari/templates/diaryTemplates";
import {BookWritingHint} from "@/components/parari/panels/bookinfo/BookWritingHint";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import { supabase } from "@/lib/supabaseClient";
import { PanelSetControls } from "@/components/parari/editor-v2/PanelSetControls";
import { BookInfoPanelEditor } from "@/components/parari/panels/bookinfo/BookInfoPanelEditor";
import { bookInfoDefinition } from "@/components/parari/panels/bookinfo/bookInfoDefinition";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { parseRichText } from "@/lib/parari/richText/parseRichText";
import { readPanelSet, writePanelSet } from "@/lib/parari/authoring/panelSets";
import { PanelInsertSlot } from "@/components/parari/mvp/PanelInsertSlot";
import { withDerivedPageOrigin } from "@/lib/parari/page/lineage";
import {isStepbookBook,markStepbookPage,readStepPolicy,writeStepPolicy,STEP_DEFAULT} from "@/lib/parari/stepbook/policy";
import {StepbookRuleControls,StepbookAnalytics,useStepbookAnalytics} from "@/components/parari/stepbook/StepbookControls";
import { canEnableNewsletterBook, disableNewsletterBook, isNewsletterBook, isNewsletterDraft, makeNewsletterDraft, nextNewsletterIssueNumber, newsletterBookHeader, newsletterIssueLabel, newsletterJstMinute, newsletterUsesLatestCover, parseNewsletterJstMinute, readNewsletterIssueSchedule, writeNewsletterIssueSchedule, type NewsletterPublishMode, publishedNewsletterBook, stampNewsletterIssue } from "@/lib/parari/newsletter/issues";
import { PagePanelComposer } from "@/components/parari/mvp/PagePanelComposer";
import { FocusEditorToolbar,useCodeInsertion } from "@/components/parari/mvp/FocusEditorToolbar";
import { FocusPanelControls } from "@/components/parari/mvp/FocusPanelControls";
import { allFocusPanelModes,selectAllFocusPanelMode,type FocusPanelMode } from "@/lib/parari/ssot-v2/focusPanelModes";
import { WorkPalettePicker } from "@/components/parari/panels/shared/WorkPalettePicker";
import { canSetWorkPalette,readWorkPalette,workPaletteStyle,writeWorkPalette } from "@/lib/parari/ssot-v2/workPalette";
import { BookEditorSettings,BookEditorTitle } from "@/components/parari/panels/bookinfo/BookEditorSettings";
import {
  ParariOwnerTopBar,
  ParariTopBarButton,
} from "@/components/parari/ParariTopBars";
import {
  isReferenceBookSsot,
  parseBookOutline,
  parseBookPageRefs,
  replaceBookOutline,
  type BookOutlineEntry,
} from "@/lib/parari/book/pageRefs";

const BookPaperDesk = dynamic(() => import("@/components/parari/book/BookPaperDesk").then(module => module.BookPaperDesk));

type WorkRow = {
  id: string;
  owner: string;
  title: string | null;
  content: string | null;
  revision: number;
  visibility?: string | null;
  updated_at?: string | null;
};

type PageDisplayMode = "list" | "expanded";

const PAGE_DISPLAY_MODE_KEY = "parari:book-page-display-mode";

type SaveState = "loading" | "idle" | "saving" | "saved" | "error";

export default function ReferenceBookEditorPage() {
  return <EnglishAuthoringProvider><ReferenceBookEditorPageContent /></EnglishAuthoringProvider>;
}

function ReferenceBookEditorPageContent() {
  const calendarLabels = useCalendarPageLabels();
  const calendarExtension = useCalendarPageExtension();
  const newsletterExtension = useNewsletterExtension();
  const {t:diaryMsg,locale}=usePreferredUiLocale("ja");
  const params = useParams<{ id: string }>();
  const workId = decodeURIComponent(params.id);

  const [book, setBook] = React.useState<WorkRow | null>(null);
  const [pages, setPages] = React.useState<WorkRow[]>([]);
  const [bookHeader, setBookHeader] = React.useState("");
  const workPalette=readWorkPalette(bookHeader);
  const [bookFocus,setBookFocus]=React.useState(()=>({...allFocusPanelModes("view"),version:0}));
  const [pageFocusModes,setPageFocusModes]=React.useState<Record<string,readonly FocusPanelMode[]>>({});
  const reportPageFocusModes=React.useCallback((id:string,modes:readonly FocusPanelMode[]|null)=>{
    setPageFocusModes(previous=>{
      const current=previous[id];
      if(modes===null){
        if(!current)return previous;
        const next={...previous};delete next[id];return next;
      }
      if(current?.length===modes.length&&current.every((mode,index)=>mode===modes[index]))return previous;
      return {...previous,[id]:modes};
    });
  },[]);
  const modesInUse=Object.values(pageFocusModes).flat();
  const changeBookFocus=(mode:FocusPanelMode,guides?:boolean)=>setBookFocus(previous=>{
    const keys=modesInUse.map((_,index)=>String(index));
    const next=selectAllFocusPanelMode({...previous,overrides:Object.fromEntries(keys.map((key,index)=>[key,modesInUse[index]]))},mode,keys,guides);
    return {...next,version:previous.version+1};
  });
  const codeInsertion=useCodeInsertion();
  const diaryMode=readDiaryMode(bookHeader);
  const title = getWorkTitle({ title: book?.title ?? null, content: bookHeader });
  const authoringSet = readPanelSet(bookHeader);
  const bookInfo = React.useMemo(
    () => parseBlocks(bookHeader).find((block) => block.kind === "panel" && /^(BOOK|BOOKINFO)$/.test(block.tag)),
    [bookHeader],
  );
  const [outline, setOutline] = React.useState<BookOutlineEntry[]>([]);
  const completeBookSource = replaceBookOutline(bookHeader,outline);
  const newsletterMode = isNewsletterBook(completeBookSource);
  const stepbookMode=isStepbookBook(completeBookSource);
  const stepbookAnalytics=useStepbookAnalytics(workId,stepbookMode,book?.revision??undefined);
  const stepbookLocked=stepbookMode&&!!stepbookAnalytics?.totalEnrollments;
  const canCreateCalendarEntry = !newsletterMode&&!stepbookMode&&(calendarExtension.enabled||diaryMode==="personal");
  const [state, setState] = React.useState<SaveState>("loading");
  const [message, setMessage] = React.useState("");
  const [epubMessage, setEpubMessage] = React.useState("");
  const draftBookRef = React.useRef<string | null>(null);
  const savedPageContentsRef = React.useRef(new Map<string, string>());
  const [openPageId, setOpenPageId] = React.useState<string | null>(null);
  const [pageDisplayMode, setPageDisplayMode] = React.useState<PageDisplayMode>("list");
  const [showPaperDesk, setShowPaperDesk] = React.useState(false);
  const deskPages = React.useMemo(() => {
    if (!showPaperDesk) return new Map();
    const ids = new Set(outline.filter(entry => entry.kind === "page").map(entry => entry.id));
    return new Map(pages.filter(page => ids.has(page.id)).map(page => {
      const excerpt = parseBlocks(page.content ?? "").find(block => block.kind === "text" && block.raw.trim())?.raw.trim() ?? "";
      return [page.id, { title: getWorkTitle(page), excerpt: excerpt.slice(0, 160) }];
    }));
  }, [showPaperDesk, outline, pages]);
  const showAllPages = pageDisplayMode === "expanded";

  React.useEffect(() => {
    try {
      if (window.localStorage.getItem(PAGE_DISPLAY_MODE_KEY) === "expanded") {
        setPageDisplayMode("expanded");
      }
    } catch {
      // Keep the default when browser storage is unavailable.
    }
  }, []);

  function changePageDisplayMode(mode: PageDisplayMode) {
    setPageDisplayMode(mode);
    try {
      window.localStorage.setItem(PAGE_DISPLAY_MODE_KEY, mode);
    } catch {
      // The selection still applies to the open editor.
    }
  }
  const [pageSaveState, setPageSaveState] = React.useState<
    Record<string, SaveState>
  >({});
  const [publishingId, setPublishingId] = React.useState<string | null>(null);
  const issueActionRef = React.useRef(false);
  const [creatingPage, setCreatingPage] = React.useState(false);
  const calendarCreatingRef = React.useRef(false);
  const calendarEntries = React.useMemo(() => outline.flatMap(entry => {
    if(entry.kind !== "page") return [];
    const work = pages.find(page => page.id === entry.id);
    const stamp = readCalendarStamp(work?.content ?? "");
    return stamp ? [{id: entry.id, stamp}] : [];
  }), [outline, pages]);
  const calendarStamps = React.useMemo(() => new Map(calendarEntries.map(entry => [entry.id, entry.stamp])), [calendarEntries]);
  const [derivingPageId, setDerivingPageId] = React.useState<string | null>(null);

  const bookRef = React.useRef<WorkRow | null>(null);
  const pagesRef = React.useRef<Map<string, WorkRow>>(new Map());
  const saveTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const pageSaveTimersRef = React.useRef<
    Map<string, ReturnType<typeof setTimeout>>
  >(new Map());
  const pageSaveLocksRef = React.useRef<Set<string>>(new Set());
  const pendingPageContentRef = React.useRef<Map<string, string>>(new Map());
  const saveLockRef = React.useRef(false);
  const pendingRef = React.useRef<{
    title: string;
    content: string;
  } | null>(null);

  React.useEffect(() => {
    let cancelled = false;

    async function load() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user || cancelled) {
        setState("error");
        setMessage("ログインが必要です。");
        return;
      }

      const { data: bookData, error: bookError } = await supabase
        .from("parari_books")
        .select("id,owner,title,content,revision,visibility,updated_at")
        .eq("id", workId)
        .maybeSingle<WorkRow>();

      if (!cancelled && !bookError && bookData && (isContributionBook(bookData.content)||readDiaryMode(bookData.content)==="exchange")) {
        window.location.replace(`/collaboration/book/${encodeURIComponent(workId)}`);
        return;
      }
      if (
        cancelled ||
        bookError ||
        !bookData ||
        bookData.owner !== user.id
      ) {
        setState("error");
        setMessage("このBOOKを開けませんでした。");
        return;
      }

      const content = String(bookData.content ?? "");

      if (!isReferenceBookSsot(content)) {
        setBook(bookData);
        bookRef.current = bookData;
        setState("error");
        setMessage(
          "このBOOKは従来形式です。下のボタンから本文のパネル編集を開けます。",
        );
        return;
      }

      const { data: pageRows, error: pagesError } = await supabase
        .from("parari_books")
        .select("id,owner,title,content,revision,visibility,updated_at")
        .eq("owner", user.id)
        .or("is_deleted.is.null,is_deleted.eq.false")
        .order("updated_at", { ascending: false });

      if (cancelled) return;

      if (pagesError) {
        setState("error");
        setMessage("PAGE一覧を取得できませんでした。");
        return;
      }

      const nextPages = ((pageRows ?? []) as WorkRow[]).filter(
        (work) =>
          work.id !== bookData.id &&
          isSelectablePage(String(work.content ?? "")),
      );

      bookRef.current = bookData;
      setBook(bookData);
      pagesRef.current = new Map(
        nextPages.map((page) => [page.id, page] as const),
      );
      savedPageContentsRef.current = new Map(nextPages.map(page => [page.id, page.content ?? ""]));
      setPages(nextPages);
      draftBookRef.current = null;
      setBookHeader(replaceBookOutline(content, []));
      setOutline(parseBookOutline(content));
      setState("idle");
    }

    void load();

    return () => {
      cancelled = true;
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }

      for (const timer of pageSaveTimersRef.current.values()) {
        clearTimeout(timer);
      }
      pageSaveTimersRef.current.clear();
    };
  }, [workId]);

  const selectedPageIds = outline
    .filter((entry): entry is Extract<BookOutlineEntry, { kind: "page" }> =>
      entry.kind === "page",
    )
    .map((entry) => entry.id);

  const publishedIds = new Set(selectedPageIds);
  const newsletterDrafts = newsletterMode ? pages.filter(page => isNewsletterDraft(page, workId, publishedIds)) : [];
  const newsletterDraftIds = new Set(newsletterDrafts.map(page => page.id));
  const editorOutline: BookOutlineEntry[] = [...newsletterDrafts.map(page => ({kind:"page" as const,id:page.id})), ...outline];
  const relatedPageSources=React.useMemo(()=>{
    const byId=new Map(pages.map(page=>[page.id,page]));
    return editorOutline.flatMap(entry=>{
      const page=entry.kind==="page"?byId.get(entry.id):undefined;
      return page?[withPageInfo(page)]:[];
    });
  },[pages,outline,newsletterMode,workId]);
  const availablePages = pages.filter(
    (page) => !selectedPageIds.includes(page.id) && !newsletterDraftIds.has(page.id),
  );

  const scheduleSave = (
    nextOutline: BookOutlineEntry[],
    nextHeader = replaceBookOutline(draftBookRef.current ?? bookRef.current?.content ?? "", []),
  ) => {
    // Newsletter drafts are never added to the published outline by ordinary saves.
    if (isNewsletterBook(replaceBookOutline(nextHeader,nextOutline))) nextHeader = newsletterBookHeader(nextHeader);
    const nextContent = replaceBookOutline(nextHeader, nextOutline);
    const nextTitle = getWorkTitle({ title: bookRef.current?.title ?? null, content: nextHeader });
    draftBookRef.current = nextContent;
    setBookHeader(nextHeader);
    setOutline(nextOutline);
    setState("idle");
    setMessage("");

    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }

    saveTimerRef.current = setTimeout(() => {
      void save(nextTitle, nextContent);
    }, 500);
  };

  const save = async (
    nextTitle: string,
    nextContent: string,
    publication?: {issueId:string; issueRevision:number},
  ): Promise<boolean> => {
    const currentBook = bookRef.current;

    if (!currentBook) return false;

    if (saveLockRef.current) {
      // Never enqueue a publication as a generic autosave.
      if(publication)return false;
      pendingRef.current = {
        title: nextTitle,
        content: nextContent,
      };
      return false;
    }

    saveLockRef.current = true;
    setState("saving");

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error("ログイン情報を確認できませんでした。");
      }

      const response = await fetch("/api/works/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          workId: currentBook.id,
          title: nextTitle.trim(),
          content: nextContent,
          expectedRevision: currentBook.revision,
          ...(publication ? {publishIssue:publication} : {}),
        }),
      });

      const result = await response.json().catch(() => null);

      if (!response.ok || !result?.ok) {
        throw new Error(
          result?.message ?? "BOOKを保存できませんでした。",
        );
      }

      const nextBook: WorkRow = {
        ...currentBook,
        title: nextTitle.trim(),
        content: nextContent,
        revision: result.revision,
        updated_at: result.updatedAt ?? currentBook.updated_at,
      };

      bookRef.current = nextBook;
      setBook(nextBook);
      setState("saved");
      return true;
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "BOOKを保存できませんでした。",
      );
      return false;
    } finally {
      saveLockRef.current = false;

      const pending = pendingRef.current;
      pendingRef.current = null;

      if (pending) {
        window.setTimeout(() => {
          void save(
            pending.title,
            pending.content,
          );
        }, 50);
      }
    }
  };

  const schedulePageSave = (
    pageId: string,
    nextContent: string,
  ) => {
    const currentPage = pagesRef.current.get(pageId);

    if (!currentPage) {
      return;
    }

    const nextPage: WorkRow = {
      ...currentPage,
      content: nextContent,
    };

    pagesRef.current.set(pageId, nextPage);
    setPages((current) =>
      current.map((page) =>
        page.id === pageId ? nextPage : page,
      ),
    );

    setPageSaveState((current) => ({
      ...current,
      [pageId]: "idle",
    }));

    const existingTimer =
      pageSaveTimersRef.current.get(pageId);

    if (existingTimer) {
      clearTimeout(existingTimer);
    }

    const timer = setTimeout(() => {
      pageSaveTimersRef.current.delete(pageId);
      void savePage(pageId, nextContent);
    }, 700);

    pageSaveTimersRef.current.set(pageId, timer);
  };

  const savePage = async (
    pageId: string,
    nextContent: string,
  ): Promise<boolean> => {
    const currentPage =
      pagesRef.current.get(pageId);

    if (!currentPage) {
      return false;
    }

    if (pageSaveLocksRef.current.has(pageId)) {
      pendingPageContentRef.current.set(
        pageId,
        nextContent,
      );
      return false;
    }

    pageSaveLocksRef.current.add(pageId);
    setPageSaveState((current) => ({
      ...current,
      [pageId]: "saving",
    }));

    try {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      if (!session?.access_token) {
        throw new Error(
          "ログイン情報を確認できませんでした。",
        );
      }

      const nextTitle = getWorkTitle({
        ...currentPage,
        content: nextContent,
      });

      const response = await fetch("/api/works/update", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          workId: currentPage.id,
          title: nextTitle,
          content: nextContent,
          expectedRevision: currentPage.revision,
        }),
      });

      const result = await response
        .json()
        .catch(() => null);

      if (!response.ok || !result?.ok) {
        throw new Error(
          result?.message ??
            "PAGEを保存できませんでした。",
        );
      }

      const latestPage =
        pagesRef.current.get(pageId) ??
        currentPage;

      const savedPage: WorkRow = {
        ...latestPage,
        title: nextTitle,
        revision: result.revision,
        updated_at:
          result.updatedAt ??
          latestPage.updated_at,
      };

      savedPageContentsRef.current.set(pageId, nextContent);
      pagesRef.current.set(pageId, savedPage);
      setPages((current) =>
        current.map((page) =>
          page.id === pageId
            ? savedPage
            : page,
        ),
      );
      setPageSaveState((current) => ({
        ...current,
        [pageId]: "saved",
      }));
      return true;
    } catch (error) {
      setPageSaveState((current) => ({
        ...current,
        [pageId]: "error",
      }));
      setMessage(
        error instanceof Error
          ? error.message
          : "PAGEを保存できませんでした。",
      );
      return false;
    } finally {
      pageSaveLocksRef.current.delete(pageId);

      const pending =
        pendingPageContentRef.current.get(pageId);

      if (pending !== undefined) {
        pendingPageContentRef.current.delete(pageId);
        window.setTimeout(() => {
          void savePage(pageId, pending);
        }, 50);
      }
    }
  };

  const registerCreatedPage = (
    page: WorkRow,
  ) => {
    pagesRef.current.set(page.id, page);
    savedPageContentsRef.current.set(page.id, page.content ?? "");
    setPages((current) => [
      page,
      ...current.filter(
        (item) => item.id !== page.id,
      ),
    ]);
  };

  const createPageWork = async ({
    title: pageTitle,
    ssot,
    privateImport = false,
    privateWork = false,
  }: {
    title: string;
    ssot: string;
    privateImport?: boolean;
    privateWork?: boolean;
  }): Promise<WorkRow> => {
    const {
      data: { session },
    } = await supabase.auth.getSession();

    if (!session?.access_token) {
      throw new Error(
        "ログイン情報を確認できませんでした。",
      );
    }

    const quotaResponse = await fetch("/api/works/limits", {headers:{Authorization:`Bearer ${session.access_token}`}});
    const quota = await quotaResponse.json();
    if (!quotaResponse.ok || !quota.ok) throw new Error("利用上限を確認できませんでした。");
    const nextPageCount = outline.filter(entry => entry.kind === "page").length + 1;
    if (quota.limits.pageLimitPerWork !== null && nextPageCount > quota.limits.pageLimitPerWork)
      throw new Error(`1 BOOKは${quota.limits.pageLimitPerWork} PAGEまでです。元のBOOKと本文はそのまま保持されています。`);

    const response = await fetch(
      "/api/works/create",
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization:
            `Bearer ${session.access_token}`,
        },
        body: JSON.stringify({
          parentBookId: workId,
          stableSlug:
            createPageStableSlug(),
          template: {
            kind: "page",
            ...(privateImport ? {privateImport: true} : {}),
            ...(privateWork ? {privateWork: true} : {}),
            initialTitle:
              pageTitle.trim() ||
              "新しいPAGE",
            ssot,
          },
        }),
      },
    );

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
          "PAGEを作成できませんでした。",
      );
    }

    return {
      id: String(result.id),
      owner: book?.owner ?? "",
      title:
        pageTitle.trim() ||
        "新しいPAGE",
      content: ssot,
      revision: 1,
      visibility: privateImport || privateWork ? "private" : "unlisted",
      updated_at:
        new Date().toISOString(),
    };
  };

  const createBlankPageAndAppend =
    async (prepend = false) => {
      if (creatingPage||stepbookLocked) {
        return;
      }

      setCreatingPage(true);
      setMessage("");

      try {
        const pageTitle =
          "新しいPAGE";
        const page = await createPageWork({
          title: pageTitle,
          ssot: stepbookMode?markStepbookPage(createBlankPageSsot(pageTitle,workId),workId):createBlankPageSsot(pageTitle,workId),
          privateWork:stepbookMode,
        });

        registerCreatedPage(page);

        const entry: BookOutlineEntry = { kind: "page", id: page.id };
        scheduleSave(prepend ? [entry, ...outline] : [...outline, entry]);
        setOpenPageId(page.id);
      } catch (error) {
        setState("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "PAGEを作成できませんでした。",
        );
      } finally {
        setCreatingPage(false);
      }
    };

  const navigateCalendarPage = (id: string, focus = false) => {
    setOpenPageId(id);
    changePageDisplayMode("list");
    requestAnimationFrame(() => requestAnimationFrame(() => {
      const node = document.getElementById(`calendar-page-${id}`);
      node?.scrollIntoView({block:"start"});
      if(focus) node?.querySelector<HTMLElement>('[contenteditable="true"]')?.focus();
    }));
  };

  const createCalendarPage = async (beforeId?: string) => {
    if(creatingPage || derivingPageId || calendarCreatingRef.current) return;
    calendarCreatingRef.current = true;
    setCreatingPage(true); setMessage("");
    try {
      const stamp=localCalendarStamp();
      const title=calendarTitle(stamp);
      const ssot=writeCalendarStamp(createBlankPageSsot(title,workId).replace("visibility: unlisted","visibility: private"),stamp);
      const page=await createPageWork({title,ssot,privateWork:true});
      registerCreatedPage(page);
      const next=parseBookOutline(draftBookRef.current ?? bookRef.current?.content ?? "");
      const index=beforeId ? next.findIndex(entry=>entry.kind==="page" && entry.id===beforeId) : 0;
      next.splice(index<0?0:index,0,{kind:"page",id:page.id});
      scheduleSave(next);
      navigateCalendarPage(page.id,true);
    } catch(error) {
      setState("error"); setMessage(error instanceof Error ? error.message : "PAGE creation failed");
    } finally {calendarCreatingRef.current=false;setCreatingPage(false);}
  };

  const calendarHeaderFor = (work: WorkRow) => {
    const stamp=readCalendarStamp(work.content ?? "");
    if(!stamp) return undefined;
    const changeStamp=(next:CalendarStamp)=>{
      const current=pagesRef.current.get(work.id) ?? work;
      try { schedulePageSave(work.id,writeCalendarStamp(withPageInfo(current),next)); }
      catch(error) {setMessage(error instanceof Error?error.message:"Invalid date");}
    };
    const getShareText=()=>parseBlocks((pagesRef.current.get(work.id)??work).content??"")
      .flatMap(block=>block.kind==="text"?parseRichText(block.raw).blocks:[])
      .flatMap(block=>!("inlines" in block)?[]:[block.inlines.map(inline=>typeof inline.text==="string"?inline.text:"").join("")])
      .join("\n\n").replace(/\u200B/g,"")
      .replace(/\[\[([^\]]+)\]\]\([^)]*\)/g,"$1")
      .replace(/\[\[([^\]]+)\]\]\{[^}]*\}/g,"$1")
      .replace(/\[\[([^\]|]+)\|[^\]]+\]\]/g,"$1").trim();
    return () => <CalendarPageHeader stamp={stamp} entries={calendarEntries} disabled={creatingPage||!!derivingPageId} onNavigate={navigateCalendarPage} onCreate={()=>void createCalendarPage(work.id)} onChange={changeStamp} sharePageId={work.id} getShareText={getShareText}/>;
  };

  const deriveExistingPageAndAppend =
    async (sourcePage: WorkRow) => {
      if (derivingPageId||stepbookLocked) {
        return;
      }

      setDerivingPageId(sourcePage.id);
      setMessage("");

      try {
        const pageTitle =
          getWorkTitle(sourcePage);
        const derived=createDerivedPageSsot(String(sourcePage.content??""),sourcePage.id,pageTitle);
        const page=await createPageWork({title:pageTitle,ssot:stepbookMode?markStepbookPage(derived,workId):derived,privateWork:stepbookMode});

        registerCreatedPage(page);

        const nextOutline: BookOutlineEntry[] = [
          ...outline,
          {
            kind: "page",
            id: page.id,
          },
        ];

        scheduleSave(nextOutline);
        setOpenPageId(page.id);
      } catch (error) {
        setState("error");
        setMessage(
          error instanceof Error
            ? error.message
            : "派生PAGEを作成できませんでした。",
        );
      } finally {
        setDerivingPageId(null);
      }
    };

  const splitBookPage = async ({
    sourcePage,
    beforeBodySsot,
    afterBodySsot,
    chapter,
  }: {
    sourcePage: WorkRow;
    beforeBodySsot: string;
    afterBodySsot: string;
    chapter?: BookOutlineEntry;
  }): Promise<boolean> => {
    if (derivingPageId) {
      return false;
    }

    setDerivingPageId(sourcePage.id);
    setMessage("");

    try {
      const sourceTitle =
        getWorkTitle(sourcePage);

      const firstTitle =
        sourceTitle;
      const secondTitle =
        derivePageTitleFromBody(
          afterBodySsot,
          "新しいPAGE",
        );

      const sourceHeader = chapter
        ? parseBlocks(withPageInfo(pagesRef.current.get(sourcePage.id) ?? sourcePage))
            .find((block) => block.kind === "panel" && block.tag === "PAGE")
        : undefined;

      const firstPage =
        await createPageWork({
          title: firstTitle,
          ssot: sourceHeader
            ? createDerivedPageSsot(
                `${sourceHeader.raw.trimEnd()}\n\n${beforeBodySsot}`,
                sourcePage.id,
                firstTitle,
              )
            : createPageSsotFromBody({
              title: firstTitle,
              bodySsot:
                beforeBodySsot,
              originPageId:
                sourcePage.id,
            }),
        });

      const secondPage =
        await createPageWork({
          title: secondTitle,
          ssot:
            createPageSsotFromBody({
              title: secondTitle,
              bodySsot:
                afterBodySsot,
              originPageId:
                sourcePage.id,
            }),
        });

      registerCreatedPage(firstPage);
      registerCreatedPage(secondPage);

      const nextOutline =
        parseBookOutline(draftBookRef.current ?? bookRef.current?.content ?? "").flatMap((entry) =>
          entry.kind === "page" &&
          entry.id === sourcePage.id
            ? [
                {
                  kind: "page" as const,
                  id: firstPage.id,
                },
                ...(chapter ? [chapter] : []),
                {
                  kind: "page" as const,
                  id: secondPage.id,
                },
              ]
            : [entry],
        );

      scheduleSave(nextOutline);
      setOpenPageId(firstPage.id);

      return true;
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "PAGEを分割できませんでした。",
      );
      return false;
    } finally {
      setDerivingPageId(null);
    }
  };

  const moveOutlineEntry = (
    index: number,
    direction: -1 | 1,
  ) => {
    const nextIndex = index + direction;

    if (
      nextIndex < 0 ||
      nextIndex >= outline.length
    ) {
      return;
    }

    const next = [...outline];
    [next[index], next[nextIndex]] = [
      next[nextIndex],
      next[index],
    ];

    scheduleSave(next);
  };

  const createChapter = (): BookOutlineEntry => ({
    kind: "chapter",
    id: typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID()
      : `chapter-${Date.now().toString(36)}`,
    title: "新しい章扉",
  });

  const addChapter = (index: number) => {
    scheduleSave([
      ...outline.slice(0, index),
      createChapter(),
      ...outline.slice(index),
    ]);
  };

  const renameChapter = (
    chapterId: string,
    nextTitle: string,
  ) => {
    scheduleSave(outline.map((entry) =>
        entry.kind === "chapter" && entry.id === chapterId
          ? {
              ...entry,
              title:
                nextTitle.replace(/\r?\n/g, " ").trim() ||
                "新しい章扉",
            }
          : entry,
      ),
    );
  };

  const createNewsletterIssue = async (sourcePage?: WorkRow) => {
    if (issueActionRef.current || getEpubBlockedReason()) {setMessage("BOOKとPAGEの保存完了をお待ちください。");return;}
    // One editable next issue at a time avoids duplicate planned issue numbers.
    if (newsletterDrafts.length) {setOpenPageId(newsletterDrafts[0].id);setMessage("作成済みの下書きを発行してから、次の号を作成してください。");return;}
    issueActionRef.current=true;
    setCreatingPage(true);setMessage("");
    try {
      const number=nextNewsletterIssueNumber(selectedPageIds.map(id=>pagesRef.current.get(id)??{id,content:null}));
      const pageTitle=newsletterIssueLabel(number);
      const source=sourcePage ? withPageInfo(pagesRef.current.get(sourcePage.id)??sourcePage) : createBlankPageSsot(pageTitle,workId);
      const ssot=makeNewsletterDraft(source,workId,number,sourcePage?.id,completeBookSource);
      const page=await createPageWork({title:getWorkTitle({title:pageTitle,content:ssot}),ssot,privateWork:true});
      registerCreatedPage(page);
      setOpenPageId(page.id);
    } catch(error) {setMessage(error instanceof Error?error.message:"号を作成できませんでした。");}
    finally {issueActionRef.current=false;setCreatingPage(false);}
  };

  // Preserve the normal PAGE save/revision path. Only after the saved revision
  // is confirmed may the existing reservation API be called by its controls.
  const saveNewsletterPolicy = async (id:string, mode:NewsletterPublishMode, dueJst:string):Promise<number> => {
    if (issueActionRef.current || getEpubBlockedReason()) throw new Error("BOOKとPAGEの保存完了をお待ちください。");
    const page=pagesRef.current.get(id);
    const currentBook=bookRef.current;
    if (!page||!currentBook||!isNewsletterBook(currentBook.content??"")||
      !isNewsletterDraft(page,workId,new Set(parseBookPageRefs(currentBook.content??"").map(ref=>ref.id)))) throw new Error("下書きを確認してください。");
    if(mode==="scheduled"&&(parseNewsletterJstMinute(dueJst)??0)<=Date.now())throw new Error("未来の日時を指定してください。");
    const currentPolicy=readNewsletterIssueSchedule(page.content??"");
    if (currentPolicy.valid&&!currentPolicy.legacy&&currentPolicy.mode===mode&&
      (mode!=="scheduled"||currentPolicy.dueJst===dueJst)) return page.revision;
    const next=writeNewsletterIssueSchedule(page.content??"",mode,dueJst);
    if (next===page.content) return page.revision;
    issueActionRef.current=true;
    try {
      const updated={...page,content:next};
      pagesRef.current.set(id,updated);
      setPages(current=>current.map(p=>p.id===id?updated:p));
      if (!await savePage(id,next)) throw new Error("発行設定を保存できませんでした。予約は行っていません。");
      const saved=pagesRef.current.get(id);
      if (!saved||saved.content!==next||savedPageContentsRef.current.get(id)!==next||
        pageSaveTimersRef.current.has(id)||pendingPageContentRef.current.has(id)) throw new Error("原稿が変更されました。保存完了後、再操作してください。");
      return saved.revision;
    } finally {issueActionRef.current=false;}
  };

  const publishNewsletterIssue = async (id:string) => {
    if (issueActionRef.current || getEpubBlockedReason()) {setMessage("BOOKとPAGEの保存完了をお待ちください。");return;}
    const page=pagesRef.current.get(id);
    const currentBook=bookRef.current;
    if(!page||!currentBook||!isNewsletterDraft(page,workId,publishedIds))return;
    if (!window.confirm(newsletterUsesLatestCover(currentBook.content??"") ? "この号を発行しますか？ BOOKの先頭と表紙が更新されます。" : "この号を発行しますか？ BOOKの先頭に新しい号が追加されます。")) return;
    issueActionRef.current=true;setPublishingId(id);setMessage("");
    try {
      const number=nextNewsletterIssueNumber(selectedPageIds.map(pageId=>pagesRef.current.get(pageId)??{id:pageId,content:null}));
      const stamped=stampNewsletterIssue(writeNewsletterIssueSchedule(page.content??"","manual"),number,newsletterJstMinute(Date.now()).slice(0,10));
      const updated={...page,content:stamped};
      const published=publishedNewsletterBook(currentBook.content??"",updated);
      // Update the existing private PAGE first. A failure or revision conflict
      // leaves it private and unreferenced. Only the BOOK save makes it visible.
      pagesRef.current.set(id,updated);setPages(current=>current.map(p=>p.id===id?updated:p));
      if(!await savePage(id,stamped))return;
      const saved=pagesRef.current.get(id);
      if(!saved)throw new Error("保存した号を確認できませんでした。");
      if(!await save(getWorkTitle(currentBook),published,{issueId:id,issueRevision:saved.revision}))return;
      draftBookRef.current=published;
      setBookHeader(replaceBookOutline(published,[]));setOutline(parseBookOutline(published));
      setMessage("発行しました。最新号が先頭になりました。");
    } catch(error) {setMessage(error instanceof Error?error.message:"発行できませんでした。");}
    finally {issueActionRef.current=false;setPublishingId(null);}
  };

  // 2026-10-30 JST — PART: Include inline PAGE drafts in export readiness.
  const getEpubBlockedReason = () => {
    if (!bookRef.current) return "作品を読み込み中です。";
    if (state === "error" || Object.values(pageSaveState).includes("error")) return "保存エラーを解消してから出力してください。";
    if (creatingPage || derivingPageId || publishingId || saveLockRef.current || pendingRef.current ||
        (draftBookRef.current !== null && draftBookRef.current !== bookRef.current.content) ||
        pageSaveLocksRef.current.size || pendingPageContentRef.current.size || pageSaveTimersRef.current.size ||
        [...pagesRef.current].some(([id, page]) => savedPageContentsRef.current.has(id) && savedPageContentsRef.current.get(id) !== (page.content ?? "")))
      return "BOOKとPAGEの自動保存完了をお待ちください。";
    return "";
  };

  const issueControlsBlocked = Boolean(getEpubBlockedReason());

  const statusText =
    Object.values(pageSaveState).includes("error")||state==="error"
      ? message||"保存エラー"
      : Object.values(pageSaveState).includes("saving")||state === "saving"||pageSaveTimersRef.current.size>0||Boolean(saveTimerRef.current&&draftBookRef.current!==book?.content)
      ? "保存中…"
      : state === "saved"||Object.values(pageSaveState).includes("saved")
        ? "保存済み"
        : "";

  if (state === "loading") {
    return <main className="min-h-screen bg-white" />;
  }

  return (
    <main className="min-h-screen bg-white">
      <ParariOwnerTopBar
        title={title || "BOOK構成"}
        quiet
        leftHref="/my/works"
        leftLabel={diaryMsg("studio.myWorks")}
        actions={
          <>
            <span
              className="max-w-[4.5rem] truncate text-[10px] text-neutral-400 sm:max-w-none sm:text-xs" title={statusText}
              aria-live="polite"
            >
              {statusText}
            </span>
            <ParariTopBarButton quiet href={`/p/${workId}`}>
              <span aria-hidden="true">◉ </span>{diaryMsg("studio.view")}
            </ParariTopBarButton>
            <EpubExportButton workId={workId} title={title} getBlockedReason={getEpubBlockedReason} onMessage={setEpubMessage} className="px-2 py-1 text-xs text-neutral-500 hover:text-neutral-800 disabled:opacity-50" />
          </>
        }
      />

      <div data-parari-work-palette={workPalette} style={workPaletteStyle(workPalette)} className="mx-auto flex min-h-screen w-full max-w-[760px] flex-col px-5 pb-24 sm:px-8">
        <DraftRecovery workId={workId} source={state === "error" ? draftBookRef.current ?? "" : ""} />
        {pages.filter(page => pageSaveState[page.id] === "error").map(page => <DraftRecovery key={page.id} workId={page.id} source={page.content ?? ""} />)}
        {epubMessage ? <p role="status" className="mb-4 whitespace-pre-wrap rounded-xl bg-violet-50 p-3 text-sm text-violet-900">{epubMessage}</p> : null}
        {state === "error" && !book ? (
          <div className="rounded-3xl bg-white p-6 text-sm text-red-700 shadow-sm">
            {message}
          </div>
        ) : state === "error" &&
          book &&
          !isReferenceBookSsot(String(book.content ?? "")) ? (
          <div className="rounded-3xl bg-white p-6 shadow-sm">
            <h1 className="text-xl font-bold text-neutral-950">
              従来形式のBOOK
            </h1>
            <p className="mt-3 text-sm leading-7 text-neutral-600">
              {message}
            </p>
            <a
              href={`/editor-v2/${encodeURIComponent(book.id)}`}
              className="mt-5 inline-flex rounded-full bg-neutral-900 px-4 py-2 text-xs font-bold text-white"
            >
              本文をパネル編集
            </a>
          </div>
        ) : (
          <>
            <section aria-label="BOOK編集" inert={!!publishingId}>
              <FocusEditorToolbar>
                <FocusPanelControls locale={locale} modesInUse={modesInUse} defaultMode={bookFocus.defaultMode} showBoundaries={bookFocus.showBoundaries} onChange={changeBookFocus} settings={<label className="flex items-center gap-2 px-1 py-1"><input type="checkbox" checked={codeInsertion.enabled} onChange={e=>codeInsertion.toggle(e.target.checked)}/> {diaryMsg("editor.codeInsert")}</label>}/>
                {canSetWorkPalette(bookHeader)&&<WorkPalettePicker value={workPalette} locale={locale} align="left" onChange={palette=>scheduleSave(outline,writeWorkPalette(bookHeader,palette))}/>}
                <WorkLimitsNotice source={draftBookRef.current??book?.content??""} relatedPages={relatedPageSources} compact/>
                {book?.id===workId&&book.content!==null&&<BookSsotInspector key={workId} source={book.content} savedPages={savedPageContentsRef.current} compact/>}
              </FocusEditorToolbar>
              {/* 2026-12-18 JST — PART: Quiet BOOK outline actions. All mutations use the existing BOOK/PAGE handlers. */}
              <div data-book-outline-toolbar className="flex min-h-9 items-center justify-between gap-1 text-xs text-neutral-500">
                <div className="flex min-w-0 items-center gap-1">
                {bookInfo?.kind==="panel"&&<BookEditorSettings>
              {(newsletterMode||(!newsletterExtension.loading&&newsletterExtension.enabled))&&canEnableNewsletterBook(completeBookSource)&&authoringSet!=="kindle"&&<label className="mt-3 flex items-center gap-2 text-xs text-neutral-700"><input type="checkbox" checked={newsletterMode} disabled={creatingPage||!!publishingId||issueControlsBlocked||newsletterDrafts.length>0} onChange={event=>{
                if(event.target.checked) scheduleSave(outline,newsletterBookHeader(bookHeader));
                else scheduleSave(outline,disableNewsletterBook(bookHeader));
              }}/> NEWSLETTERとして運用する</label>}
              {bookInfo?.kind === "panel" ? (
                <div className="mt-2">
                  <BookInfoPanelEditor
                    settingsOnly
                    newsletterSettings={newsletterMode}
                    block={bookInfo}
                    data={bookInfoDefinition.parse(bookInfo.raw.replace(/^(\s*\[)BOOKINFO(?=[:\s\]])/i, "$1BOOK"), bookInfo)}
                    onChangeRaw={(raw) => scheduleSave(outline, raw)}
                    settingsExtra={
                      <>
                      <BookWritingHint mode={diaryMode==="personal"?"personal":"book"}/>
                      {stepbookMode&&<div className="space-y-2"><strong className="text-xs">STEPBOOK</strong><StepbookRuleControls value={readStepPolicy(bookHeader)??STEP_DEFAULT} disabled={stepbookLocked} onChange={p=>scheduleSave(outline,writeStepPolicy(bookHeader,p??STEP_DEFAULT))}/><StepbookAnalytics data={stepbookAnalytics}/></div>}
                      {newsletterMode&&<a href={"/my/sales?workId="+encodeURIComponent(workId)+"&newsletter=1"} className="block text-xs underline text-neutral-700">有料購読の商品・料金設定</a>}
                      {!newsletterMode&&!stepbookMode&&<PanelSetControls
                        value={authoringSet}
                        source={bookHeader}
                        onChange={(value) => scheduleSave(outline, writePanelSet(bookHeader, value))}
                      />}
                      </>
                    }
                  />
                </div>
              ) : null}
                </BookEditorSettings>}
                  <p className="min-w-0 truncate whitespace-nowrap">{newsletterMode?`${selectedPageIds.length} 号発行済み`:stepbookMode?`${selectedPageIds.length} STEP`:`${selectedPageIds.length} PAGE`}</p>
                </div>
                <div className="ml-auto flex shrink-0 items-center justify-end gap-0.5">
                  <div role="group" aria-label="PAGEの表示方法" className="inline-flex items-center">
                    {([
                      ["list", "一覧"],
                      ["expanded", "本文"],
                    ] as const).map(([mode, label]) => (
                      <button key={mode} type="button" aria-pressed={pageDisplayMode === mode}
                        title={mode==="expanded"?"全PAGEを展開":"PAGEの一覧"}
                        onClick={() => changePageDisplayMode(mode)}
                        className={"min-h-9 whitespace-nowrap rounded px-1.5 text-xs transition "+(pageDisplayMode===mode?"font-semibold text-[#526f91] underline decoration-[#b9cbdd] underline-offset-4":"text-neutral-500 hover:bg-neutral-50 hover:text-neutral-800")}>
                        {label}
                      </button>
                    ))}
                  </div>
                  {diaryMode!=="personal"?<button type="button"
                    title={newsletterMode?"新しい号":"新しいPAGE"}
                    aria-label={newsletterMode?"＋ 新しい号":"＋ 新しいPAGE"}
                    disabled={creatingPage||stepbookLocked||!!publishingId||(newsletterMode&&(newsletterDrafts.length>0||issueControlsBlocked))}
                    onClick={()=>newsletterMode ? void createNewsletterIssue() : void createBlankPageAndAppend()}
                    className={quietIconButton}>
                    {creatingPage?<span role="status" className="text-xs">…</span>:<span aria-hidden="true">＋</span>}
                  </button>:canCreateCalendarEntry?<button type="button"
                    aria-label={diaryMsg("diary.addEntry")} title={diaryMsg("diary.addEntry")}
                    disabled={creatingPage||!!derivingPageId} onClick={()=>void createCalendarPage()} className={quietIconButton}>
                    {creatingPage?<span role="status" className="text-xs">…</span>:<span aria-hidden="true">＋</span>}
                  </button>:null}
                  <QuietBookMenu label="BOOKの操作" wide>
                    {!newsletterMode&&!stepbookMode&&<>
                      <button type="button" data-close-book-menu disabled={creatingPage||derivingPageId!==null} onClick={()=>setShowPaperDesk(true)} className={quietMenuAction}>原稿の机</button>
                      {!showAllPages&&<button type="button" data-close-book-menu onClick={()=>addChapter(outline.length)} className={quietMenuAction}>＋ 章扉を追加</button>}
                      {canCreateCalendarEntry&&diaryMode!=="personal"&&<button type="button" data-close-book-menu disabled={creatingPage||!!derivingPageId} onClick={()=>void createCalendarPage()} className={quietMenuAction}>＋ {calendarLabels.create}</button>}
                      {calendarEntries.length>1&&<>
                        <button type="button" data-close-book-menu disabled={creatingPage} onClick={()=>scheduleSave(sortCalendarOutline(outline,calendarStamps))} className={quietMenuAction}>{calendarLabels.ascending}</button>
                        <button type="button" data-close-book-menu disabled={creatingPage} onClick={()=>scheduleSave(sortCalendarOutline(outline,calendarStamps,true))} className={quietMenuAction}>{calendarLabels.descending}</button>
                      </>}
                    </>}
                    <details key={"import-"+workId} className="border-t border-neutral-100 px-1 pt-1 text-xs text-neutral-500">
                      <summary className="cursor-pointer rounded px-2 py-2 text-xs text-neutral-600 hover:bg-neutral-50 hover:text-neutral-800">
                        既存のPAGEを取り込む
                      </summary>
                      <p className="px-2 py-1 text-xs leading-5 text-neutral-600">
                        {newsletterMode?"書いたPAGEをコピーして次号の下書きにします。発行するまで読者には表示されません。":"書いたPAGEをコピーして、このBOOKに入れます。元のPAGEはそのまま残ります。"}
                      </p>

                      {availablePages.length === 0 ? (
                        <div className="p-2 text-xs text-neutral-500">
                          取り込めるPAGEはありません。
                        </div>
                      ) : (
                        <div className="mt-1 max-h-[32vh] divide-y divide-neutral-100 overflow-auto">
                          {availablePages.map((page) => (
                            <div
                              key={page.id}
                              className="flex items-center justify-between gap-2 px-2 py-2"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-sm font-bold text-neutral-900">
                                  {getWorkTitle(page)}
                                </div>
                                <div className="mt-1 text-[11px] text-neutral-400">
                                  {formatDate(page.updated_at)}
                                </div>
                              </div>

                              <button
                                type="button"
                                disabled={derivingPageId !== null||creatingPage||stepbookLocked||!!publishingId||(newsletterMode&&(newsletterDrafts.length>0||issueControlsBlocked))}
                                onClick={() =>
                                  newsletterMode?void createNewsletterIssue(page):void deriveExistingPageAndAppend(page)
                                }
                                className="shrink-0 rounded px-2 py-1.5 text-xs text-neutral-600 hover:bg-neutral-100 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {derivingPageId === page.id
                                  ? "取り込み中…"
                                  : "取り込む"}
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </details>
                    {newsletterMode&&book&&<NewsletterAnalytics key={workId} bookId={workId} revision={book.revision}/>}
                  </QuietBookMenu>
                </div>
              </div>

              <BookEditorTitle title={title}/>
              {newsletterMode&&message&&<div role="status" className="fixed bottom-3 right-3 z-[90] flex max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700 shadow-sm"><span>{message}</span><button type="button" aria-label="通知を閉じる" className="shrink-0 px-2 py-1 text-neutral-500" onClick={()=>setMessage("")}>×</button></div>}
              {showAllPages && !newsletterMode ? (
                <div className="relative h-0" data-book-leading-insert>
                  <PanelInsertSlot
                    quiet boundary
                    items={[]}
                    structureItems={[
                      { tag: "PAGE", label: diaryMode==="personal"?diaryMsg("diary.addEntry"):"先頭に新しいPAGEを作る" },
                      { tag: "CHAPTER", label: "章扉を挿入" },
                    ]}
                    onSelect={(tag) => {
                      if (tag === "CHAPTER") addChapter(0);
                      else if(diaryMode==="personal")void createCalendarPage();
                      else void createBlankPageAndAppend(true);
                    }}
                  />
                </div>
              ) : null}

              {editorOutline.length === 0 ? (
                <div className="mt-4 rounded-2xl border border-dashed border-neutral-300 px-4 py-8 text-center text-sm text-neutral-400">
                  {diaryMode==="personal"?diaryMsg("diary.personalHint"):newsletterMode?"まだ号がありません。新しい号を作成してから発行してください。":"まだPAGEがありません。上の「＋」で書き始めるか、「⋯」から既存のPAGEを取り込めます。"}
                </div>
              ) : (
                <div className={showAllPages ? "mt-3 space-y-4" : "mt-3 space-y-1.5"}>
                  {editorOutline.map((entry, index) => {
                    if (entry.kind === "chapter") {
                      return (
                        <div key={`chapter-${entry.id}`} className="relative" data-book-chapter>
                          <div className={showAllPages&&bookFocus.defaultMode==="view"?"flex min-h-9 items-center gap-2":"flex min-h-9 items-center gap-2 rounded-md border border-neutral-200 px-2"}>
                            {(!showAllPages||bookFocus.defaultMode!=="view")&&<span className="shrink-0 text-[10px] text-neutral-500">章扉</span>}

                            <input
                              aria-label="章扉タイトル"
                              defaultValue={entry.title}
                              onBlur={(event) =>
                                renameChapter(
                                  entry.id,
                                  event.currentTarget.value,
                                )
                              }
                              className={"min-w-0 flex-1 border-0 bg-transparent p-0 font-semibold text-neutral-900 outline-none focus-visible:ring-1 focus-visible:ring-[#b9cbdd] "+(showAllPages?"text-lg":"text-sm")}
                              placeholder="章扉タイトル"
                            />

                            <QuietBookMenu label="章扉の操作">
                              <button
                                type="button" data-close-book-menu
                                disabled={index === 0}
                                aria-label="上へ移動"
                                onClick={() => moveOutlineEntry(index, -1)}
                                className={quietMenuAction}
                              >
                                ↑ 上へ移動
                              </button>
                              <button
                                type="button" data-close-book-menu
                                disabled={index === outline.length - 1}
                                aria-label="下へ移動"
                                onClick={() => moveOutlineEntry(index, 1)}
                                className={quietMenuAction}
                              >
                                ↓ 下へ移動
                              </button>
                              <button
                                type="button" data-close-book-menu
                                onClick={() =>
                                  scheduleSave(outline.filter(
                                      (candidate) =>
                                        !(
                                          candidate.kind === "chapter" &&
                                          candidate.id === entry.id
                                        ),
                                    ),
                                  )
                                }
                                className={quietMenuAction+" hover:text-rose-600"}
                              >
                                外す
                              </button>
                            </QuietBookMenu>
                          </div>
                          {showAllPages ? (
                            <PanelInsertSlot
                              quiet boundary
                              items={[]}
                              structureItems={[{ tag: "CHAPTER", label: "章扉を挿入" }]}
                              onSelect={() => addChapter(index + 1)}
                            />
                          ) : null}
                        </div>
                      );
                    }

                    const work =
                      pages.find((page) => page.id === entry.id) ?? null;
                    const isDraft=newsletterMode&&newsletterDraftIds.has(entry.id);
                    // Drafts are prepended only in the author view; published
                    // PAGE numbers must still come from the ordinary outline.
                    const pageNumber = isDraft ? 0 :
                      outline
                        .slice(0, index - newsletterDrafts.length + 1)
                        .filter((candidate) => candidate.kind === "page")
                        .length;

                    const isOpen = openPageId === entry.id;
                    const pageState = pageSaveState[entry.id] ?? "idle";
                    const issueControl = newsletterMode && work ? (isDraft ? <button type="button" disabled={issueControlsBlocked||!!publishingId} onClick={()=>void publishNewsletterIssue(work.id)} className="min-h-9 rounded px-2 text-xs font-semibold text-[#526f91] hover:bg-[#eef3f8] disabled:opacity-40">{publishingId===work.id?"発行中…":"発行"}</button> : <button type="button" title="この号をコピーして次号を作成" aria-label={`この号から次号を作る：${getWorkTitle(work)}`} disabled={issueControlsBlocked||newsletterDrafts.length>0} onClick={()=>void createNewsletterIssue(work)} className={quietIconButton}>＋</button>) : null;
                    const issueOperations=newsletterMode&&isDraft&&work&&book?<NewsletterIssueOperations bookId={book.id} bookRevision={book.revision} issueId={work.id} issueRevision={work.revision} bookSource={book.content??""} issueSource={work.content??""} onSavePolicy={(mode,due)=>saveNewsletterPolicy(work.id,mode,due)} disabled={issueControlsBlocked||!!publishingId} compact/>:null;
                    const pageActionMenu=(!newsletterMode||work)&&<QuietBookMenu label={work?`PAGEの操作：${getWorkTitle(work)}`:"PAGEの操作"}>
                            {work&&<a href={`/writing/${work.id}?mode=editing`} className={quietMenuAction}>PAGE単独で開く</a>}
                            {stepbookMode&&work&&<div className="px-1 py-2"><StepbookRuleControls allowInherit value={/^[ \t]*stepRule:/im.test((parseBlocks(work.content??"")[0]?.raw??""))?readStepPolicy(work.content??""):null} disabled={stepbookLocked} onChange={p=>schedulePageSave(work.id,writeStepPolicy(withPageInfo(work),p))}/></div>}
                            {!newsletterMode&&!stepbookLocked&&<>
                            {!stepbookMode&&<button type="button" data-close-book-menu onClick={()=>addChapter(index)} className={quietMenuAction}>前に章扉</button>}
                            <button
                              type="button" data-close-book-menu
                              disabled={index === 0}
                              aria-label="上へ移動"
                              onClick={() => moveOutlineEntry(index, -1)}
                              className={quietMenuAction}
                            >
                              ↑ 上へ移動
                            </button>
                            <button
                              type="button" data-close-book-menu
                              disabled={index === outline.length - 1}
                              aria-label="下へ移動"
                              onClick={() => moveOutlineEntry(index, 1)}
                              className={quietMenuAction}
                            >
                              ↓ 下へ移動
                            </button>
                            <button
                              type="button" data-close-book-menu
                              onClick={() =>
                                scheduleSave(outline.filter(
                                    (candidate) =>
                                      !(
                                        candidate.kind === "page" &&
                                        candidate.id === entry.id
                                      ),
                                  ),
                                )
                              }
                              className={quietMenuAction+" hover:text-rose-600"}
                            >
                              外す
                            </button>
                            </>}
                            </QuietBookMenu>;
                    const pageActions=<>
                      {stepbookMode&&<span className="text-xs text-neutral-500">STEP {pageNumber}</span>}
                      {newsletterMode&&<span className="min-w-0 truncate whitespace-nowrap" title={isDraft?"下書き":`第${pageNumber}号・発行済み`}>{isDraft?"下書き":`第${pageNumber}号・発行済み`}</span>}
                      {pageState==="error"&&<span role="alert" className="shrink-0 text-rose-600">保存エラー</span>}
                      {issueOperations}{issueControl}
                      {!showAllPages&&isOpen&&<button type="button" className="shrink-0 px-1.5 py-1 text-xs text-neutral-500" onClick={()=>setOpenPageId(null)}>閉じる</button>}
                      {pageActionMenu}
                    </>;
                    const pageComposer = work && (showAllPages || isOpen) ? (
                      <PagePanelComposer
                        bookPage
                        focusWriting
                        focusPageActions={pageActions}
                        sharedFocus={{mode:bookFocus.defaultMode,showBoundaries:bookFocus.showBoundaries,version:bookFocus.version,panelKey:work.id,reportModes:reportPageFocusModes}}
                        sharedCodeInsertion={codeInsertion.enabled}
                        renderCalendarPageHeader={calendarHeaderFor(work)}
                        hideLeadingInsertSlot={showAllPages}
                        authoringSet={authoringSet}
                        value={withPageInfo(work)}
                        onChange={(nextContent) => schedulePageSave(work.id, nextContent)}
                        onInsertBookChapter={newsletterMode||stepbookMode?undefined:async ({ beforeBodySsot, afterBodySsot }) => {
                          if (beforeBodySsot.trim() && afterBodySsot.trim()) {
                            return splitBookPage({
                              sourcePage: work,
                              beforeBodySsot,
                              afterBodySsot,
                              chapter: createChapter(),
                            });
                          }
                          addChapter(afterBodySsot.trim() ? index : index + 1);
                          return true;
                        }}
                        onSplitPageToBook={newsletterMode||stepbookMode?undefined:({ beforeBodySsot, afterBodySsot }) =>
                          splitBookPage({ sourcePage: work, beforeBodySsot, afterBodySsot })
                        }
                      />
                    ) : null;

                    if (showAllPages) {
                      return (
                        <section id={`calendar-page-${entry.id}`} key={`page-${entry.id}`} aria-label={work ? getWorkTitle(work) : undefined}>
                          {work ? (
                            <>
                              <DeferredBookPage eager={isDraft || pageNumber === 1} title={getWorkTitle(work)} pageActions={pageActions}>
                                {pageComposer}
                              </DeferredBookPage>
                            </>
                          ) : (
                            <p className="px-3 text-sm text-neutral-600">参照先PAGEが見つかりません。</p>
                          )}
                        </section>
                      );
                    }

                    return (
                      <div
                        id={`calendar-page-${entry.id}`}
                        key={`page-${entry.id}`}
                        className={isOpen&&work?"border-y border-neutral-100 bg-white":"rounded-md border border-neutral-200 bg-white"}
                      >
                        {!(work&&isOpen)&&<div className={`flex items-center gap-1.5 py-1 ${isOpen&&work?"":"px-2"}`}>
                          <div className="shrink-0 text-center text-[11px] text-neutral-400">
                            ▸ PAGE {isDraft?"下書き":pageNumber}
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex min-w-0 items-baseline gap-1.5">
                              <span className="min-w-0 truncate text-sm font-semibold text-neutral-900">{work?getWorkTitle(work):"参照先PAGEが見つかりません"}</span>
                              {newsletterMode&&<span className="shrink-0 text-[10px] text-neutral-500">{isDraft?"未発行":"発行済み"}</span>}
                              {work&&pageState==="saving"&&<span role="status" className="shrink-0 text-[10px] text-neutral-500">保存中…</span>}
                              {work&&pageState==="saved"&&<span className="shrink-0 text-[10px] text-neutral-400">保存済み</span>}
                              {work&&pageState==="error"&&<span role="alert" className="shrink-0 text-[10px] text-rose-600">保存エラー</span>}
                            </div>
                          </div>

                          <div className="flex shrink-0 items-center gap-0.5">
                            {issueOperations}{issueControl}
                            {work ? (
                              <button
                                type="button"
                                aria-expanded={isOpen}
                                onClick={() =>
                                  setOpenPageId((current) =>
                                    current === entry.id
                                      ? null
                                      : entry.id,
                                  )
                                }
                                className={[
                                  "min-h-9 whitespace-nowrap rounded px-2 text-xs transition",
                                  isOpen
                                    ? "text-[#526f91] hover:bg-[#eef3f8]"
                                    : "text-neutral-500 hover:bg-neutral-50",
                                ].join(" ")}
                              >
                                {isOpen ? "閉じる" : "編集"}
                              </button>
                            ) : null}
                            {pageActionMenu}
                          </div>
                        </div>}
                        {work && isOpen ? (
                          <div className="bg-white pb-2">
                            {pageComposer}
                          </div>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              )}

            </section>

          </>
        )}
      </div>
      {showPaperDesk && !newsletterMode && book?.id === workId && (
        <BookPaperDesk
          key={workId}
          storageKey={`parari:book-paper-desk:${book.owner}:${workId}`}
          outline={outline}
          pages={deskPages}
          onApply={scheduleSave}
          onClose={() => setShowPaperDesk(false)}
          renderPage={(id) => {
            const work = pages.find(page => page.id === id);
            if (!work) return <p className="text-sm">参照先PAGEが見つかりません。</p>;
            return (
              <>
                <p className="mb-3 text-xs text-neutral-600" role="status">
                  {pageSaveState[id] === "error"
                    ? "PAGEの保存に失敗しました。次の変更時に再試行します。"
                    : pageSaveState[id] === "saved"
                      ? "PAGE本文を保存しました。"
                      : "PAGE本文の変更は自動保存されます。"}
                </p>
                <PagePanelComposer
                  key={id}
                  bookPage
                  focusWriting
                  focusPrefix={<WorkLimitsNotice source={withPageInfo(work)} compact />}
                  renderCalendarPageHeader={calendarHeaderFor(work)}
                  authoringSet={authoringSet}
                  value={withPageInfo(work)}
                  onChange={(content) => schedulePageSave(id, content)}
                />
              </>
            );
          }}
        />
      )}
    </main>
  );
}

// 2026-12-18 JST — PART: BOOK editor-only presentation helpers.
const quietIconButton="grid size-9 shrink-0 place-items-center rounded text-lg font-normal leading-none text-[#64748b] hover:bg-neutral-50 hover:text-[#314d70] focus-visible:outline focus-visible:outline-[#91abc5] disabled:cursor-not-allowed disabled:opacity-40";
const quietMenuAction="block min-h-9 w-full rounded px-2 py-2 text-left text-xs text-neutral-600 hover:bg-neutral-50 hover:text-neutral-900 focus-visible:outline focus-visible:outline-[#91abc5] disabled:cursor-not-allowed disabled:opacity-40";

function QuietBookMenu({label,wide=false,children}:{label:string;wide?:boolean;children:React.ReactNode}) {
  const ref=React.useRef<HTMLDetailsElement>(null);
  const [open,setOpen]=React.useState(false);
  const close=()=>{if(ref.current)ref.current.open=false;};
  useOutsideClick(ref,close,undefined,open);
  return <details ref={ref} data-book-quiet-menu onToggle={event=>setOpen(event.currentTarget.open)}
    className="relative shrink-0"
    onKeyDown={event=>{if(event.key==="Escape"&&ref.current?.open){event.stopPropagation();close();ref.current.querySelector("summary")?.focus();}}}
    onClick={event=>{if(event.target instanceof Element&&event.target.closest("[data-close-book-menu]"))close();}}>
    <summary className={quietIconButton+" cursor-pointer list-none [&::-webkit-details-marker]:hidden"} title={label} aria-label={label}>
      <span aria-hidden="true">⋯</span>
    </summary>
    <div data-book-menu-popover className={"absolute right-0 top-full z-50 max-h-[65vh] max-w-[calc(100vw-2.5rem)] overflow-auto rounded-lg border border-neutral-200 bg-white p-1.5 shadow-md "+(wide?"w-[22rem]":"w-44")}>
      {children}
    </div>
  </details>;
}

// Mount each editor once as it approaches the viewport, then keep it mounted
// so scrolling never interrupts an active edit.
function DeferredBookPage({
  eager,
  title,
  pageActions,
  children,
}: {
  eager: boolean;
  title: string;
  pageActions:React.ReactNode;
  children: React.ReactNode;
}) {
  const [ready, setReady] = React.useState(eager);
  const placeholder = React.useRef<HTMLButtonElement>(null);

  React.useEffect(() => {
    if (ready || eager) return;
    const target = placeholder.current;
    if (!target) return;
    if (typeof IntersectionObserver === "undefined") {
      setReady(true);
      return;
    }

    const observer = new IntersectionObserver(([entry]) => {
      if (!entry?.isIntersecting) return;
      observer.disconnect();
      setReady(true);
    }, { rootMargin: "400px 0px" });
    observer.observe(target);
    return () => observer.disconnect();
  }, [eager, ready]);

  return ready || eager ? children : (
    <><div data-focus-page-row className="flex min-h-7 items-center justify-between gap-1 text-xs text-neutral-500"><button type="button" className="px-1 py-1" onClick={()=>setReady(true)}>▸ PAGE</button><div className="ml-auto flex min-w-0 items-center gap-1">{pageActions}</div></div>
    <button
      ref={placeholder}
      type="button"
      onClick={() => setReady(true)}
      className="flex min-h-12 w-full items-center justify-between gap-2 rounded px-1 text-left text-neutral-700 hover:bg-neutral-50 focus-visible:outline focus-visible:outline-[#b9cbdd]"
      aria-label={title+"：本文を表示"}
    >
      <span className="min-w-0 flex-1 truncate text-base font-semibold">{title}</span>
      <span className="shrink-0 text-xs text-neutral-500">本文を表示</span>
    </button></>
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

function escapePageMeta(
  value: string,
): string {
  return String(value ?? "")
    .replace(/\r?\n/g, " ")
    .trim();
}

function createBlankPageSsot(
  title: string,
  originBookId: string,
): string {
  const safeTitle =
    escapePageMeta(title) ||
    "新しいPAGE";

  return [
    "[PAGE]",
    `title: ${safeTitle}`,
    "subtitle:",
    "mainImage:",
    "titleAlign: left",
    "visibility: unlisted",
    "workType: page",
    `originBookId: ${escapePageMeta(
      originBookId,
    )}`,
    "",
    "[T]",
    "\u200B",
    "",
  ].join("\n");
}

function createDerivedPageSsot(
  source: string,
  originPageId: string,
  fallbackTitle: string,
): string {
  return withDerivedPageOrigin(source, originPageId) ?? createPageSsotFromBody({
    title: fallbackTitle,
    bodySsot: source,
    originPageId,
  });
}

function createPageSsotFromBody({
  title,
  bodySsot,
  originPageId,
}: {
  title: string;
  bodySsot: string;
  originPageId: string;
}): string {
  const safeTitle =
    escapePageMeta(title) ||
    "新しいPAGE";
  const body =
    String(bodySsot ?? "")
      .replace(/\r\n/g, "\n")
      .trim();

  return [
    "[PAGE]",
    `title: ${safeTitle}`,
    "subtitle:",
    "mainImage:",
    "titleAlign: left",
    "visibility: unlisted",
    "workType: page",
    `originPageId: ${escapePageMeta(
      originPageId,
    )}`,
    "",
    body || "[T]\n\u200B",
    "",
  ].join("\n");
}

function derivePageTitleFromBody(
  bodySsot: string,
  fallback: string,
): string {
  const visible =
    String(bodySsot ?? "")
      .replace(/\r\n/g, "\n")
      .split("\n")
      .map((line) => line.trim())
      .filter(
        (line) =>
          line.length > 0 &&
          !/^\[[A-Za-z][^\]]*\]/.test(
            line,
          ) &&
          !/^[A-Za-z][A-Za-z0-9_-]*\s*:/.test(
            line,
          ),
      )
      .map((line) =>
        line
          .replace(/^#{1,6}\s+/, "")
          .replace(
            /!![^|]+\|([^!]+)!!/g,
            "$1",
          )
          .replace(
            /\*\*([^*]+)\*\*/g,
            "$1",
          )
          .replace(
            /\*([^*]+)\*/g,
            "$1",
          )
          .trim(),
      )
      .find(Boolean);

  return (
    visible?.slice(0, 100) ||
    fallback
  );
}

function isSelectablePage(content: string): boolean {
  const source = String(content ?? "").trimStart();

  if (/^\[(BOOK|BOOKINFO|WEB|WEBINFO)\b/i.test(source)) {
    return false;
  }

  return true;
}

function withPageInfo(work: WorkRow): string {
  const source = work.content ?? "";
  if (/^[ \t]*\[(PAGE|PAGEINFO)(?=[:\t \]])/im.test(source)) {
    return source.replace(/^([ \t]*\[)PAGEINFO(?=[:\t \]])/im, "$1PAGE");
  }
  return `[PAGE]\ntitle: ${escapePageMeta(getWorkTitle(work))}\n\n${source}`;
}

function getWorkTitle(work: Pick<WorkRow, "title" | "content">): string {
  const contentTitle =
    String(work.content ?? "").match(/^title:\s*(.*)$/im)?.[1]?.trim() ?? "";
  const rowTitle = String(work.title ?? "").trim();

  if (contentTitle) return contentTitle;
  if (rowTitle && rowTitle.toLowerCase() !== "untitled") return rowTitle;
  return "無題のPAGE";
}

function formatDate(value: string | null | undefined): string {
  if (!value) return "";

  try {
    return new Intl.DateTimeFormat("ja-JP", {
      year: "numeric",
      month: "numeric",
      day: "numeric",
    }).format(new Date(value));
  } catch {
    return "";
  }
}
