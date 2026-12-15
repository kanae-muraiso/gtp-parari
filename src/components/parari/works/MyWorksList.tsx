// src/app/my/works/page.tsx
// PART: PARARI owner works list
// コメント:
// - MVPでは公開・確認URLを /p/[id] に一本化する
// - 作者URL表示 / 作者URLコピー は表から外す
// - 表示 = /p/[id]
// - URL = /p/[id] をコピー

"use client";

import React from "react";
import Link from "next/link";
import {isVideoPage,isLocalToolPage,hasLocalVideoMixer,videoPageTool} from "@/lib/parari/video/videoPage";
import VideoStorageStatus from "@/components/parari/panels/videoMixer/VideoStorageStatus";
import {readVideoDraft} from "@/lib/parari/video-mixer/offline";
import useParariExperience from "@/components/parari/hooks/useParariExperience";
import type {VideoAccess} from "@/lib/billing/videoAccess";
import {loadVideoAccess} from "@/lib/billing/loadVideoAccess";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";
import VideoHeader from "@/components/parari/panels/videoMixer/VideoHeader";
import {useUiLanguage} from "@/components/parari/settings/UiLanguage";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {useCollaborationExtension} from "@/components/parari/settings/LectureExtensionOption";
import {isContributionBook} from "@/lib/parari/book/contributions";
import {readDiaryMode} from "@/lib/parari/templates/diaryTemplates";
import {readPanelSet} from "@/lib/parari/authoring/panelSets";
import {readBookPurpose} from "@/lib/parari/book/mode";
import {writingHref,issueParent} from "@/lib/parari/newsletter/issueNavigation";
import {newsletterCopy} from "@/lib/parari/extensions/newsletterCopy";
import { EpubExportButton } from "@/components/parari/EpubExportButton";
import { KindlePublishingGuide } from "@/components/parari/KindlePublishingGuide";

import { supabase } from "@/lib/supabaseClient";
import { getEffectivePlan, getPlanEntitlements } from "@/lib/billing/plan";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import ManagementTabs from "@/components/parari/navigation/ManagementTabs";
import { WORKSPACE_PALETTE } from "@/components/parari/navigation/workspacePalette";
import {
  isLegacyBookSsot,
  isReferenceBookSsot,
  isWritingPageWithBookInfo,
  parseBookOutline,
} from "@/lib/parari/book/pageRefs";
import {
  parseOriginBookId,
  parseOriginPageId,
} from "@/lib/parari/page/lineage";

type Visibility = "private" | "unlisted" | "public";
type WorkKind = "Page" | "Book" | "Web";
const WORK_TABS = ["All", "Page", "Book", "Web"] as const;
type WorkTab = (typeof WORK_TABS)[number];
const workTabKey = (userId: string) => `parari:my-works:tab:${userId}`;

const WORK_FILTER_BUTTON = "flex cursor-pointer list-none items-center gap-2 rounded-full border border-neutral-200 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50 [&::-webkit-details-marker]:hidden";
const WORK_FILTER_DROPDOWN = "absolute left-0 z-30 mt-1 max-h-72 w-44 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-1 shadow-lg";
const WORK_FILTER_ITEM = "flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-neutral-700 hover:bg-neutral-100 aria-pressed:bg-neutral-100";

type WorkSortMode =
  | "updated-desc"
  | "created-desc"
  | "created-asc"
  | "title-asc";

type WorkRow = {
  id: string;
  title: string | null;
  content: string | null;
  visibility: string | null;
  is_public: boolean | null;
  created_at: string | null;
  updated_at: string | null;
  stable_slug: string | null;
};

function appendWorkListPage(current: WorkRow[], incoming: WorkRow[]): WorkRow[] {
  const ids = new Set(current.map((work) => work.id));
  return [...current, ...incoming.filter((work) => !ids.has(work.id))]
    .sort((left, right) => getUpdatedTime(right) - getUpdatedTime(left));
}

type WorkCategoryRow = {
  id: string;
  owner: string;
  name: string;
  sort_order: number | null;
};

type WorkCategoryLinkRow = {
  work_id: string;
  category_id: string;
  owner: string;
};

type OwnerCollaborator = {
  workId: string;
  userId: string;
  role: string;
  username: string | null;
  displayName: string | null;
  createdAt: string | null;
};

type LoadStatus = "loading" | "ready" | "error" | "login-required";

// Keep the last owner list in memory for navigation back from the editor.
const WORK_LIST_CACHE_MS = 5 * 60 * 1000;
const WORK_LIST_INITIAL_PAGE_SIZE = 25;
const WORK_LIST_BACKGROUND_PAGE_SIZE = 100;
let ownerListCache: {
  userId: string;
  expiresAt: number;
  works: WorkRow[];
  categories: WorkCategoryRow[];
  categoryLinks: WorkCategoryLinkRow[];
} | null = null;

export default function MyWorksList({videoOnly=false}:{videoOnly?:boolean}={}) {
  const {t}=useUiLanguage();
  const {t:msg,locale}=usePreferredUiLocale("ja");
  const collaborationExtension=useCollaborationExtension();
  const {studioEnabled,loading:studioLoading}=useParariExperience();
  const [videoAccess,setVideoAccess]=React.useState<VideoAccess|null>(null);
  const [allWorks,setWorks]=React.useState<WorkRow[]>([]);
  const works=React.useMemo(()=>videoOnly?allWorks.filter(w=>isLocalToolPage(w.content)):allWorks,[allWorks,videoOnly]);
  const listTabKey=(id:string)=>videoOnly?workTabKey(id)+":video":workTabKey(id);
  const [registeredSaleIds, setRegisteredSaleIds] = React.useState<Set<string> | null>(null);
    const [sharedWorks, setSharedWorks] = React.useState<WorkRow[]>([]);
  const [status, setStatus] = React.useState<LoadStatus>("loading");
  const [loadingRemainingWorks,setLoadingRemainingWorks]=React.useState(false);
  const [listIncomplete,setListIncomplete]=React.useState(false);
  const worksMutationRevisionRef=React.useRef(0);
  const deletedWorksDuringLoadRef=React.useRef<Set<string>>(new Set());
  const [message, setMessage] = React.useState("");
  const [currentUserId, setCurrentUserId] = React.useState<string | null>(null);
  const [copiedWorkId, setCopiedWorkId] = React.useState<string | null>(null);
  const [deletingWorkIds, setDeletingWorkIds] = React.useState<string[]>([]);
    
    const [changingVisibilityWorkId, setChangingVisibilityWorkId] =
      React.useState<string | null>(null);
    
    const [addingCollaboratorWorkId, setAddingCollaboratorWorkId] =
      React.useState<string | null>(null);
    
    const [ownerCollaborators, setOwnerCollaborators] =
      React.useState<OwnerCollaborator[]>([]);


    const [openWorkDetails, setOpenWorkDetails] = React.useState<{
      workId: string;
      section: "menu" | "category" | "collaboration" | "page" | "kindle" | "export";
    } | null>(null);
    const [exportMessages, setExportMessages] = React.useState<Record<string, string>>({});

    const [removingCollaboratorKey, setRemovingCollaboratorKey] =
      React.useState<string | null>(null);
    
    const [canUseCollaboration, setCanUseCollaboration] =
      React.useState(false);
    const [canExportPublishing, setCanExportPublishing] = React.useState(false);
    const [categories, setCategories] =
      React.useState<WorkCategoryRow[]>([]);
    const [categoryLinks, setCategoryLinks] =
      React.useState<WorkCategoryLinkRow[]>([]);
    const [activeCategoryId, setActiveCategoryId] =
      React.useState<string>("all");
    const [activeWorkKind, setActiveWorkKind] =
      React.useState<WorkTab>("All");
    const [sortModeByKind, setSortModeByKind] =
      React.useState<Record<WorkTab, WorkSortMode>>({
        All: "updated-desc",
        Page: "created-desc",
        Book: "created-desc",
        Web: "created-desc",
      });


    const [changingWorkCategoryKey, setChangingWorkCategoryKey] =
      React.useState<string | null>(null);

    const [categoryManagementOpen, setCategoryManagementOpen] =
      React.useState(false);

    const [renamingCategoryId, setRenamingCategoryId] =
      React.useState<string | null>(null);


  React.useEffect(() => {
    let cancelled = false;

    const loadWorks = async () => {
      setStatus("loading");
      setMessage("");
      setLoadingRemainingWorks(false);
      setListIncomplete(false);
      deletedWorksDuringLoadRef.current=new Set();
      const mutationRevisionAtLoadStart=worksMutationRevisionRef.current;

      const {
        data: { session },
        error: userError,
      } = await supabase.auth.getSession();
      const user = session?.user ?? null;

      if (cancelled) {
        return;
      }

      if (userError || !user) {
        ownerListCache = null;
        setCurrentUserId(null);
          setWorks([]);
          setSharedWorks([]);
        setStatus("login-required");
        setMessage(msg("works.signInHint"));
        return;
      }

      const userId = user.id;
      if(videoOnly){try{await rememberVideoHome();}catch{if(!cancelled){setStatus("error");setMessage(t("VIDEOの起動設定を保存できませんでした。再読み込みしてください。","Unable to save VIDEO startup preference. Reload this page."));}return;}}
      if(cancelled)return;
      setCurrentUserId(userId);
      let savedTab: string | null = null;
      const openedFromStudioHome =
        new URLSearchParams(window.location.search).get("from") === "studio-home";
      if (openedFromStudioHome) {
        savedTab = "All";
      } else {
        try {
          savedTab = window.localStorage.getItem(listTabKey(user.id));
        } catch {
          // The default tab also works without browser storage.
        }
      }
      setActiveWorkKind(videoOnly?"All":WORK_TABS.find((tab) => tab === savedTab) ?? "All");
        
      const cached = ownerListCache?.userId === user.id &&
        ownerListCache.expiresAt > Date.now() ? ownerListCache : null;
      if (cached) {
        setWorks(cached.works);
        setCategories(cached.categories);
        setCategoryLinks(cached.categoryLinks);
        setStatus("ready");
      }

      const workColumns = "id,title,content,visibility,is_public,created_at,updated_at,stable_slug";
      const loadOwnedPage = (from: number, pageSize: number) =>
        supabase.from("parari_books").select(workColumns)
          .eq("owner", userId).or("is_deleted.is.null,is_deleted.eq.false")
          .order("updated_at", { ascending: false }).order("id", {ascending:true})
          .range(from,from+pageSize-1);

      async function loadOwnedList() {
        const [owner, category, links] = await Promise.all([
          loadOwnedPage(0,WORK_LIST_INITIAL_PAGE_SIZE),
          supabase.from("parari_work_categories").select("id,owner,name,sort_order")
            .eq("owner", userId).order("sort_order", { ascending: true }).order("name", { ascending: true }),
          supabase.from("parari_work_category_links").select("work_id,category_id,owner")
            .eq("owner", userId),
        ]);
        if (cancelled) return;

        if (owner.error) {
          setMessage(t(`作品リストの取得に失敗しました: ${owner.error.message}`,`Could not load works: ${owner.error.message}`));
          if (!cached) setStatus("error");
          return;
        }

        if (category.error) console.warn("[my/works] category load failed:", category.error);
        if (links.error) console.warn("[my/works] category link load failed:", links.error);

        const firstWorks = (owner.data ?? []) as WorkRow[];
        const nextCategories = (category.data ?? cached?.categories ?? []) as WorkCategoryRow[];
        const nextLinks = (links.data ?? cached?.categoryLinks ?? []) as WorkCategoryLinkRow[];
        let loadedWorks = [...firstWorks];
        if(!cached)setWorks(firstWorks);
        setCategories((current) => cached && current !== cached.categories ? current : nextCategories);
        setCategoryLinks((current) => cached && current !== cached.categoryLinks ? current : nextLinks);
        setLoadingRemainingWorks(firstWorks.length===WORK_LIST_INITIAL_PAGE_SIZE);
        setStatus("ready");

        let offset=firstWorks.length;
        while(firstWorks.length===WORK_LIST_INITIAL_PAGE_SIZE){
          const {data:page,error:pageError}=await loadOwnedPage(offset,WORK_LIST_BACKGROUND_PAGE_SIZE);
          if(cancelled)return;
          if(pageError){
            console.error("[my/works] remaining works load failed:",pageError);
            setMessage(t("残りの作品を読み込めませんでした。表示できた作品は利用できます。再読み込みして再試行してください。","Could not load the remaining works. Loaded works are still available. Reload to retry."));
            setListIncomplete(true);
            setLoadingRemainingWorks(false);
            return;
          }
          const pageWorks=(page??[]) as WorkRow[];
          if(!pageWorks.length)break;
          const existingIds=new Set(loadedWorks.map(work=>work.id));
          loadedWorks=[...loadedWorks,...pageWorks.filter(work=>!existingIds.has(work.id))];
          setWorks(current=>appendWorkListPage(current,pageWorks));
          offset+=pageWorks.length;
          if(pageWorks.length<WORK_LIST_BACKGROUND_PAGE_SIZE)break;
        }

        if(cancelled)return;
        const deletedDuringLoad=deletedWorksDuringLoadRef.current;
        setWorks(current=>{
          if(worksMutationRevisionRef.current===mutationRevisionAtLoadStart){
            return loadedWorks;
          }
          const fetchedById=new Map(loadedWorks.map(work=>[work.id,work]));
          for(const work of current)fetchedById.set(work.id,work);
          return [...fetchedById.values()].filter(work=>!deletedDuringLoad.has(work.id)).sort((left,right)=>getUpdatedTime(right)-getUpdatedTime(left));
        });
        setLoadingRemainingWorks(false);
        ownerListCache = {
          userId: userId,
          expiresAt: Date.now() + WORK_LIST_CACHE_MS,
          works: loadedWorks.filter(work=>!deletedDuringLoad.has(work.id)),
          categories: nextCategories,
          categoryLinks: nextLinks,
        };
      }

      async function loadCollaborationAccess() {
        const [profile, billing] = await Promise.all([
          supabase.from("profiles").select("is_monitor").eq("user_id", userId)
            .maybeSingle<{ is_monitor: boolean | null }>(),
          supabase.from("user_billing").select("plan, billing_status").eq("user_id", userId)
            .maybeSingle(),
        ]);
        if (cancelled) return;
        if (profile.error) console.warn("[my/works] monitor profile load failed:", profile.error);
        if (billing.error) console.warn("[my/works] billing load failed:", billing.error);
        const plan = getEffectivePlan(billing.data);
        if(!profile.error&&!billing.error&&videoOnly){const access=await loadVideoAccess().catch(()=>null);if(!cancelled)setVideoAccess(access);}
        setCanUseCollaboration(getPlanEntitlements(plan, profile.data?.is_monitor === true).canCollaborate);
        setCanExportPublishing(getPlanEntitlements(plan, profile.data?.is_monitor === true).canExportEpub);
      }

      async function loadSharedWorks() {
        const { data, error } = await supabase.from("parari_work_collaborators")
          .select("work_id, role").eq("user_id", userId);
        if (cancelled) return;
        if (error) {
          console.warn("[my/works] collaborator list load failed:", error);
          return;
        }

        const ids = [...new Set((data ?? []).map((row) => String(row.work_id ?? "").trim()).filter(Boolean))];
        if (!ids.length) return;
        const shared = await supabase.from("parari_books").select(workColumns)
          .in("id", ids).order("updated_at", { ascending: false });
        if (cancelled) return;
        if (shared.error) {
          console.warn("[my/works] shared works load failed:", shared.error);
        } else {
          setSharedWorks((shared.data ?? []) as WorkRow[]);
        }
      }

      async function loadSaleStatus() {
        const { data, error } = await supabase.from("commerce_products")
          .select("work_id").eq("owner_user_id", userId).eq("product_type", "work");
        if (cancelled || error) return;
        setRegisteredSaleIds(new Set((data ?? []).flatMap(row => row.work_id ? [row.work_id] : [])));
      }

      await Promise.all([loadOwnedList(), loadCollaborationAccess(), ...(videoOnly?[]:[loadSharedWorks()]), loadSaleStatus()]);
    };

    void loadWorks();

    return () => {
      cancelled = true;
    };
  }, []);

  React.useEffect(() => {
    if (status === "ready" && !loadingRemainingWorks && !listIncomplete && ownerListCache && ownerListCache.userId === currentUserId) {
      ownerListCache = { ...ownerListCache, works:allWorks, categories, categoryLinks };
    }
  }, [status, currentUserId, allWorks, categories, categoryLinks,loadingRemainingWorks,listIncomplete]);

  const onCopyPublicUrl = React.useCallback(async (workId: string) => {
    const url = createPublicUrl(workId);

    try {
      await navigator.clipboard.writeText(url);
      setCopiedWorkId(workId);
      window.setTimeout(() => {
        setCopiedWorkId((current) => (current === workId ? null : current));
      }, 1600);
    } catch {
      window.prompt(t("このURLをコピーしてください","Copy this URL"), url);
    }
  }, []);

    const onChangeVisibility = React.useCallback(
      async (
        work: WorkRow,
        nextVisibility: Visibility,
      ) => {
        if (!currentUserId) {
          window.alert(t("公開設定を変更するにはログインが必要です。","Sign in to change visibility."));
          return;
        }

        const currentVisibility =
          work.visibility === "private" ||
          work.visibility === "unlisted" ||
          work.visibility === "public"
            ? work.visibility
            : "unlisted";

        if (currentVisibility === nextVisibility) {
          return;
        }

        if (nextVisibility === "public") {
          const ok = window.confirm(
            "この作品を一般公開しますか？\n\n一般公開すると、誰でもこの作品を閲覧できるようになります。",
          );

          if (!ok) {
            return;
          }
        }

        setChangingVisibilityWorkId(work.id);

        try {
          const {
            data: { session },
          } = await supabase.auth.getSession();

          const accessToken = session?.access_token;

          if (!accessToken) {
            window.alert(t("ログイン情報を確認できませんでした。","Could not verify your session."));
            return;
          }

          const response = await fetch("/api/works/visibility", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              workId: work.id,
              visibility: nextVisibility,
            }),
          });

          const result = (await response.json().catch(() => null)) as
            | {
                ok?: boolean;
                visibility?: Visibility;
                isPublic?: boolean;
                publishedAt?: string | null;
                message?: string;
              }
            | null;

          if (!response.ok || !result?.ok || !result.visibility) {
            window.alert(
              result?.message ?? t("公開設定を変更できませんでした。","Could not change visibility."),
            );
            return;
          }

          worksMutationRevisionRef.current+=1;
          setWorks((current) =>
            current.map((item) =>
              item.id === work.id
                ? {
                    ...item,
                    visibility: result.visibility ?? nextVisibility,
                    is_public:
                      result.isPublic ?? nextVisibility === "public",
                  }
                : item,
            ),
          );
        } catch (error) {
          console.error("[my/works] visibility update failed:", error);
          window.alert(t("公開設定の変更中にエラーが発生しました。","An error occurred while changing visibility."));
        } finally {
          setChangingVisibilityWorkId(null);
        }
      },
      [currentUserId],
    );
    
  const onDelete = React.useCallback(
    async (workId: string, title: string) => {
      if (!currentUserId) {
        window.alert(t("削除するにはログインが必要です。","Sign in to delete a work."));
        return;
      }

      const ok = window.confirm(
        t(`「${title}」を削除しますか？\n\nこの操作は取り消せません。`,`Delete "${title}"?\n\nThis cannot be undone.`),
      );

      if (!ok) {
        return;
      }

      setDeletingWorkIds((current) =>
        current.includes(workId) ? current : [...current, workId],
      );

      const { error } = await supabase
        .from("parari_books")
        .delete()
        .eq("id", workId)
        .eq("owner", currentUserId);

      if (error) {
        window.alert(t(`削除に失敗しました: ${error.message}`,`Delete failed: ${error.message}`));
        setDeletingWorkIds((current) =>
          current.filter((id) => id !== workId),
        );
        return;
      }

      worksMutationRevisionRef.current+=1;
      deletedWorksDuringLoadRef.current.add(workId);
      setWorks((current) => current.filter((work) => work.id !== workId));
      if(videoOnly)void loadVideoAccess().then(setVideoAccess).catch(()=>setVideoAccess(null));
      setDeletingWorkIds((current) =>
        current.filter((id) => id !== workId),
      );
    },
    [currentUserId],
  );

    const refreshOwnerCollaborators = React.useCallback(async () => {
      const {
        data: { session },
      } = await supabase.auth.getSession();

      const accessToken = session?.access_token;

      if (!accessToken) {
        setOwnerCollaborators([]);
        return;
      }

      try {
        const response = await fetch("/api/collaboration/list", {
          method: "GET",
          headers: {
            Authorization: `Bearer ${accessToken}`,
          },
          cache: "no-store",
        });

        const result = (await response.json().catch(() => null)) as
          | {
              ok?: boolean;
              collaborators?: OwnerCollaborator[];
              message?: string;
            }
          | null;

        if (!response.ok || !result?.ok) {
          console.warn(
            "[my/works] collaborator list failed:",
            result?.message ?? response.status,
          );
          return;
        }

        setOwnerCollaborators(result.collaborators ?? []);
      } catch (error) {
        console.warn(
          "[my/works] collaborator list failed:",
          error,
        );
      }
    }, []);
    
    React.useEffect(() => {
      if (!currentUserId) {
        setOwnerCollaborators([]);
        return;
      }

      void refreshOwnerCollaborators();
    }, [currentUserId, refreshOwnerCollaborators]);

    
    const onAddCollaborator = async (
      workId: string,
      title: string,
    ) => {
      if (!canUseCollaboration || (!collaborationExtension.enabled && !works.some(w=>w.id===workId&&isContributionBook(w.content)))) return;
      const username = window.prompt(
        msg("collaboration.usernamePrompt").replace("{title}",title),
      );

      if (!username?.trim()) {
        return;
      }

      setAddingCollaboratorWorkId(workId);

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const accessToken = session?.access_token;

        if (!accessToken) {
          window.alert(t("ログイン情報を確認できませんでした。","Could not verify your session."));
          return;
        }

        const response = await fetch("/api/collaboration/add", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            workId,
            username: username.trim(),
          }),
        });

        const result = await response.json();

        // ここは追加失敗時
        if (!response.ok || !result?.ok) {
          window.alert(
            result?.message ?? "共同編集者を追加できませんでした。",
          );
          return;
        }

        // ★★★ ここに追加します ★★★
        await refreshOwnerCollaborators();

        // 既に成功メッセージがあるなら、そのまま残します
        window.alert(
          result?.message ?? "共同編集者を追加しました。",
        );
      } catch (error) {
        console.error(
          "[my/works] add collaborator failed:",
          error,
        );

        window.alert(
          "共同編集者の追加中にエラーが発生しました。",
        );
      } finally {
        setAddingCollaboratorWorkId(null);
      }
    };
    
    const onRemoveCollaborator = async (
      workId: string,
      collaborator: OwnerCollaborator,
    ) => {
      const collaboratorLabel =
        collaborator.displayName?.trim() ||
        collaborator.username?.trim() ||
        collaborator.userId;

      const ok = window.confirm(
        `${collaboratorLabel} さんの共同編集を解除しますか？`,
      );

      if (!ok) {
        return;
      }

      const key = `${workId}:${collaborator.userId}`;

      setRemovingCollaboratorKey(key);

      try {
        const {
          data: { session },
        } = await supabase.auth.getSession();

        const accessToken = session?.access_token;

        if (!accessToken) {
          window.alert(t("ログイン情報を確認できませんでした。","Could not verify your session."));
          return;
        }

        const response = await fetch("/api/collaboration/remove", {
          method: "DELETE",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${accessToken}`,
          },
          body: JSON.stringify({
            workId,
            userId: collaborator.userId,
          }),
        });

        const result = (await response.json().catch(() => null)) as
          | {
              ok?: boolean;
              message?: string;
            }
          | null;

        if (!response.ok || !result?.ok) {
          window.alert(
            result?.message ?? "共同編集を解除できませんでした。",
          );
          return;
        }

        await refreshOwnerCollaborators();
      } catch (error) {
        console.error(
          "[my/works] remove collaborator failed:",
          error,
        );

        window.alert("共同編集の解除中にエラーが発生しました。");
      } finally {
        setRemovingCollaboratorKey(null);
      }
    };
    
    const categoryIdsByWork = React.useMemo(() => {
      const map = new Map<string, string[]>();

      for (const link of categoryLinks) {
        const ids = map.get(link.work_id) ?? [];
        ids.push(link.category_id);
        map.set(link.work_id, ids);
      }

      return map;
    }, [categoryLinks]);

    const categoryCounts = React.useMemo(() => {
      const counts = new Map<string, number>();
      const ownedWorkIds = new Set(
        works.map((work) => work.id),
      );

      for (const link of categoryLinks) {
        if (!ownedWorkIds.has(link.work_id)) {
          continue;
        }

        counts.set(
          link.category_id,
          (counts.get(link.category_id) ?? 0) + 1,
        );
      }

      return counts;
    }, [works, categoryLinks]);

    const uncategorizedCount = React.useMemo(
      () =>
        works.filter(
          (work) =>
            (categoryIdsByWork.get(work.id) ?? []).length === 0,
        ).length,
      [works, categoryIdsByWork],
    );

    const filteredWorks = React.useMemo(() => {
      if (activeCategoryId === "all") {
        return works;
      }

      if (activeCategoryId === "uncategorized") {
        return works.filter(
          (work) =>
            (categoryIdsByWork.get(work.id) ?? []).length === 0,
        );
      }

      return works.filter((work) =>
        (categoryIdsByWork.get(work.id) ?? []).includes(
          activeCategoryId,
        ),
      );
    }, [
      works,
      activeCategoryId,
      categoryIdsByWork,
    ]);

    const workById = React.useMemo(
      () =>
        new Map(
          works.map((work) => [work.id, work] as const),
        ),
      [works],
    );

    const referencedBookPageIds = React.useMemo(() => {
      const ids = new Set<string>();

      for (const work of works) {
        if (
          resolveWorkKind(work.content) !== "Book" ||
          !isReferenceBookSsot(
            String(work.content ?? ""),
          )
        ) {
          continue;
        }

        for (const entry of parseBookOutline(
          String(work.content ?? ""),
        )) {
          if (entry.kind === "page") {
            ids.add(entry.id);
          }
        }
      }

      return ids;
    }, [works]);

    const hiddenBookPageIds = React.useMemo(() => {
      const ids = new Set<string>();

      for (const pageId of referencedBookPageIds) {
        const page = workById.get(pageId);

        if (
          !page ||
          resolveWorkKind(page.content) !== "Page"
        ) {
          continue;
        }

        const isBookCopy =
          Boolean(parseOriginPageId(page.content)) ||
          Boolean(parseOriginBookId(page.content));

        if (isBookCopy) {
          ids.add(pageId);
        }
      }

      return ids;
    }, [
      referencedBookPageIds,
      workById,
    ]);

    const allDerivedPageIdsByOrigin = React.useMemo(() => {
      const map = new Map<string, string[]>();

      for (const work of works) {
        if (resolveWorkKind(work.content) !== "Page") {
          continue;
        }

        const originPageId =
          parseOriginPageId(work.content);

        if (!originPageId) {
          continue;
        }

        const current =
          map.get(originPageId) ?? [];

        current.push(work.id);
        map.set(originPageId, current);
      }

      return map;
    }, [works]);

    const bookIdsByRelatedPageId = React.useMemo(() => {
      const map = new Map<string, Set<string>>();

      const addBook = (
        pageId: string,
        bookId: string,
      ) => {
        const current =
          map.get(pageId) ?? new Set<string>();
        current.add(bookId);
        map.set(pageId, current);
      };

      for (const book of works) {
        if (
          resolveWorkKind(book.content) !== "Book" ||
          !isReferenceBookSsot(
            String(book.content ?? ""),
          )
        ) {
          continue;
        }

        for (const entry of parseBookOutline(
          String(book.content ?? ""),
        )) {
          if (entry.kind !== "page") {
            continue;
          }

          let currentPageId: string | null =
            entry.id;
          const visited = new Set<string>();

          while (
            currentPageId &&
            !visited.has(currentPageId)
          ) {
            visited.add(currentPageId);
            addBook(
              currentPageId,
              book.id,
            );

            const currentPage =
              workById.get(currentPageId);

            currentPageId = currentPage
              ? parseOriginPageId(
                  currentPage.content,
                )
              : null;
          }
        }
      }

      return map;
    }, [works, workById]);

    const visibleCategoryCounts = React.useMemo(() => {
      const counts = new Map<string, number>();

      for (const link of categoryLinks) {
        if (hiddenBookPageIds.has(link.work_id)) {
          continue;
        }

        if (!workById.has(link.work_id)) {
          continue;
        }

        counts.set(
          link.category_id,
          (counts.get(link.category_id) ?? 0) + 1,
        );
      }

      return counts;
    }, [
      categoryLinks,
      hiddenBookPageIds,
      workById,
    ]);

    const visibleUncategorizedCount = React.useMemo(
      () =>
        works.filter(
          (work) =>
            !hiddenBookPageIds.has(work.id) &&
            (categoryIdsByWork.get(work.id) ?? []).length === 0,
        ).length,
      [
        works,
        hiddenBookPageIds,
        categoryIdsByWork,
      ],
    );

    const derivedPageIdsByOrigin = React.useMemo(() => {
      const map = new Map<string, string[]>();

      for (const work of works) {
        if (resolveWorkKind(work.content) !== "Page") {
          continue;
        }

        const originPageId = parseOriginPageId(
          work.content,
        );

        if (!originPageId) {
          continue;
        }

        if (hiddenBookPageIds.has(work.id)) {
          continue;
        }

        const current =
          map.get(originPageId) ?? [];

        current.push(work.id);
        map.set(originPageId, current);
      }

      return map;
    }, [works, hiddenBookPageIds]);

    const pageWorks = React.useMemo(
      () =>
        filteredWorks.filter(
          (work) =>
            resolveWorkKind(work.content) === "Page" &&
            !hiddenBookPageIds.has(work.id),
        ),
      [
        filteredWorks,
        hiddenBookPageIds,
      ],
    );

    const bookWorks = React.useMemo(
      () =>
        filteredWorks.filter(
          (work) =>
            resolveWorkKind(work.content) === "Book",
        ),
      [filteredWorks],
    );

    const webWorks = React.useMemo(
      () =>
        filteredWorks.filter(
          (work) =>
            resolveWorkKind(work.content) === "Web",
        ),
      [filteredWorks],
    );

    const worksByKind = React.useMemo(
      () => ({
        All: [...pageWorks, ...bookWorks, ...webWorks],
        Page: pageWorks,
        Book: bookWorks,
        Web: webWorks,
      }),
      [pageWorks, bookWorks, webWorks],
    );

    const visibleWorks = React.useMemo(() => {
      const source = [
        ...worksByKind[activeWorkKind],
      ];

      const sortMode =
        sortModeByKind[activeWorkKind];

      if (sortMode === "title-asc") {
        return source.sort((a, b) =>
          resolveWorkTitle(a).localeCompare(
            resolveWorkTitle(b),
            "ja",
            {
              numeric: true,
              sensitivity: "base",
            },
          ),
        );
      }

      if (sortMode === "updated-desc") {
        return source.sort((a, b) => getUpdatedTime(b) - getUpdatedTime(a));
      }

      return source.sort((a, b) => {
        const aTime = getCreatedTime(a);
        const bTime = getCreatedTime(b);

        return sortMode === "created-asc"
          ? aTime - bTime
          : bTime - aTime;
      });
    }, [
      worksByKind,
      activeWorkKind,
      sortModeByKind,
    ]);

    const onCreateCategory = async (workId?: string) => {
      if (!currentUserId) {
        window.alert(
          t("テーマを作成するにはログインが必要です。","Sign in to create a category."),
        );
        return;
      }

      const input = window.prompt(
        t("新しいテーマ名を入力してください。","Enter a new category name."),
      );

      const name = input?.trim() ?? "";

      if (!name) {
        return;
      }

      if (name.length > 80) {
        window.alert(
          t("テーマ名は80文字以内で入力してください。","Use no more than 80 characters."),
        );
        return;
      }

      const nextSortOrder =
        categories.reduce(
          (max, category) =>
            Math.max(
              max,
              category.sort_order ?? 0,
            ),
          0,
        ) + 10;

      const { data, error } = await supabase
        .from("parari_work_categories")
        .insert({
          owner: currentUserId,
          name,
          sort_order: nextSortOrder,
        })
        .select("id,owner,name,sort_order")
        .single();

      if (error || !data) {
        window.alert(
          error?.code === "23505"
            ? t("同じ名前のテーマがあります。","A category with this name already exists.")
            : `テーマを作成できませんでした: ${
                error?.message ?? "unknown error"
              }`,
        );
        return;
      }

      setCategories((current) =>
        [
          ...current,
          data as WorkCategoryRow,
        ].sort((a, b) => {
          const orderDiff =
            (a.sort_order ?? 0) -
            (b.sort_order ?? 0);

          if (orderDiff !== 0) {
            return orderDiff;
          }

          return a.name.localeCompare(
            b.name,
            "ja",
          );
        }),
      );
      if (workId) await onAddWorkCategory(workId, data.id);
    };

    const onRenameCategory = async (
      category: WorkCategoryRow,
    ) => {
      if (!currentUserId) {
        window.alert(
          t("テーマ名を変更するにはログインが必要です。","Sign in to rename a category."),
        );
        return;
      }

      const input = window.prompt(
        t("テーマ名を変更してください。","Enter the new category name."),
        category.name,
      );

      if (input === null) {
        return;
      }

      const name = input.trim();

      if (!name) {
        window.alert(
          t("テーマ名を入力してください。","Enter a category name."),
        );
        return;
      }

      if (name.length > 80) {
        window.alert(
          t("テーマ名は80文字以内で入力してください。","Use no more than 80 characters."),
        );
        return;
      }

      if (name === category.name) {
        return;
      }

      const duplicateExists = categories.some(
        (item) =>
          item.id !== category.id &&
          item.name.trim().toLocaleLowerCase() ===
            name.toLocaleLowerCase(),
      );

      if (duplicateExists) {
        window.alert(
          t("同じ名前のテーマがあります。","A category with this name already exists."),
        );
        return;
      }

      setRenamingCategoryId(category.id);

      try {
        const {
          data,
          error,
        } = await supabase
          .from("parari_work_categories")
          .update({
            name,
            updated_at: new Date().toISOString(),
          })
          .eq("id", category.id)
          .eq("owner", currentUserId)
          .select("id,owner,name,sort_order")
          .single();

        if (error || !data) {
          console.error(
            "[my/works] rename category failed:",
            error,
          );

          window.alert(
            error?.code === "23505"
              ? t("同じ名前のテーマがあります。","A category with this name already exists.")
              : t("テーマ名を変更できませんでした。","Could not rename the category."),
          );

          return;
        }

        setCategories((current) =>
          current
            .map((item) =>
              item.id === category.id
                ? (data as WorkCategoryRow)
                : item,
            )
            .sort((a, b) => {
              const orderDiff =
                (a.sort_order ?? 0) -
                (b.sort_order ?? 0);

              if (orderDiff !== 0) {
                return orderDiff;
              }

              return a.name.localeCompare(
                b.name,
                "ja",
              );
            }),
        );
      } finally {
        setRenamingCategoryId(null);
      }
    };

    const onAddWorkCategory = async (
      workId: string,
      categoryId: string,
    ) => {
      if (!currentUserId || !categoryId) return;

      const key = `${workId}:${categoryId}`;
      setChangingWorkCategoryKey(key);

      try {
        const { error } = await supabase
          .from("parari_work_category_links")
          .insert({
            work_id: workId,
            category_id: categoryId,
            owner: currentUserId,
          });

        if (error && error.code !== "23505") {
          console.error(
            "[my/works] add category failed:",
            error,
          );
          window.alert(
            t("テーマを設定できませんでした。","Could not assign the category."),
          );
          return;
        }

        setCategoryLinks((current) => {
          const exists = current.some(
            (link) =>
              link.work_id === workId &&
              link.category_id === categoryId,
          );

          if (exists) return current;

          return [
            ...current,
            {
              work_id: workId,
              category_id: categoryId,
              owner: currentUserId,
            },
          ];
        });

      } finally {
        setChangingWorkCategoryKey(null);
      }
    };

    const onRemoveWorkCategory = async (
      workId: string,
      categoryId: string,
    ) => {
      if (!currentUserId) return;

      const key = `${workId}:${categoryId}`;
      setChangingWorkCategoryKey(key);

      try {
        const { error } = await supabase
          .from("parari_work_category_links")
          .delete()
          .eq("owner", currentUserId)
          .eq("work_id", workId)
          .eq("category_id", categoryId);

        if (error) {
          console.error(
            "[my/works] remove category failed:",
            error,
          );
          window.alert(
            t("テーマを外せませんでした。","Could not remove the category."),
          );
          return;
        }

        setCategoryLinks((current) =>
          current.filter(
            (link) =>
              !(
                link.work_id === workId &&
                link.category_id === categoryId
              ),
          ),
        );
      } finally {
        setChangingWorkCategoryKey(null);
      }
    };

    return (
      <main className="min-h-screen bg-neutral-100">
        <div className="mx-auto w-full max-w-[768px] px-4 py-6 sm:px-6 sm:py-8">
          {/* HEADER */}
          {videoOnly&&(studioLoading||!studioEnabled)?<VideoHeader/>:<MyAreaHeader title={videoOnly?"My LOCAL":t("作品","My WORKS")} area="studio" navigation={<ManagementTabs active={videoOnly?"video":"works"} embedded />} />}

          {/* WORKS CONTENT */}
          <div className="mt-6 w-full">
            <section className="mb-5 rounded-3xl bg-white p-5 shadow-sm">
              <div className="text-xs font-bold tracking-[0.18em] text-neutral-400">
                {videoOnly?"MY LOCAL":"MY WORKS"}
              </div>
              <div className="mt-2 flex items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h2 className="text-xl font-bold text-neutral-950">{videoOnly?msg("works.localTitle"):t("自分の作品","My WORKS")}</h2>
                  <StatusBadge
                    status={status}
                    count={works.length - hiddenBookPageIds.size + sharedWorks.length}
                    loadingMore={loadingRemainingWorks||listIncomplete}
                  />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  {videoOnly?(studioEnabled&&!studioLoading?<a href="/my/works" className="rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-50">My WORKS</a>:null):<Link href="/my/images" className="rounded-full border border-neutral-200 bg-white px-4 py-2 text-xs font-bold text-neutral-700 hover:bg-neutral-50">{t("マイ画像","My images")}</Link>}
                  <Link
                    href={videoOnly?"/my/video-mixer/new":"/editor/new"}
                    className={`inline-flex rounded-full px-4 py-2 text-xs font-bold transition ${WORKSPACE_PALETTE.studio.button}`}
                  >
                    {msg("works.new")}
                  </Link>
                </div>
              </div>
              <p className="mt-2 text-sm leading-7 text-neutral-500">
                {videoOnly?msg("works.localDescription"):t("作品を編集したり、表示確認用のURLをコピーしたりできます。","Edit your works or copy their viewing URLs.")}
              </p>

            {videoOnly&&videoAccess&&<div className="mt-3 rounded-xl border border-neutral-200 bg-neutral-50 px-3 py-2 text-sm"><span className="font-semibold">{videoAccess.kind==="free"?msg("works.free"):videoAccess.kind==="video_monitor"?"VIDEO MIXER Monitor":videoAccess.kind==="monitor"?"Monitor":"PLUS / Paid"}</span>{videoAccess.limit!==null&&<span className="ml-2 text-neutral-600">VIDEO MIXER {videoAccess.count} / {videoAccess.limit}</span>}{videoAccess.kind==="free"&&<Link href={"/video-mixer?lang="+locale} className="ml-3 font-bold underline">{msg("local.viewPlan")}</Link>}</div>}
            {videoOnly&&<div className="mt-3 flex flex-wrap items-center gap-3 text-xs"><a href="/my/video-mixer?offline=1" className="font-semibold underline underline-offset-4">{msg("local.offline")}</a>{!studioEnabled&&<Link href="/my/video-mixer/settings" className="font-semibold underline">{msg("common.settings")}</Link>}</div>}
            {status === "ready" ? (
              <div className="mt-4 border-t border-neutral-100 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex min-w-0 flex-wrap gap-2">
                    <details name="my-works-filter" className="relative min-w-0">
                      <summary className={WORK_FILTER_BUTTON}>
                        <span className="truncate">{msg("works.category")}{
                          activeCategoryId === "uncategorized"
                            ? msg("works.uncategorized")
                            : categories.find((category) => category.id === activeCategoryId)?.name ?? msg("works.all")
                        }</span>
                        <span aria-hidden="true">▾</span>
                      </summary>
                      <div className={WORK_FILTER_DROPDOWN}>
                        {[
                          { id: "all", name: msg("works.all"), count: works.length - hiddenBookPageIds.size },
                          { id: "uncategorized", name: msg("works.uncategorized"), count: visibleUncategorizedCount },
                          ...categories.map((category) => ({
                            id: category.id,
                            name: category.name,
                            count: visibleCategoryCounts.get(category.id) ?? 0,
                          })),
                        ].map(({ id, name, count }) => (
                          <button
                            key={id}
                            type="button"
                            aria-pressed={activeCategoryId === id}
                            className={WORK_FILTER_ITEM}
                            onClick={(event) => {
                              setActiveCategoryId(id);
                              event.currentTarget.closest("details")?.removeAttribute("open");
                            }}
                          >
                            <span className="break-words">{name}</span>
                            <span className="shrink-0 text-neutral-500">{count}</span>
                          </button>
                        ))}
                        <div className="mt-1 border-t border-neutral-100 pt-1">
                          <button
                            type="button"
                            className={WORK_FILTER_ITEM}
                            onClick={(event) => {
                              event.currentTarget.closest("details")?.removeAttribute("open");
                              void onCreateCategory();
                            }}
                          >
                            {msg("works.addCategory")}
                          </button>
                          {categories.length > 0 ? (
                            <button
                              type="button"
                              aria-expanded={categoryManagementOpen}
                              className={WORK_FILTER_ITEM}
                              onClick={(event) => {
                                event.currentTarget.closest("details")?.removeAttribute("open");
                                setCategoryManagementOpen((current) => !current);
                              }}
                            >
                              {categoryManagementOpen ? msg("works.closeCategories") : msg("works.manageCategories")}
                            </button>
                          ) : null}
                        </div>
                      </div>
                    </details>

                    <details name="my-works-filter" className="relative">
                      <summary className={WORK_FILTER_BUTTON}>
                        {msg("works.type")}{activeWorkKind === "All" ? msg("works.all") : activeWorkKind.toUpperCase()}
                        <span aria-hidden="true">▾</span>
                      </summary>
                      <div className={WORK_FILTER_DROPDOWN}>
                        {(videoOnly?WORK_TABS.filter(kind=>kind==="All"||kind==="Page"):WORK_TABS).map((kind) => (
                          <button
                            key={kind}
                            type="button"
                            aria-pressed={activeWorkKind === kind}
                            className={WORK_FILTER_ITEM}
                            onClick={(event) => {
                              setActiveWorkKind(kind);
                              event.currentTarget.closest("details")?.removeAttribute("open");
                              if (!currentUserId) return;
                              try {
                                window.localStorage.setItem(listTabKey(currentUserId), kind);
                              } catch {
                                // The selection still applies to this visit.
                              }
                            }}
                          >
                            <span>{kind === "All" ? msg("works.all") : kind.toUpperCase()}</span>
                            <span className="text-neutral-500">{worksByKind[kind].length}</span>
                          </button>
                        ))}
                      </div>
                    </details>
                  </div>

                  {works.length > 0 ? (
                    <select
                      aria-label={msg("works.sort")}
                      value={
                        sortModeByKind[activeWorkKind]
                      }
                      onChange={(event) => {
                        const nextMode =
                          event.target.value as WorkSortMode;

                        setSortModeByKind((current) => ({
                          ...current,
                          [activeWorkKind]: nextMode,
                        }));
                      }}
                      className="rounded-xl border border-neutral-200 bg-white px-3 py-2 text-xs font-bold text-neutral-600 outline-none"
                    >
                      <option value="updated-desc">{msg("works.updated")}</option>
                      <option value="created-desc">
                        {msg("works.newest")}
                      </option>
                      <option value="created-asc">
                        {msg("works.oldest")}
                      </option>
                      <option value="title-asc">
                        {msg("works.titleSort")}
                      </option>
                    </select>
                  ) : null}
                </div>

                {categoryManagementOpen &&
                categories.length > 0 ? (
                  <div className="mt-3 rounded-2xl border border-neutral-200 bg-neutral-50 p-3">
                    <div className="mb-2 text-[11px] font-bold text-neutral-500">
                      {msg("works.manageCategories")}
                    </div>

                    <div className="space-y-2">
                      {categories.map((category) => (
                        <div
                          key={category.id}
                          className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-neutral-200"
                        >
                          <div className="min-w-0 truncate text-xs font-bold text-neutral-700">
                            {category.name}
                          </div>

                          <button
                            type="button"
                            disabled={
                              renamingCategoryId ===
                              category.id
                            }
                            onClick={() =>
                              void onRenameCategory(
                                category,
                              )
                            }
                            className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold text-neutral-600 ring-1 ring-neutral-200 transition hover:bg-neutral-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {renamingCategoryId ===
                            category.id
                              ? t("変更中...","Renaming…")
                              : t("名前を変更","Rename")}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}

            {message ? (
              <div
                className={[
                  "mt-4 rounded-2xl px-4 py-3 text-sm leading-6",
                  status === "error" || status === "login-required"
                    ? "bg-red-50 text-red-700"
                    : "bg-neutral-100 text-neutral-600",
                ].join(" ")}
              >
                {message}
              </div>
            ) : null}
          </section>

          {videoOnly&&status==="login-required"&&<a href={"/login?returnTo=%2Fmy%2Fvideo-mixer&lang="+locale} className="mb-4 block rounded-full bg-neutral-900 px-5 py-3 text-center text-sm font-bold text-white">{msg("common.signIn")}</a>}
          {status === "loading" ? (
            <div className="rounded-3xl bg-white p-6 text-sm text-neutral-500 shadow-sm">
              {msg("works.loading")}
            </div>
          ) : null}
          {loadingRemainingWorks ? <p className="mb-3 text-center text-xs text-neutral-400" role="status">{t("新しい順の作品を表示しました。残りを読み込んでいます…","Showing recent works. Loading the rest…")}</p> : null}

          {status === "ready" &&
          works.length === 0 &&
          sharedWorks.length === 0 ? (
            <div className="rounded-3xl bg-white p-8 text-center shadow-sm">
              <div className="text-lg font-bold text-neutral-900">
                {msg("works.empty")}
              </div>
              <p className="mt-2 text-sm leading-7 text-neutral-500">
                {msg("works.emptyHint")}
              </p>
            </div>
          ) : null}

          {status === "ready" &&
          works.length > 0 &&
          visibleWorks.length === 0 && !loadingRemainingWorks && !listIncomplete ? (
            <div className="rounded-3xl bg-white p-8 text-center text-sm text-neutral-400 shadow-sm">
              {msg("works.noMatch")}
            </div>
          ) : null}

          {status === "ready" && works.length > 0 && visibleWorks.length > 0 ? (
            <div className="grid gap-3">
              {visibleWorks.map((work) => {
                  
                  const workCollaborators = ownerCollaborators.filter(
                    (collaborator) => collaborator.workId === work.id,
                  );

                  const showCollaborationButton =
                    (canUseCollaboration && collaborationExtension.enabled) || isContributionBook(work.content) || workCollaborators.length > 0;

                  const activeDetails = openWorkDetails?.workId === work.id
                    ? openWorkDetails.section
                    : null;
                  const isCollaborationOpen = activeDetails === "collaboration";
                  
                const title = resolveWorkTitle(work);
                const kind = resolveWorkKind(work.content);
                const originPageId =
                  kind === "Page"
                    ? parseOriginPageId(work.content)
                    : null;
                const originWork =
                  originPageId
                    ? workById.get(originPageId) ?? null
                    : null;
                const bookOutline =
                  kind === "Book" &&
                  isReferenceBookSsot(
                    String(work.content ?? ""),
                  )
                    ? parseBookOutline(
                        String(work.content ?? ""),
                      )
                    : [];

                const bookPageCount =
                  bookOutline.filter(
                    (entry) => entry.kind === "page",
                  ).length;

                const isDeleting = deletingWorkIds.includes(work.id);
                const publicHref = `/p/${work.id}`;
                const workCategoryIds =
                  categoryIdsByWork.get(work.id) ?? [];

                const workCategories =
                  categories.filter((category) =>
                    workCategoryIds.includes(
                      category.id,
                    ),
                  );

                const availableCategories =
                  categories.filter(
                    (category) =>
                      !workCategoryIds.includes(
                        category.id,
                      ),
                  );

                const isDetailOpen = activeDetails === "page";

                const relatedBooks =
                  kind === "Page"
                    ? Array.from(
                        bookIdsByRelatedPageId.get(
                          work.id,
                        ) ?? [],
                      )
                        .map((id) =>
                          workById.get(id),
                        )
                        .filter(
                          (item): item is WorkRow =>
                            Boolean(item),
                        )
                    : [];

                const allDerivedWorks =
                  kind === "Page"
                    ? (
                        allDerivedPageIdsByOrigin.get(
                          work.id,
                        ) ?? []
                      )
                        .map((id) =>
                          workById.get(id),
                        )
                        .filter(
                          (item): item is WorkRow =>
                            Boolean(item),
                        )
                    : [];


                const videoWork=isVideoPage(work.content);
                const localMixer=hasLocalVideoMixer(work.content);
                const localDraft=localMixer&&currentUserId?readVideoDraft(currentUserId,work.id):null;
                const readOnlyMixer=!!(localMixer&&videoAccess?.kind==="free"&&videoAccess.editableWorkId!==work.id);
                const pendingDraft=!!localDraft&&(localDraft.content!==work.content||localDraft.title!==work.title);
                const contributionBook=isContributionBook(work.content);
                const exchangeDiary=readDiaryMode(work.content)==="exchange";
                const personalDiary=readDiaryMode(work.content)==="personal";
                const contributionHref=`/collaboration/book/${encodeURIComponent(work.id)}`;
                const editHref = (contributionBook||exchangeDiary)?contributionHref:pendingDraft?`/my/video-mixer?offline=1&work=${encodeURIComponent(work.id)}`:videoOnly?`/my/video-mixer/edit/${encodeURIComponent(work.id)}`:isReferenceBookSsot(work.content ?? "")
                  ? `/editor/book/${work.id}`
                  : isLegacyBookSsot(work.content ?? "")
                    ? `/editor-v2/${encodeURIComponent(work.id)}`
                    : `/writing/${work.id}${kind === "Web" || videoWork ? "?mode=editing" : ""}${videoOnly?"&from=video":""}`;
                // The final PAGE follows the same convention as “次号を書く”.
                const lastIssue = !videoOnly && !contributionBook && readBookPurpose(work.content).mode==="newsletter"
                  ? bookOutline.slice().reverse().find(e=>e.kind==="page") : undefined;
                const resumeIssue = lastIssue && issueParent(workById.get(lastIssue.id)?.content??"")===work.id
                  ? writingHref(lastIssue.id) : null;
                const detailItem = "block w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-neutral-700 hover:bg-neutral-100 disabled:opacity-50";

                return (
                  <article
                    key={work.id}
                    className="rounded-3xl bg-white p-4 shadow-sm sm:p-5"
                  >
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-bold text-neutral-600">
                          {kind.toUpperCase()}
                        </span>
                        {videoWork&&<span className="rounded-full bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-emerald-800">{videoPageTool(work.content)}</span>}{localMixer&&currentUserId&&<VideoStorageStatus ownerId={currentUserId} workId={work.id}/>}{readOnlyMixer&&<span className="text-[11px] text-neutral-500">{msg("works.readOnly")}</span>}{pendingDraft&&<span className="text-[11px] text-amber-800">{msg("works.localDraft")}</span>}
                        <select
                          value={
                            work.visibility === "private" ||
                            work.visibility === "unlisted" ||
                            work.visibility === "public"
                              ? work.visibility
                              : "unlisted"
                          }
                          onChange={(event) =>
                            void onChangeVisibility(
                              work,
                              event.target.value as Visibility,
                            )
                          }
                          disabled={changingVisibilityWorkId === work.id || localMixer || contributionBook}
                          className="rounded-full border-0 bg-neutral-100 px-2.5 py-1 text-[11px] font-bold text-neutral-500 outline-none disabled:cursor-not-allowed disabled:opacity-50"
                          aria-label={t(`${title}の公開設定`,`Visibility for ${title}`)}
                        >
                          <option value="private">{msg("works.private")}</option>
                          <option value="unlisted">{msg("works.unlisted")}</option>
                          <option value="public">{msg("works.public")}</option>
                        </select>
                      </div>

                      <div className="relative flex shrink-0 flex-wrap justify-end gap-1.5">
                        <div
                          onKeyDown={(event) => {
                            if (event.key === "Escape" && activeDetails === "category") {
                              setOpenWorkDetails(null);
                              event.currentTarget.querySelector("button")?.focus();
                            }
                          }}
                        >
                          <button
                            type="button"
                            aria-label={t(`${title}のテーマ（${workCategories.length}件）`,`Categories for ${title} (${workCategories.length})`)}
                            aria-expanded={activeDetails === "category"}
                            aria-controls={activeDetails === "category" ? `work-themes-${work.id}` : undefined}
                            onClick={() => setOpenWorkDetails(activeDetails === "category" ? null : { workId: work.id, section: "category" })}
                            className="whitespace-nowrap rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50"
                          >
                            {msg("works.categories")}{workCategories.length > 0 ? ` ${workCategories.length}` : ""} {activeDetails === "category" ? "▴" : "▾"}
                          </button>
                          {activeDetails === "category" ? (
                            <section aria-label={msg("works.categories")} id={`work-themes-${work.id}`} className="absolute right-0 z-20 mt-1 max-h-72 w-64 max-w-[calc(100vw-3rem)] space-y-3 overflow-y-auto rounded-xl border border-neutral-200 bg-white p-3 shadow-lg">
                              <h3 className="text-xs font-bold text-neutral-700">{msg("works.categories")}</h3>
                              {workCategories.length === 0 ? (
                                <p className="text-xs text-neutral-500">{msg("works.noCategories")}</p>
                              ) : null}
                              <div className="flex flex-wrap gap-2">
                                {workCategories.map((category) => (
                                  <button
                                    key={category.id}
                                    type="button"
                                    disabled={changingWorkCategoryKey === `${work.id}:${category.id}`}
                                    onClick={() => void onRemoveWorkCategory(work.id, category.id)}
                                    aria-label={t(`${category.name}をテーマから外す`,`Remove ${category.name} from categories`)}
                                    className="rounded-full bg-violet-50 px-2.5 py-1 text-xs font-bold text-violet-700 hover:bg-violet-100 disabled:opacity-40"
                                  >
                                    {category.name} ×
                                  </button>
                                ))}
                              </div>
                              {availableCategories.length > 0 ? (
                                <select
                                  aria-label={msg("works.addCategoryLabel")}
                                  value=""
                                  disabled={changingWorkCategoryKey !== null}
                                  onChange={(event) => {
                                    if (event.target.value) void onAddWorkCategory(work.id, event.target.value);
                                  }}
                                  className="max-w-full rounded-lg border border-neutral-200 bg-white px-3 py-2 text-xs text-neutral-700"
                                >
                                  <option value="">{msg("works.chooseCategory")}</option>
                                  {availableCategories.map((category) => (
                                    <option key={category.id} value={category.id}>{category.name}</option>
                                  ))}
                                </select>
                              ) : null}
                              <button
                                type="button"
                                disabled={changingWorkCategoryKey !== null}
                                onClick={() => void onCreateCategory(work.id)}
                                className="block rounded-lg border border-neutral-200 px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50 disabled:opacity-50"
                              >
                                {t("＋ 新しいテーマを作って付ける","+ Create and assign a category")}
                              </button>
                            </section>
                          ) : null}
                        </div>
                      <div className="relative shrink-0">
                        <button
                          type="button"
                          aria-label={t(`${title}の詳細`,`Details for ${title}`)}
                          aria-expanded={activeDetails !== null && activeDetails !== "category"}
                          onClick={() => {
                            setExportMessages((current) => ({ ...current, [work.id]: "" }));
                            setOpenWorkDetails(activeDetails && activeDetails !== "category" ? null : { workId: work.id, section: "menu" });
                          }}
                          className="rounded-full border border-neutral-200 px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50"
                        >
                          {activeDetails && activeDetails !== "category" ? msg("works.closeDetails") : msg("works.details")}
                        </button>
                        {activeDetails === "menu" ? (
                        <div className="absolute right-0 z-20 mt-1 w-48 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg">
                          {!localMixer&&<button type="button" className={detailItem} onClick={() => void onCopyPublicUrl(work.id)}>
                            {copiedWorkId === work.id ? msg("works.urlCopied") : msg("works.copyURL")}
                          </button>}
                          {!videoOnly&&showCollaborationButton&&!localMixer ? (
                            <button
                              type="button"
                              className={detailItem}
                              onClick={() => setOpenWorkDetails({ workId: work.id, section: "collaboration" })}
                            >
                              {msg("collaboration.manage")}
                            </button>
                          ) : null}
                          {!videoOnly&&kind === "Page"&&!localMixer&&canExportPublishing&&readPanelSet(work.content??"")==="newsletter" ? <Link href={`/my/email-preview?workId=${encodeURIComponent(work.id)}`} target="_blank" rel="noopener noreferrer" prefetch={false} className={detailItem}>{newsletterCopy[locale][8]}</Link> : null}
                          {!videoOnly&&kind !== "Web" && !localMixer ? (
                            <button type="button" className={detailItem}
                              onClick={() => setOpenWorkDetails({ workId: work.id, section: "export" })}>
                              {t("出版する（EPUB3・PDF・HTMLメール）","Publish (EPUB3 / PDF / HTML email)")}
                            </button>
                          ) : null}
                          {!videoOnly&&kind !== "Web" && !localMixer ? (
                            <Link
                              href={`/my/sales?workId=${encodeURIComponent(work.id)}#work-sale-form`}
                              className={detailItem}
                              prefetch={false}
                            >
                              {registeredSaleIds?.has(work.id)
                                ? t("販売設定を開く","Open sales settings")
                                : registeredSaleIds ? t("販売する","Sell") : t("販売設定","Sales settings")}
                            </Link>
                          ) : null}
                          {!videoOnly&&kind === "Page" ? (
                            <button
                              type="button"
                              className={detailItem}
                              onClick={() => setOpenWorkDetails({ workId: work.id, section: "page" })}
                            >
                              {t("PAGE詳細","PAGE details")}
                            </button>
                          ) : null}
                          <div className="mt-1 border-t border-neutral-100 pt-1">
                            <button
                              type="button"
                              onClick={() => void onDelete(work.id, title)}
                              disabled={isDeleting}
                              className="block w-full rounded-lg px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                            >
                              {isDeleting ? msg("works.deleting") : msg("works.delete")}
                            </button>
                          </div>
                        </div>
                        ) : null}
                      </div>
                      </div>
                    </div>

                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <h2 className="break-words text-base font-bold text-neutral-950">{title}</h2>
                        <div className="mt-1 text-xs text-neutral-400">{msg("works.updatedLabel")}{formatDate(work.updated_at)}</div>
                      </div>
                      <div className={resumeIssue?"flex flex-wrap justify-end gap-2":"flex shrink-0 gap-2"}>
                        {resumeIssue && <Link href={resumeIssue} className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${WORKSPACE_PALETTE.studio.button}`}>{locale==="ja"?"続きを書く":"Continue writing"}</Link>}
                        <Link href={editHref} className={`rounded-full px-3 py-1.5 text-xs font-bold transition ${WORKSPACE_PALETTE.studio.button}`}>{resumeIssue?(locale==="ja"?"発行・誌の管理":"Manage"):contributionBook||exchangeDiary?msg("diary.exchangeName"):personalDiary?msg("diary.name"):msg("works.edit")}</Link>
                        {localMixer?<Link href={"/my/video-mixer?view="+encodeURIComponent(work.id)} className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${WORKSPACE_PALETTE.library.quietButton}`}>{msg("works.view")}</Link>:<Link href={publicHref} target="_blank" rel="noreferrer" className={`rounded-full border px-3 py-1.5 text-xs font-bold transition ${WORKSPACE_PALETTE.library.quietButton}`}>{msg("works.view")}</Link>}
                      </div>
                    </div>

                    {activeDetails && activeDetails !== "category" && exportMessages[work.id] ? (
                      <p role="status" className="mt-3 whitespace-pre-wrap rounded-xl bg-violet-50 p-3 text-xs text-violet-900">{exportMessages[work.id]}</p>
                    ) : null}

                    {activeDetails === "export" && kind !== "Web" ? (
                      <section className="mt-3 rounded-2xl border border-neutral-200 bg-white p-4">
                        <h3 className="text-sm font-bold text-neutral-900">出版する</h3>
                        <p className="mt-1 text-xs text-neutral-600">保存済みの作品を出力します。EPUB3・PDF・HTMLメールは同じ書き出し権限です。</p>
                        {canExportPublishing ? (
                        <div className="mt-3 flex flex-wrap gap-2">
                          <EpubExportButton
                            workId={work.id} title={title} label="EPUB3で書き出す"
                            getBlockedReason={() => ""}
                            onMessage={(message) => setExportMessages((current) => ({ ...current, [work.id]: message }))}
                          />
                          <Link
                            href={`/my/pdf-print?workId=${encodeURIComponent(work.id)}`}
                            target="_blank" rel="noopener noreferrer" prefetch={false}
                            className="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50">
                            PDFで保存する
                          </Link>
                          {kind === "Page" ? <Link href={`/my/email-preview?workId=${encodeURIComponent(work.id)}`} target="_blank" rel="noopener noreferrer" prefetch={false} className="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-700 hover:bg-neutral-50">HTMLメール</Link> : null}
                        </div>
                        ) : (
                          <p className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-6 text-amber-900">
                            EPUB3・PDFの書き出しは有料会員向け機能です。
                            <Link href="/billing" className="ml-2 font-bold underline">プランを確認する</Link>
                          </p>
                        )}
                        <p className="mt-2 text-xs leading-6 text-amber-800">
                          PDFはA4縦・横書きのみ。日本語のルビ・縦書きには対応していません。
                          PDFを選ぶと印刷用画面が開き、ブラウザの「PDFとして保存」で出力できます。
                        </p>
                        {kind === "Book" ? (
                          <button type="button" className="mt-2 text-xs font-semibold text-blue-700 underline"
                            onClick={() => setOpenWorkDetails({ workId: work.id, section: "kindle" })}>
                            Kindle出版の準備を見る
                          </button>
                        ) : null}
                      </section>
                    ) : null}

                    {kind === "Book" && activeDetails === "kindle" ? (
                      <KindlePublishingGuide
                        workId={work.id}
                        title={title}
                        content={work.content ?? ""}
                        editHref={editHref}
                        viewHref={publicHref}
                      />
                    ) : null}

                    {kind === "Page" && isDetailOpen ? (
                      <div className="mt-3 rounded-2xl bg-amber-50/70 p-4 ring-1 ring-amber-100">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="text-[10px] font-bold tracking-[0.14em] text-amber-700/70">
                              PAGE DETAILS
                            </div>
                            <div className="mt-1 text-sm font-bold text-neutral-900">
                              {t("PAGE詳細","PAGE details")}
                            </div>
                          </div>

                          <span className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-neutral-500 ring-1 ring-amber-100">
                            {originPageId
                              ? "派生PAGE"
                              : "起点PAGE"}
                          </span>
                        </div>

                        <dl className="mt-4 grid gap-3 text-xs">
                          <div className="grid gap-1 sm:grid-cols-[96px_1fr] sm:items-start">
                            <dt className="font-bold text-neutral-400">
                              元PAGE
                            </dt>
                            <dd className="min-w-0 text-neutral-700">
                              {originPageId ? (
                                originWork ? (
                                  <Link
                                    href={`/writing/${originWork.id}?mode=editing`}
                                    className="font-bold text-neutral-900 hover:underline"
                                  >
                                    {resolveWorkTitle(
                                      originWork,
                                    )}
                                  </Link>
                                ) : (
                                  <span className="text-neutral-400">
                                    元PAGEが見つかりません
                                  </span>
                                )
                              ) : (
                                <span>このPAGEが起点です</span>
                              )}
                            </dd>
                          </div>

                          <div className="grid gap-1 sm:grid-cols-[96px_1fr] sm:items-start">
                            <dt className="font-bold text-neutral-400">
                              使用中のBOOK
                            </dt>
                            <dd className="min-w-0">
                              {relatedBooks.length > 0 ? (
                                <div className="flex flex-wrap gap-1.5">
                                  {relatedBooks.map(
                                    (relatedBook) => (
                                      <Link
                                        key={
                                          relatedBook.id
                                        }
                                        href={`/editor/book/${relatedBook.id}`}
                                        className="rounded-full bg-white px-2.5 py-1 text-[10px] font-bold text-blue-700 ring-1 ring-blue-100 transition hover:bg-blue-50"
                                      >
                                        {resolveWorkTitle(
                                          relatedBook,
                                        )}
                                      </Link>
                                    ),
                                  )}
                                </div>
                              ) : (
                                <span className="text-neutral-400">
                                  まだBOOKでは使用されていません
                                </span>
                              )}
                            </dd>
                          </div>

                          <div className="grid gap-1 sm:grid-cols-[96px_1fr] sm:items-start">
                            <dt className="font-bold text-neutral-400">
                              派生先
                            </dt>
                            <dd className="min-w-0">
                              {allDerivedWorks.length > 0 ? (
                                <div className="space-y-1.5">
                                  {allDerivedWorks.map(
                                    (derived) => {
                                      const internal =
                                        hiddenBookPageIds.has(
                                          derived.id,
                                        );

                                      return (
                                        <div
                                          key={
                                            derived.id
                                          }
                                          className="flex flex-wrap items-center gap-2"
                                        >
                                          <Link
                                            href={`/writing/${derived.id}?mode=editing`}
                                            className="font-bold text-neutral-800 hover:underline"
                                          >
                                            {resolveWorkTitle(
                                              derived,
                                            )}
                                          </Link>
                                          {internal ? (
                                            <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[9px] font-bold text-blue-600">
                                              BOOK内
                                            </span>
                                          ) : null}
                                        </div>
                                      );
                                    },
                                  )}
                                </div>
                              ) : (
                                <span className="text-neutral-400">
                                  派生PAGEはありません
                                </span>
                              )}
                            </dd>
                          </div>

                          <div className="grid gap-1 sm:grid-cols-[96px_1fr] sm:items-start">
                            <dt className="font-bold text-neutral-400">
                              作成
                            </dt>
                            <dd className="text-neutral-700">
                              {formatDateTime(
                                work.created_at,
                              )}
                            </dd>
                          </div>

                          <div className="grid gap-1 sm:grid-cols-[96px_1fr] sm:items-start">
                            <dt className="font-bold text-neutral-400">
                              更新
                            </dt>
                            <dd className="text-neutral-700">
                              {formatDateTime(
                                work.updated_at,
                              )}
                            </dd>
                          </div>

                          <div className="grid gap-1 sm:grid-cols-[96px_1fr] sm:items-start">
                            <dt className="font-bold text-neutral-400">
                              PAGE ID
                            </dt>
                            <dd className="break-all font-mono text-[10px] text-neutral-500">
                              {work.id}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    ) : null}

                    {kind === "Book" ? (
                      <div className="mt-3 rounded-2xl bg-blue-50/70 px-3 py-2.5 ring-1 ring-blue-100">
                        <div className="flex items-center justify-between gap-3">
                          <div className="text-[10px] font-bold tracking-[0.14em] text-blue-700/70">
                            BOOK ASSEMBLY
                          </div>
                          <span className="text-[10px] font-bold text-blue-700">
                            {isReferenceBookSsot(
                              String(work.content ?? ""),
                            )
                              ? `${bookPageCount} PAGE`
                              : "従来形式"}
                          </span>
                        </div>

                        {isReferenceBookSsot(
                          String(work.content ?? ""),
                        ) ? (
                          bookOutline.length > 0 ? (
                            <div className="mt-2 space-y-1.5">
                              {bookOutline.map((entry, outlineIndex) =>
                                entry.kind === "chapter" ? (
                                  <div
                                    key={`chapter-${entry.id}-${outlineIndex}`}
                                    className="text-[10px] font-bold text-violet-700"
                                  >
                                    章扉 · {entry.title}
                                  </div>
                                ) : (
                                  <div
                                    key={`page-${entry.id}-${outlineIndex}`}
                                    className="flex min-w-0 items-center gap-2 text-[11px]"
                                  >
                                    <span className="w-5 shrink-0 text-right font-bold text-neutral-300">
                                      {bookOutline
                                        .slice(0, outlineIndex + 1)
                                        .filter(
                                          (candidate) =>
                                            candidate.kind === "page",
                                        ).length}
                                    </span>
                                    {workById.get(entry.id) ? (
                                      <Link
                                        href={`/writing/${entry.id}?mode=editing`}
                                        className="truncate font-bold text-neutral-700 hover:underline"
                                      >
                                        {resolveWorkTitle(
                                          workById.get(entry.id) as WorkRow,
                                        )}
                                      </Link>
                                    ) : (
                                      <span className="truncate text-neutral-400">
                                        PAGEが見つかりません
                                      </span>
                                    )}
                                  </div>
                                ),
                              )}
                            </div>
                          ) : (
                            <div className="mt-2 text-[11px] text-neutral-400">
                              まだPAGEが組み込まれていません。
                            </div>
                          )
                        ) : (
                          <div className="mt-2 text-[11px] leading-5 text-neutral-500">
                            従来形式：BOOK内部にPAGEを保持しています。
                          </div>
                        )}
                      </div>
                    ) : null}
                        
                        {isCollaborationOpen ? (
                          <div className="mt-4 rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                            <div className="flex items-center justify-between gap-3">
                              <div>
                                <div className="text-sm font-bold text-neutral-900">
                                  {msg("collaboration.manage")}
                                </div>

                                <div className="mt-1 text-xs text-neutral-500">
                                  {contributionBook ? msg("collaboration.contributionDescription") : isReferenceBookSsot(work.content ?? "") ? msg("collaboration.referenceBookPending") : msg("collaboration.manageDescription")}
                                </div>
                              </div>

                              <span className="rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-neutral-500 ring-1 ring-neutral-200">
                                {workCollaborators.length}人
                              </span>
                            </div>

                            {workCollaborators.length > 0 ? (
                              <div className="mt-3 space-y-2">
                                {workCollaborators.map((collaborator) => {
                                  const key = `${work.id}:${collaborator.userId}`;
                                  const isRemoving =
                                    removingCollaboratorKey === key;

                                  const name =
                                    collaborator.displayName?.trim() ||
                                    collaborator.username?.trim() ||
                                    collaborator.userId;

                                  return (
                                    <div
                                      key={collaborator.userId}
                                      className="flex items-center justify-between gap-3 rounded-xl bg-white px-3 py-2 ring-1 ring-neutral-200"
                                    >
                                      <div className="min-w-0">
                                        <div className="truncate text-sm font-bold text-neutral-800">
                                          {name}
                                        </div>

                                        <div className="mt-0.5 flex items-center gap-2 text-[11px] text-neutral-400">
                                          {collaborator.username ? (
                                            <span>@{collaborator.username}</span>
                                          ) : null}

                                          <span>Editor</span>
                                        </div>
                                      </div>

                                      <button
                                        type="button"
                                        disabled={isRemoving}
                                        onClick={() =>
                                          void onRemoveCollaborator(
                                            work.id,
                                            collaborator,
                                          )
                                        }
                                        className="shrink-0 rounded-full px-3 py-1.5 text-[11px] font-bold text-red-600 ring-1 ring-red-200 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                                      >
                                        {isRemoving ? msg("collaboration.removing") : msg("collaboration.remove")}
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <div className="mt-3 rounded-xl bg-white px-3 py-3 text-xs text-neutral-500 ring-1 ring-neutral-200">
                                {msg("collaboration.empty")}
                              </div>
                            )}

                            {canUseCollaboration && (collaborationExtension.enabled||contributionBook) ? (
                              <button
                                type="button"
                                onClick={() =>
                                  void onAddCollaborator(work.id, title)
                                }
                                disabled={addingCollaboratorWorkId === work.id}
                                className="mt-3 inline-flex rounded-full bg-neutral-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:opacity-40"
                              >
                                {addingCollaboratorWorkId === work.id
                                  ? msg("collaboration.adding")
                                  : msg("collaboration.add")}
                              </button>
                            ) : null}
                          </div>
                        ) : null}
                        
                  </article>
                );
              })}
            </div>
          ) : null}
          
          {status === "ready" && sharedWorks.length > 0 ? (
            <section className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <div className="text-xs font-bold tracking-[0.18em] text-neutral-400">
                    SHARED WORKS
                  </div>

                  <h2 className="mt-1 text-lg font-bold text-neutral-950">
                    {msg("collaboration.sharedWorks")}
                  </h2>
                </div>

                <div className="rounded-full bg-neutral-200 px-3 py-1 text-xs font-bold text-neutral-600">
                  {sharedWorks.length}件
                </div>
              </div>

              <div className="grid gap-3">
                {sharedWorks.map((work) => {
                  const title = resolveWorkTitle(work);
                  const kind = resolveWorkKind(work.content);
                  const publicHref = `/p/${work.id}`;

                  return (
                    <article
                      key={work.id}
                      className="overflow-hidden rounded-3xl bg-white p-4 shadow-sm sm:p-5"
                    >
                      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                        <div className="min-w-0">
                          <div className="mb-2 flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-neutral-100 px-2.5 py-1 text-[11px] font-bold text-neutral-600">
                              {kind}
                            </span>

                          <select
                            value={
                              work.visibility === "private" ||
                              work.visibility === "unlisted" ||
                              work.visibility === "public"
                                ? work.visibility
                                : "unlisted"
                            }
                            onChange={(event) =>
                              void onChangeVisibility(
                                work,
                                event.target.value as Visibility,
                              )
                            }
                            disabled
                            className="rounded-full border-0 bg-neutral-100 px-2.5 py-1 text-[11px] font-bold text-neutral-500 outline-none disabled:cursor-not-allowed disabled:opacity-50"
                            aria-label={t(`${title}の公開設定`,`Visibility for ${title}`)}
                          >
                            <option value="private">{msg("works.private")}</option>
                            <option value="unlisted">{msg("works.unlisted")}</option>
                            <option value="public">{msg("works.public")}</option>
                          </select>

                            <span className="rounded-full bg-blue-50 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                              Editor
                            </span>
                          </div>

                          <h2 className="truncate text-base font-bold text-neutral-950">
                            {title}
                          </h2>

                          <div className="mt-1 text-xs text-neutral-400">
                            更新: {formatDate(work.updated_at)}
                          </div>
                        </div>
                          
                          <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:flex-wrap sm:justify-end">

                          {isContributionBook(work.content) && <Link href={`/collaboration/book/${encodeURIComponent(work.id)}`} className={`inline-flex w-full justify-center rounded-full px-2.5 py-1.5 text-[11px] font-bold ${WORKSPACE_PALETTE.studio.button}`}>{msg("collaboration.openBook")}</Link>}
                          {!isReferenceBookSsot(work.content ?? "") && <Link
                            href={
                              `/editor-v2/${encodeURIComponent(work.id)}`
                            }
                            className={`inline-flex w-full justify-center rounded-full px-2.5 py-1.5 text-[11px] font-bold transition sm:w-auto ${WORKSPACE_PALETTE.studio.button}`}
                          >
                            {msg("works.edit")}
                          </Link>}
                          {isReferenceBookSsot(work.content ?? "") && !isContributionBook(work.content) && <p className="col-span-2 max-w-56 text-xs text-neutral-500">{msg("collaboration.referenceBookPending")}</p>}
                          
                          <Link
                            href={publicHref}
                            target="_blank"
                            rel="noreferrer"
                            className={`inline-flex w-full justify-center rounded-full border px-2.5 py-1.5 text-[11px] font-bold transition sm:w-auto ${WORKSPACE_PALETTE.library.quietButton}`}
                          >
                            表示
                          </Link>

                          <button
                            type="button"
                            onClick={() => void onCopyPublicUrl(work.id)}
                            className="inline-flex w-full justify-center rounded-full bg-white px-2.5 py-1.5 text-[11px] font-bold text-neutral-700 ring-1 ring-neutral-200 transition hover:bg-neutral-50 sm:w-auto"
                          >
                            {copiedWorkId === work.id ? msg("works.copied") : "URL"}
                          </button>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ) : null}
          
            </div>
          </div>
        </main>
      );
      }

function StatusBadge({
  status,
  count,
  loadingMore=false,
}: {
  status: LoadStatus;
  count: number;
  loadingMore?:boolean;
}) {
  const {t}=useUiLanguage();
  const {t:msg,locale}=usePreferredUiLocale("ja");
  const label = status==="loading"?msg("works.loadingShort"):status==="ready"?loadingMore?t(`${count}件以上`,`${count}+ works`):t(`${count}件`,`${count} works`):status==="login-required"?msg("works.loginRequired"):msg("works.error");

  return (
    <div className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-bold text-neutral-500">
      {label}
    </div>
  );
}


function resolveVisibilityLabel(visibility: string | null): string {
  switch (visibility) {
    case "public":
      return "公開";
    case "unlisted":
      return "限定公開";
    case "private":
      return "非公開";
    default:
      return "未設定";
  }
}

function resolveWorkTitle(work: WorkRow): string {
  const content = String(work.content ?? "");
  if (isWritingPageWithBookInfo(content)) {
    const lines = content.replace(/\r\n/g, "\n").split("\n");
    const pageIndex = lines.findIndex((line) => /^\s*\[(PAGE|PAGEINFO)\b/i.test(line));
    if (pageIndex >= 0) {
      const pageHeader = lines[pageIndex]?.match(/^\s*\[(?:PAGE|PAGEINFO)(?::[^\]]+)?\]\s*(.*)$/i)?.[1]?.trim();
      if (pageHeader) return pageHeader;
      let metaEnd = lines.length;
      for (let index = pageIndex + 1; index < lines.length; index += 1) {
        if (/^\s*\[[A-Za-z][A-Za-z0-9_]*(?::[^\]]+)?\]/.test(lines[index] ?? "")) {
          metaEnd = index;
          break;
        }
      }
      const pageMeta = lines.slice(pageIndex + 1, metaEnd).join("\n");
      const pageTitle = pageMeta.match(/^title:[ \t]*(.*)$/im)?.[1]?.trim();
      if (pageTitle) return pageTitle;
    }
  }

  const title = String(work.title ?? "").trim();

  if(issueParent(content) && (!title || /^author:/i.test(title))) {
    return content.match(/^title:[ \t]*(.*)$/im)?.[1]?.trim() || "無題の号";
  }
  if (title && title.toLowerCase() !== "untitled") {
    return title;
  }

  const contentTitle = String(work.content ?? "").match(/^title:[ \t]*(.*)$/im);
  const ssotTitle = contentTitle?.[1]?.trim();

  if (ssotTitle) {
    return ssotTitle;
  }

  const textBody = String(work.content ?? "")
    .replace(/^\[[^\]]+\].*$/gm, " ")
    .replace(/^[a-zA-Z][a-zA-Z0-9_-]*:\s*.*$/gm, " ")
    .replace(/\s+/g, " ")
    .trim();

  return textBody ? `${textBody.slice(0, 32)}${textBody.length > 32 ? "…" : ""}` : "無題の作品";
}

function resolveWorkKind(
  content: string | null,
): "Book" | "Page" | "Web" {
  const trimmed = String(content ?? "").trimStart();

  if (/^\[(WEB|WEBINFO)\b/i.test(trimmed)) {
    return "Web";
  }

  if (isWritingPageWithBookInfo(trimmed)) {
    return "Page";
  }

  if (/^\[(BOOK|BOOKINFO)\b/i.test(trimmed)) {
    return "Book";
  }

  return "Page";
}

function createPublicUrl(workId: string): string {
  if (typeof window === "undefined") {
    return `/p/${workId}`;
  }

  return `${window.location.origin}/p/${workId}`;
}

function getUpdatedTime(work: WorkRow): number {
  const updatedAt = Date.parse(work.updated_at ?? "");
  return Number.isFinite(updatedAt) ? updatedAt : getCreatedTime(work);
}

function getCreatedTime(
  work: WorkRow,
): number {
  const value =
    work.created_at ||
    work.updated_at;

  const time = value
    ? new Date(value).getTime()
    : 0;

  return Number.isFinite(time)
    ? time
    : 0;
}

function formatDateTime(
  value: string | null,
): string {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDate(value: string | null): string {
  if (!value) {
    return "-";
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "-";
  }

  return new Intl.DateTimeFormat("ja-JP", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}
