// apps/tools/parari/src/app/editor-v2/[id]/page.tsx
// 2026-06-29 09:55 JST
// PART: BOOK PanelSequence Editor v2 route
// コメント:
// - 既存BOOKを旧エディタではなく PagePanelComposer で開く実験ルート
// - /editor/[id] は残したまま、/editor-v2/[id] を並行導入する
// - parari_books.content をSSOTとして読み、保存時もcontentへ戻す

"use client";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";


import CanonicalSsotInspector from "@/components/parari/writing/CanonicalSsotInspector";
import { isLegacyBookSsot } from "@/lib/parari/book/pageRefs";
import {usesStandardPageEditor} from "@/lib/parari/authoring/pageEditorMode";
import { WorkLimitsNotice, DraftRecovery } from "@/components/parari/WorkLimitsNotice";
import { EnglishAuthoringProvider } from "@/components/parari/english/EnglishAuthoringProvider";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
} from "react";
import { useParams } from "next/navigation";
import { useParticipationLeaveGuard } from "@/components/parari/navigation/ParticipationProvider";
import { supabase as sharedSupabase } from "@/lib/supabaseClient";
import {canSetWorkPalette,readWorkPalette,workPaletteStyle,writeWorkPalette} from "@/lib/parari/ssot-v2/workPalette";
import {WorkPalettePicker} from "@/components/parari/panels/shared/WorkPalettePicker";
import { PagePanelComposer } from "@/components/parari/mvp/PagePanelComposer";
import { parseBlocks } from "@/lib/parari/ssot-v2/parseBlocks";
import { serializeBlocks } from "@/lib/parari/ssot-v2/serializeBlocks";
import { WebPageComposer } from "@/components/parari/mvp/WebPageComposer";
import { parseMetaFields, getMetaValue } from "@/components/parari/panels/shared/metaFields";
import {
  getEffectivePlan,
  getPlanEntitlements,
  type PlanEntitlements,
} from "@/lib/billing/plan";
import {
  ParariOwnerTopBar,
  ParariTopBarButton,
} from "@/components/parari/ParariTopBars";

import {
  isWebLikeSsot,
  parseWebSsot,
} from "@/components/parari/viewer-v2/web/webSsot";


type LoadStatus =
  | { type: "loading"; message: string }
  | { type: "ready"; message: string }
  | { type: "saving"; message: string }
  | { type: "success"; message: string }
  | { type: "error"; message: string };

async function fetchInternalAdminStatus(): Promise<boolean> {
  if (!sharedSupabase) {
    return false;
  }

  const {
    data: { session },
    error,
  } = await sharedSupabase.auth.getSession();

  if (error || !session?.access_token) {
    return false;
  }

  try {
    const response = await fetch("/api/internal/admin-status", {
      method: "GET",
      headers: {
        Authorization: `Bearer ${session.access_token}`,
      },
      cache: "no-store",
    });

    if (!response.ok) {
      return false;
    }

    const data = (await response.json()) as {
      isAdmin?: boolean;
    };

    return data.isAdmin === true;
  } catch {
    return false;
  }
}

type BookWorkRow = {
  id: string;
  owner: string;
  title: string | null;
  content: string | null;
  visibility: string | null;
  stable_slug: string | null;
  updated_at: string | null;
  revision: number;
  updated_by: string | null;
};

type ProfileRow = {
  username: string | null;
};

type UpdateWorkResponse = {
  ok?: boolean;
  id?: string;
  message?: string;
  code?: string;
  plan?: string;
  pageCount?: number;
  pageLimit?: number | null;
  publishedWorkLimit?: number | null;
  updatedAt?: string;
  stableSlug?: string;
    revision?: number;
    updatedBy?: string | null;
    currentRevision?: number;
};

type EditLockHolder = {
  userId: string;
  username: string | null;
  displayName: string | null;
};

type EditLockRow = {
  work_id: string;
  user_id: string;
  revision: number;
  acquired_at: string;
  heartbeat_at: string;
  expires_at: string;
};

type EditLockResponse = {
  ok?: boolean;
  acquired?: boolean;
  alreadyHeld?: boolean;
  code?: string;
  message?: string;
  currentRevision?: number;
  holder?: EditLockHolder | null;
  lock?: EditLockRow | null;
    lockRequired?: boolean;
};

type EditLockState =
  | "idle"
  | "claiming"
  | "held"
  | "solo"
  | "blocked"
  | "lost";

function removeEmptyTextPanelsBeforeSave(input: string): string {
  const blocks = parseBlocks(String(input ?? ""));

  const keptBlocks = blocks.filter((block) => {
    if (block.kind !== "text") {
      return true;
    }

    return block.raw
      .replace(/\u200B/g, "")
      .replace(/\uFEFF/g, "")
      .trim()
      .length > 0;
  });

  return serializeBlocks(keptBlocks);
}

export default function BookPanelSequenceEditorPage() {
  const {t,locale}=usePreferredUiLocale("ja");
  const params = useParams<{ id: string }>();
  const workId = decodeURIComponent(params.id);

  const supabase = useMemo(() => sharedSupabase, []);

    const [row, setRow] = useState<BookWorkRow | null>(null);
    const [ssot, setSsot] = useState("");
    const [initialSsot, setInitialSsot] = useState("");

    const latestSsotRef = useRef("");
    const savedRowRef=useRef<BookWorkRow|null>(null);
    const autoSavePromiseRef=useRef<Promise<boolean>|null>(null);
    const navigationLockRef=useRef(false);

    const handleSsotChange = useCallback(
      (nextSsot: string) => {
        latestSsotRef.current = nextSsot;
        setSsot(nextSsot);
      },
      [],
    );
    
    const [accessRole, setAccessRole] = useState<
      "owner" | "editor" | null
    >(null);
    
    const [editLockState, setEditLockState] =
      useState<EditLockState>("idle");

    const [editLockHolder, setEditLockHolder] =
      useState<EditLockHolder | null>(null);

    const [editLockMessage, setEditLockMessage] =
      useState("");

  const [stableSlugDraft, setStableSlugDraft] =
    useState("");
  const [backHref, setBackHref] = useState("/my/works");
    
    const [ownerUsername, setOwnerUsername] = useState("");
    const [copyMessage, setCopyMessage] = useState("");
    
  const [showInternalSsotUi, setShowInternalSsotUi] = useState(false);
  const [classicBookUi,setClassicBookUi]=useState(false);
  const [inlineBook,setInlineBook]=useState(false);
  const [leaving,setLeaving]=useState(false);
  const [autoSaveFailed,setAutoSaveFailed]=useState(false);
    
  const [status, setStatus] = useState<LoadStatus>({
    type: "loading",
    message: "BOOK作品を読み込んでいます...",
  });

  const [pageLimit, setPageLimit] = useState<
    number | null | undefined
  >(undefined);
  const [limitMessage, setLimitMessage] = useState("");
  const [
    entitlements,
    setEntitlements,
  ] = useState<PlanEntitlements>(
    getPlanEntitlements("free"),
  );

  const isWebWork = isWebLikeSsot(ssot);

  const isDirty =
    ssot !== initialSsot ||
    (
      isWebWork &&
      stableSlugDraft !== String(row?.stable_slug ?? "")
    );

    const editLockHolderName =
      editLockHolder?.displayName ||
      editLockHolder?.username ||
      "別の共同編集者";
    
    const canEdit =
      editLockState === "held" ||
      editLockState === "solo";
    const editLockStateRef=useRef(editLockState);
    editLockStateRef.current=editLockState;
    const modernBookUi=inlineBook&&!classicBookUi;
    const canInspectSsot=!!row&&(showInternalSsotUi||(inlineBook&&accessRole==="owner"));
    
  const publicPath =
    isWebWork &&
    ownerUsername &&
    stableSlugDraft
      ? `/${ownerUsername}/${stableSlugDraft}`
      : workId
        ? `/p/${workId}`
        : "";

    const publicUrl =
      publicPath && typeof window !== "undefined"
        ? `${window.location.origin}${publicPath}`
        : publicPath;

  const loadBookWork = useCallback(async () => {
    if (!supabase) {
      setStatus({
        type: "error",
        message: "Supabase環境変数がありません。",
      });
      return;
    }

    setStatus({
      type: "loading",
      message: "BOOK作品を読み込んでいます...",
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setStatus({
        type: "error",
        message: "BOOKを編集するにはログインが必要です。",
      });
      return;
    }

    const { data: monitorProfile, error: monitorError } =
      await supabase
        .from("profiles")
        .select("is_monitor")
        .eq("user_id", user.id)
        .maybeSingle<{ is_monitor: boolean | null }>();

    if (monitorError) {
      console.warn(
        "[editor-v2] monitor profile load failed:",
        monitorError,
      );
    }

    const isMonitor = monitorProfile?.is_monitor === true;

    const { data: billingData, error: billingError } =
      await supabase
        .from("user_billing")
        .select("plan, billing_status")
        .eq("user_id", user.id)
        .maybeSingle();

    if (billingError) {
      console.warn(
        "[editor-v2] billing load failed:",
        billingError,
      );
      setPageLimit(undefined);
    } else {
      const effectivePlan = getEffectivePlan(billingData);
      const nextEntitlements =
        getPlanEntitlements(
          effectivePlan,
          isMonitor,
        );

      setEntitlements(nextEntitlements);
      setPageLimit(
        nextEntitlements.pageLimitPerWork,
      );
    }

      setShowInternalSsotUi(await fetchInternalAdminStatus());
    
      const { data, error } = await supabase
        .from("parari_books")
      .select(
        "id, owner, title, content, visibility, stable_slug, updated_at, revision, updated_by",
      )
        .eq("id", workId)
        .maybeSingle<BookWorkRow>();

    if (error) {
      setStatus({
        type: "error",
        message: `作品取得に失敗しました: ${error.message}`,
      });
      return;
    }

    if (!data) {
      setStatus({
        type: "error",
        message: "指定されたBOOK作品が見つかりませんでした。",
      });
      return;
    }

      const isOwner = data.owner === user.id;
      const requestedMode=new URLSearchParams(window.location.search).get("mode");
      if(isOwner&&usesStandardPageEditor(data.content??"",requestedMode,false)){
        window.location.replace(`/writing/${encodeURIComponent(data.id)}`);
        return;
      }

      let isEditor = false;

      if (!isOwner) {
        const {
          data: collaborator,
          error: collaboratorError,
        } = await supabase
          .from("parari_work_collaborators")
          .select("role")
          .eq("work_id", data.id)
          .eq("user_id", user.id)
          .maybeSingle<{ role: string }>();

        if (collaboratorError) {
          console.error(
            "[editor-v2] collaborator access check failed:",
            collaboratorError,
          );
        }

        isEditor = collaborator?.role === "editor";
      }

      if (!isOwner && !isEditor) {
        setRow(null);
        setAccessRole(null);

        setStatus({
          type: "error",
          message:
            "この作品を編集する権限がありません。",
        });

        return;
      }

      setAccessRole(isOwner ? "owner" : "editor");
      
      if (!isOwner) {
        setPageLimit(null);
      }
      
      const { data: ownerProfile } = await supabase
        .from("profiles")
        .select("username")
        .eq("user_id", data.owner)
        .maybeSingle<ProfileRow>();

      if (ownerProfile?.username) {
        setOwnerUsername(ownerProfile.username);
      }

      if (isOwner && ownerProfile?.username) {
        setBackHref(`/${ownerProfile.username}/works`);
      } else {
        setBackHref("/my/works");
      }
      
      setEditLockState("claiming");
      setEditLockHolder(null);
      setEditLockMessage("");

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setEditLockState("lost");
        setEditLockMessage(
          "編集権を確認できませんでした。再度ログインしてください。",
        );
      } else {
        try {
          const lockResponse = await fetch(
            "/api/collaboration/lock/claim",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                workId: data.id,
                expectedRevision: data.revision,
              }),
            },
          );

          const lockResult = (
            await lockResponse.json().catch(() => null)
          ) as EditLockResponse | null;

            if (
              lockResponse.ok &&
              lockResult?.ok &&
              lockResult.acquired
            ) {
              setEditLockState(
                lockResult.lockRequired === false
                  ? "solo"
                  : "held",
              );
              setEditLockHolder(null);
              setEditLockMessage("");
          } else if (
            lockResponse.status === 423 &&
            lockResult?.code === "WORK_LOCKED"
          ) {
            setEditLockState("blocked");
            setEditLockHolder(lockResult.holder ?? null);
            setEditLockMessage(
              lockResult.message ??
                "この作品は別の共同編集者が編集中です。",
            );
          } else if (
            lockResponse.status === 409 &&
            lockResult?.code === "REVISION_STALE"
          ) {
            setEditLockState("lost");
            setEditLockHolder(null);
            setEditLockMessage(
              "作品が更新されています。最新版を読み込んでから編集してください。",
            );
          } else {
            setEditLockState("lost");
            setEditLockHolder(null);
            setEditLockMessage(
              lockResult?.message ??
                "編集権を取得できませんでした。",
            );
          }
        } catch (lockError) {
          console.error(
            "[editor-v2] edit lock claim failed:",
            lockError,
          );

          setEditLockState("lost");
          setEditLockHolder(null);
          setEditLockMessage(
            "編集権を取得できませんでした。",
          );
        }
      }
      
      const content = data.content ?? "";

      savedRowRef.current=data;
      const isInlineBook=isLegacyBookSsot(content)&&!isWebLikeSsot(content);
      setInlineBook(isInlineBook);
      // Match PAGE's explicit recovery URL. Ordinary BOOK editing always starts in the standard UI.
      setClassicBookUi(isInlineBook&&requestedMode==="legacy");
      setRow(data);
      latestSsotRef.current = content;
      setSsot(content);
      setInitialSsot(content);
      setStableSlugDraft(data.stable_slug ?? "");

    setStatus({
      type: "ready",
      message: "BOOK作品を読み込みました。",
    });
  }, [supabase, workId]);

  useEffect(() => {
    void loadBookWork();
  }, [loadBookWork]);
    
    useEffect(() => {
      if (
        !supabase ||
        !row ||
        editLockState !== "held"
      ) {
        return;
      }

      let stopped = false;

      const sendHeartbeat = async () => {
        try {
          const {
            data: { session },
            error: sessionError,
          } = await supabase.auth.getSession();

          if (
            stopped ||
            sessionError ||
            !session?.access_token
          ) {
            return;
          }

          const response = await fetch(
            "/api/collaboration/lock/heartbeat",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                workId: row.id,
              }),
            },
          );

          if (stopped) {
            return;
          }

          const result = (
            await response.json().catch(() => null)
          ) as EditLockResponse | null;

          if (
            response.status === 409 &&
            result?.code === "LOCK_LOST"
          ) {
            setEditLockState("lost");
            setEditLockMessage(
              "編集権の有効期限が切れました。最新版を読み込んでから編集してください。",
            );
            return;
          }

          if (!response.ok || !result?.ok) {
            console.warn(
              "[editor-v2] edit lock heartbeat failed:",
              result,
            );
          }
        } catch (error) {
          console.warn(
            "[editor-v2] edit lock heartbeat failed:",
            error,
          );
        }
      };

      /*
       * ロックの有効期限は3分。
       * 60秒ごとに延長する。
       */
      const intervalId = window.setInterval(() => {
        void sendHeartbeat();
      }, 60_000);

      return () => {
        stopped = true;
        window.clearInterval(intervalId);
      };
    }, [supabase, row?.id, editLockState]);

    const handleCopyPublicUrl = async () => {
      if (!publicUrl) {
        setCopyMessage("公開URLを確認できませんでした。");
        return;
      }

      try {
        await navigator.clipboard.writeText(publicUrl);
        setCopyMessage("公開URLをコピーしました。");
      } catch {
        setCopyMessage("URLをコピーできませんでした。");
      }
    };
    
    const [isExportingEpub, setIsExportingEpub] = useState(false);
    const [epubMessage, setEpubMessage] = useState("");
    
    const handleExportEpub = async () => {
      if (isExportingEpub || !row) {
        return;
      }

      if (isDirty) {
        setEpubMessage(
          "未保存の変更があります。先に作品を保存してください。",
        );
        return;
      }

      if (!supabase) {
        setEpubMessage("Supabase環境変数がありません。");
        return;
      }

      setIsExportingEpub(true);
      setEpubMessage("EPUB3を生成中です...");

      try {
        const {
          data: { session },
          error: sessionError,
        } = await supabase.auth.getSession();

        if (sessionError || !session?.access_token) {
          setEpubMessage(
            "ログインセッションを確認できませんでした。再度ログインしてください。",
          );
          return;
        }

        const response = await fetch("/api/epub/export", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${session.access_token}`,
          },
          body: JSON.stringify({
            workId: row.id,
          }),
        });

        if (!response.ok) {
          const result = (await response.json().catch(() => null)) as
            | {
                message?: string;
              }
            | null;

          setEpubMessage(
            result?.message ?? "EPUB3を出力できませんでした。",
          );
          return;
        }

        const blob = await response.blob();
        const disposition =
          response.headers.get("content-disposition") ?? "";

        const encodedFilename = disposition.match(
          /filename\*=UTF-8''([^;]+)/i,
        )?.[1];

        const filename = encodedFilename
          ? decodeURIComponent(encodedFilename)
          : `${row.title || "parari-book"}.epub`;

        const downloadUrl = URL.createObjectURL(blob);
        const anchor = document.createElement("a");

        anchor.href = downloadUrl;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();

        window.setTimeout(() => {
          URL.revokeObjectURL(downloadUrl);
        }, 1_000);

        const warningHeader =
          response.headers.get("x-parari-epub-warnings") ?? "";

        const warnings = warningHeader
          ? decodeURIComponent(warningHeader)
          : "";

        setEpubMessage(
          warnings
            ? `EPUB3を出力しました。警告: ${warnings}`
            : "EPUB3を出力しました。",
        );
      } catch (error) {
        console.error("EPUB export failed", error);

        setEpubMessage(
          error instanceof Error
            ? `EPUB3を出力できませんでした: ${error.message}`
            : "EPUB3を出力できませんでした。",
        );
      } finally {
        setIsExportingEpub(false);
      }
    };
    
    const handleResumeEditing = async () => {
      if (!supabase || !row) {
        return;
      }

      setEditLockState("claiming");
      setEditLockHolder(null);
      setEditLockMessage("");

      const {
        data: { session },
        error: sessionError,
      } = await supabase.auth.getSession();

      if (sessionError || !session?.access_token) {
        setEditLockState("lost");
        setEditLockMessage(
          "編集権を確認できませんでした。再度ログインしてください。",
        );
        return;
      }

      try {
        const response = await fetch(
          "/api/collaboration/lock/claim",
          {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              Authorization: `Bearer ${session.access_token}`,
            },
            body: JSON.stringify({
              workId: row.id,
              expectedRevision: row.revision,
            }),
          },
        );

        const result = (
          await response.json().catch(() => null)
        ) as EditLockResponse | null;

        if (
          response.ok &&
          result?.ok &&
          result.acquired
        ) {
            setEditLockState(
              result.lockRequired === false
                ? "solo"
                : "held",
            );
          setEditLockHolder(null);
          setEditLockMessage("");
          return;
        }

        if (
          response.status === 423 &&
          result?.code === "WORK_LOCKED"
        ) {
          setEditLockState("blocked");
          setEditLockHolder(result.holder ?? null);
          setEditLockMessage(
            result.message ??
              "この作品は別の共同編集者が編集中です。",
          );
          return;
        }

        if (
          response.status === 409 &&
          result?.code === "REVISION_STALE"
        ) {
          setEditLockState("lost");
          setEditLockHolder(null);
          setEditLockMessage(
            "作品が更新されています。最新版を再読み込みしてから編集してください。",
          );
          return;
        }

        setEditLockState("lost");
        setEditLockMessage(
          result?.message ??
            "編集権を取得できませんでした。",
        );
      } catch (error) {
        console.error(
          "[editor-v2] resume edit lock failed:",
          error,
        );

        setEditLockState("lost");
        setEditLockMessage(
          "編集権を取得できませんでした。",
        );
      }
    };
    
  const handleSave = async () => {
    if (!supabase) {
      setStatus({
        type: "error",
        message: "Supabase環境変数がありません。",
      });
      return;
    }

    if (!row) {
      setStatus({
        type: "error",
        message: "保存対象のBOOK作品が読み込まれていません。",
      });
      return;
    }

      if (!canEdit) {
        setStatus({
          type: "ready",
          message: "現在は編集できません。",
        });

        setLimitMessage(
          editLockMessage ||
            "編集権を取得していないため保存できません。",
        );

        return;
      }
      
      /*
       * 保存ボタンを押した時点で、
       * 現在フォーカス中の入力欄を確定させる。
       *
       * 各パネルの onBlur → onChangeRaw → handleSsotChange
       * が走る時間を1フレーム確保する。
       */
      if (
        typeof document !== "undefined" &&
        document.activeElement instanceof HTMLElement
      ) {
        document.activeElement.blur();
      }

      await new Promise<void>((resolve) => {
        window.requestAnimationFrame(() => resolve());
      });

      const rawSaveSsot = latestSsotRef.current;

      const saveSsot = isWebLikeSsot(rawSaveSsot)
        ? rawSaveSsot
        : removeEmptyTextPanelsBeforeSave(rawSaveSsot);

      if (saveSsot !== rawSaveSsot) {
        latestSsotRef.current = saveSsot;
        setSsot(saveSsot);
      }
      
    setLimitMessage("");

    setStatus({
      type: "saving",
      message: "保存中です...",
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setStatus({
        type: "error",
        message: "BOOKを保存するにはログインが必要です。",
      });
      return;
    }

      setShowInternalSsotUi(await fetchInternalAdminStatus());
      
      const nextTitle =
        extractWorkTitle(saveSsot) || row.title || "Untitled";

    const {
      data: { session },
      error: sessionError,
    } = await supabase.auth.getSession();

    if (sessionError || !session?.access_token) {
      setStatus({
        type: "ready",
        message: "ログインセッションを確認できませんでした。",
      });
      setLimitMessage(
        "ログインセッションを確認できませんでした。再度ログインしてください。",
      );
      return;
    }

    const response = await fetch("/api/works/update", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${session.access_token}`,
      },
        body: JSON.stringify({
          workId: row.id,
          title: nextTitle,
          content: saveSsot,
          stableSlug: isWebLikeSsot(saveSsot)
            ? stableSlugDraft
            : undefined,
          expectedRevision: row.revision,
        }),
    });

      const result = (await response.json().catch(() => null)) as
        | UpdateWorkResponse
        | null;

      if (
        response.status === 409 &&
        result?.code === "REVISION_CONFLICT"
      ) {
        setStatus({
          type: "ready",
          message: "保存を中止しました。",
        });

        setLimitMessage(
          "この作品は別の共同編集者によって更新されています。現在の編集内容はこの画面に残っています。必要な内容を確認してから再読み込みしてください。",
        );

        return;
      }

      if (!response.ok || !result?.ok) {
      setStatus({
        type: "ready",
        message: "保存できませんでした。",
      });
      setLimitMessage(
        result?.message ?? "作品を保存できませんでした。",
      );
      return;
    }

    const updatedAt =
      result.updatedAt ?? new Date().toISOString();

    const savedStableSlug =
      result.stableSlug ??
      stableSlugDraft;

      setInitialSsot(saveSsot);
      setStableSlugDraft(savedStableSlug);

      const savedRow:BookWorkRow={
        ...row,
        title: nextTitle,
        content: saveSsot,
        stable_slug: savedStableSlug,
        updated_at: updatedAt,
        revision: result.revision ?? row.revision,
        updated_by: result.updatedBy ?? user.id,
      };
      savedRowRef.current=savedRow;
      setRow(savedRow);

      let lockReleased = false;

      if (editLockState === "held") {
        try {
          const releaseResponse = await fetch(
            "/api/collaboration/lock/release",
            {
              method: "POST",
              headers: {
                "Content-Type": "application/json",
                Authorization: `Bearer ${session.access_token}`,
              },
              body: JSON.stringify({
                workId: row.id,
              }),
            },
          );

          const releaseResult = (
            await releaseResponse.json().catch(() => null)
          ) as
            | {
                ok?: boolean;
                released?: boolean;
                message?: string;
              }
            | null;

          if (releaseResponse.ok && releaseResult?.ok) {
            lockReleased = true;

            setEditLockState("idle");
            setEditLockHolder(null);
            setEditLockMessage(
              "保存しました。編集権を解放しました。",
            );
          } else {
            console.warn(
              "[editor-v2] edit lock release failed:",
              releaseResult,
            );
          }
        } catch (releaseError) {
          console.warn(
            "[editor-v2] edit lock release failed:",
            releaseError,
          );
        }
      }

      setLimitMessage("");

      setStatus({
        type: "success",
        message: lockReleased
          ? "BOOK作品を保存し、編集を終了しました。"
          : "BOOK作品を保存しました。",
      });
      return latestSsotRef.current === saveSsot;
  };

  // Inline BOOK uses the same debounced save model as the PAGE editor.
  // Save against the last acknowledged revision, never release the lock here.
  const flushBookAutoSave=useCallback(async ():Promise<boolean>=>{
    if(autoSavePromiseRef.current)return autoSavePromiseRef.current;
    const task=(async():Promise<boolean>=>{
      while(true){
        const current=savedRowRef.current;
        if(!current||current.id!==workId)return false;
        const content=latestSsotRef.current;
        if(content===current.content)return true;
        if(!supabase||!["held","solo"].includes(editLockStateRef.current))return false;
        setAutoSaveFailed(false);
        setStatus({type:"saving",message:"保存中です..."});
        try{
          // Do not serialize a half-typed SSOT as an empty or different work type.
          if(!isLegacyBookSsot(content)||isWebLikeSsot(content))throw Error("BOOKのSSOT形式を確認してください。入力内容は保持されています。");
          const {data:{session}}=await supabase.auth.getSession();
          if(!session?.access_token)throw Error("ログインセッションを確認できませんでした。");
          const title=extractWorkTitle(content)||current.title||"Untitled";
          const response=await fetch("/api/works/update",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({workId:current.id,title,content,expectedRevision:current.revision})});
          const result=await response.json().catch(()=>null) as UpdateWorkResponse|null;
          if(response.status===409&&result?.code==="REVISION_CONFLICT"){
            editLockStateRef.current="lost";setEditLockState("lost");
            throw Error("別の保存で作品が更新されています。入力内容は保持されています。");
          }
          if(!response.ok||!result?.ok||typeof result.revision!=="number")throw Error(result?.message??"作品を保存できませんでした。");
          const saved:BookWorkRow={...current,title,content,revision:result.revision,updated_at:result.updatedAt??current.updated_at,updated_by:result.updatedBy??current.updated_by};
          savedRowRef.current=saved;setRow(saved);setInitialSsot(content);setLimitMessage("");
          if(latestSsotRef.current===content){setStatus({type:"success",message:"BOOK作品を保存しました。"});return true;}
        }catch(error){
          setAutoSaveFailed(true);
          setStatus({type:"ready",message:"保存できませんでした。"});
          setLimitMessage(error instanceof Error?error.message:"作品を保存できませんでした。");
          return false;
        }
      }
    })();
    autoSavePromiseRef.current=task;
    try{return await task;}finally{if(autoSavePromiseRef.current===task)autoSavePromiseRef.current=null;}
  },[supabase,workId]);

  useEffect(()=>{
    if(!inlineBook||!canEdit||!isDirty||leaving)return;
    const timer=window.setTimeout(()=>void flushBookAutoSave(),900);
    return()=>window.clearTimeout(timer);
  },[inlineBook,canEdit,isDirty,ssot,leaving,flushBookAutoSave]);

  useEffect(()=>{
    if(!inlineBook)return;
    const beforeUnload=(event:BeforeUnloadEvent)=>{
      if(savedRowRef.current?.content===latestSsotRef.current&&!autoSavePromiseRef.current)return;
      event.preventDefault();event.returnValue="";
    };
    window.addEventListener("beforeunload",beforeUnload);
    return()=>window.removeEventListener("beforeunload",beforeUnload);
  },[inlineBook]);

  // Flush the last input before ordinary or participation navigation, then
  // release only a collaborative lock that this editor still holds.
  async function finishBookEditing():Promise<boolean>{
    if(document.activeElement instanceof HTMLElement)document.activeElement.blur();
    await new Promise<void>(resolve=>window.requestAnimationFrame(()=>resolve()));
    setLeaving(true);
    try{
      if(!await flushBookAutoSave()||savedRowRef.current?.content!==latestSsotRef.current)return false;
      if(editLockStateRef.current!=="held")return true;
      if(!supabase)return false;
      const {data:{session}}=await supabase.auth.getSession();
      if(!session?.access_token)return false;
      const response=await fetch("/api/collaboration/lock/release",{method:"POST",headers:{"Content-Type":"application/json",Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({workId})});
      const result=await response.json().catch(()=>null);
      if(!response.ok||!result?.ok){setLimitMessage("編集権を解放できませんでした。もう一度お試しください。");return false;}
      editLockStateRef.current="idle";setEditLockState("idle");setEditLockHolder(null);
      return savedRowRef.current?.content===latestSsotRef.current;
    }catch{setLimitMessage("保存または編集権の解放を確認できませんでした。");return false;}
    finally{setLeaving(false);}
  }

  async function handleNavigationClick(event:MouseEvent<HTMLElement>){
    if(!inlineBook||event.defaultPrevented||event.button!==0||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    const target=event.target;
    if(!(target instanceof Element))return;
    const link=target.closest("a[href]");
    if(!(link instanceof HTMLAnchorElement)||link.target==="_blank"||link.hasAttribute("download"))return;
    const destination=new URL(link.href,window.location.href);
    if(destination.origin!==window.location.origin||(destination.pathname===window.location.pathname&&destination.search===window.location.search&&destination.hash))return;
    event.preventDefault();
    if(navigationLockRef.current)return;
    navigationLockRef.current=true;
    try{if(await finishBookEditing())window.location.assign(destination.href);}
    finally{navigationLockRef.current=false;}
  }

  useParticipationLeaveGuard(async () => {
    if(inlineBook){if(navigationLockRef.current)return false;navigationLockRef.current=true;try{return await finishBookEditing();}finally{navigationLockRef.current=false;}}
    if (status.type === "loading" || status.type === "saving") return false;
    if (document.activeElement instanceof HTMLElement) document.activeElement.blur();
    await new Promise<void>(resolve => window.requestAnimationFrame(() => resolve()));
    if (latestSsotRef.current === initialSsot && !isDirty) return true;
    return (await handleSave()) === true;
  });

 const webWarnings = getWebStructureWarnings(ssot);
 const ssotControl=row&&canInspectSsot?<CanonicalSsotInspector workId={row.id} ownerId={row.owner} revision={row.revision} source={showInternalSsotUi?ssot:row.content??""} onChangeSource={handleSsotChange} locale={locale} compact={modernBookUi&&canEdit} readOnly={!showInternalSsotUi||!canEdit||leaving||(!inlineBook&&status.type==="saving")} allowCanonicalCopy={false} autoSave={inlineBook}/>:null;
    
  return (
          
          <EnglishAuthoringProvider>
          <div onClickCapture={handleNavigationClick}>
            <ParariOwnerTopBar
  title={modernBookUi ? (row?.title || t("editor.editingTitle")) : t("editor.editingTitle")}
              quiet={modernBookUi}
              leftHref="/my/works"
              leftLabel={modernBookUi?t("studio.myWorks"):t("editor.backWorks")}
              actions={
                <div className="flex items-center gap-2">
                  {inlineBook&&<span className="text-xs text-neutral-400" aria-live="polite">{autoSaveFailed?t("studio.saveFailed"):status.type==="saving"?t("studio.saveInProgress"):isDirty?t("studio.saveInProgress"):status.type==="success"?t("studio.saved"):""}</span>}
                  {inlineBook&&autoSaveFailed&&canEdit&&<button type="button" className="text-xs text-neutral-500 underline" onClick={()=>void flushBookAutoSave()}>{t("editor.retry")}</button>}
                  {inlineBook&&classicBookUi&&<button type="button" className="px-2 py-1 text-xs text-white/80" onClick={()=>{
                    // Keep the current manuscript and edit lock; only change presentation and the recovery URL.
                    const url=new URL(window.location.href);
                    url.searchParams.delete("mode");
                    window.history.replaceState(window.history.state,"",url);
                    setClassicBookUi(false);
                  }}>{locale==="ja"?"標準エディタ":"Standard editor"}</button>}
                  {!modernBookUi&&<a href="/my/settings#english-authoring" target="_blank" rel="noopener noreferrer" className="rounded-full border border-neutral-300 bg-white px-3 py-1.5 text-xs font-bold text-neutral-600">
                    {t("editor.settings")}
                  </a>}
                  <ParariTopBarButton quiet={modernBookUi} href={publicPath}>
                    {modernBookUi&&<span aria-hidden="true">◉ </span>}{t("studio.view")}
                  </ParariTopBarButton>

                  {!modernBookUi&&entitlements.canExportEpub ? (
                    <button
                      type="button"
                      onClick={handleExportEpub}
                      disabled={
                        isExportingEpub ||
                        !row ||
                        isDirty ||
                        isWebLikeSsot(ssot)
                      }
                      title={
                        isWebLikeSsot(ssot)
                          ? t("editor.epubWeb")
                          : isDirty
                            ? t("editor.saveFirst")
                            : t("editor.epubHint")
                      }
                      className={[
                        "rounded-full border px-4 py-1.5 text-xs font-bold transition",
                        isExportingEpub ||
                        !row ||
                        isDirty ||
                        isWebLikeSsot(ssot)
                          ? "cursor-not-allowed border-neutral-200 bg-neutral-100 text-neutral-400"
                          : "border-violet-300 bg-white text-violet-700 hover:bg-violet-50",
                      ].join(" ")}
                    >
                      {isExportingEpub ? t("editor.epubLoading") : t("editor.epubExport")}
                    </button>
                  ) : null}
                  
                  {!inlineBook&&<EditorSaveButton
                    status={status}
                    isDirty={isDirty}
                  canSave={!!row && canEdit}
                    onSave={handleSave}
                  />}
                </div>
              }
            />

          
    <main lang={locale} className={modernBookUi?"min-h-screen bg-white":"min-h-screen bg-neutral-100"}>
      {status.type === "error" ? (
        <div className="mx-auto max-w-6xl px-4 py-6">
          <div className="rounded-3xl border border-rose-200 bg-rose-50 p-5 text-sm leading-6 text-rose-800">
            <DraftRecovery workId={String(row?.id ?? "")} source={ssot} />
          {status.message}
          </div>

          <div className="mt-4">
            <a
              href={backHref}
              className="rounded-full bg-neutral-900 px-4 py-2 text-sm font-semibold text-white"
            >
              {t("editor.backWorksFull")}
            </a>
          </div>
        </div>
      ) : (
        <>
           
           <div className={modernBookUi?"mx-auto w-full max-w-[760px] px-5 pb-24 sm:px-8":"mx-auto max-w-6xl px-4 py-6"}>

           {status.type !== "loading" && !canEdit ? (
             <div className="mb-5 rounded-3xl border border-amber-200 bg-amber-50 p-5 text-sm leading-7 text-amber-900">
               <div>
                 {editLockState === "claiming"
                   ? t("editor.checkEdit")
                   : editLockState === "blocked"
                     ? `現在 ${editLockHolderName} さんが編集中です。保存が終わってから最新版を開いてください。`
                     : editLockMessage ||
                       t("editor.cannotEdit")}
               </div>

               {editLockState === "idle" || editLockState === "lost" ? (
                 <button
                   type="button"
                   onClick={handleResumeEditing}
                   className="mt-3 rounded-full bg-amber-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-800"
                 >
                   {t("editor.reacquire")}
                 </button>
               ) : null}
             </div>
           ) : null}

             {publicPath && !modernBookUi ? (
               <div className="mb-5 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm">
                 <div className="text-xs font-bold tracking-[0.15em] text-neutral-400">
                   PUBLIC URL
                 </div>

                 <div className="mt-2 break-all text-sm font-medium text-neutral-800">
                   {publicUrl}
                 </div>

                 <div className="mt-4 flex flex-wrap gap-2">
                   <a
                     href={publicPath}
                     target="_blank"
                     rel="noreferrer"
                     className="rounded-full bg-neutral-900 px-4 py-2 text-xs font-bold text-white"
                   >
                     {t("editor.openPublic")}
                   </a>

                   <button
                     type="button"
                     onClick={handleCopyPublicUrl}
                     className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-bold text-neutral-700"
                   >
                     {t("works.copyURL")}
                   </button>
                 </div>

                 {copyMessage ? (
                   <div className="mt-3 text-xs text-neutral-500">
                     {copyMessage}
                   </div>
                 ) : null}
               </div>
             ) : null}

           {!modernBookUi&&<WorkLimitsNotice source={ssot} />}
           <DraftRecovery workId={String(row?.id ?? "")} source={inlineBook&&autoSaveFailed?ssot:""} />
           {epubMessage ? (
             <div className="mb-5 whitespace-pre-wrap rounded-3xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900">
               {epubMessage}
             </div>
           ) : null}
           
             {limitMessage ? (
               <div className="mb-5 rounded-3xl border border-amber-200 bg-amber-50 p-5 text-sm leading-7 text-amber-900">
                 <p>{limitMessage}</p>
                 <a
                   href="/billing"
                   className="mt-3 inline-flex rounded-full bg-amber-900 px-4 py-2 text-xs font-bold text-white transition hover:bg-amber-800"
                 >
                   {t("local.viewPlan")}
                 </a>
               </div>
             ) : null}

             {(!modernBookUi||!canEdit)&&ssotControl}

           {webWarnings.length > 0 ? (
             <div className="mb-5 rounded-3xl border border-amber-300 bg-amber-50 p-5">
               <div className="text-sm font-bold text-amber-950">
                 WEB設定に問題があります
               </div>

               <div className="mt-1 text-xs leading-5 text-amber-800">
                 公開はできますが、PAGEINFOの設定を確認してください。
               </div>

               <ul className="mt-3 space-y-1 text-xs leading-5 text-amber-900">
                 {webWarnings.map((warning) => (
                   <li key={warning}>・{warning}</li>
                 ))}
               </ul>
             </div>
           ) : null}

                      
           <div
           className={
             canEdit && !leaving && (inlineBook || status.type !== "saving")
               ? ""
               : "pointer-events-none select-none opacity-60"
           }
           aria-disabled={
             !canEdit || leaving || (!inlineBook && status.type === "saving")
           }
           inert={inlineBook&&leaving}
           data-parari-work-palette={readWorkPalette(ssot)}
           style={workPaletteStyle(readWorkPalette(ssot))}
           >
             {!modernBookUi&&canEdit&&canSetWorkPalette(ssot)&&<div className="mb-3 flex justify-end"><WorkPalettePicker value={readWorkPalette(ssot)} onChange={palette=>handleSsotChange(writeWorkPalette(latestSsotRef.current,palette))}/></div>}
             {!inlineBook&&isWebLikeSsot(ssot) ? (
                                     <WebPageComposer
                                       value={ssot}
                                       onChange={handleSsotChange}
                 pageLimit={pageLimit}
                 onLimitMessage={setLimitMessage}
                 publicBasePath={publicPath}
                 ownerUsername={ownerUsername}
                 siteSlug={stableSlugDraft}
                 onSiteSlugChange={setStableSlugDraft}
                 entitlements={entitlements}
               />
             ) : (
                  <PagePanelComposer
                    key={modernBookUi?"inline-book-modern":"classic"}
                    focusWriting={modernBookUi}
                    inlineBookToolbar={modernBookUi}
                    focusToolbar={modernBookUi&&canEdit&&canSetWorkPalette(ssot)?<WorkPalettePicker value={readWorkPalette(ssot)} locale={locale} align="left" onChange={palette=>handleSsotChange(writeWorkPalette(latestSsotRef.current,palette))}/>:undefined}
                    focusPrefix={modernBookUi?<><WorkLimitsNotice source={ssot} compact/>{canEdit&&ssotControl}</>:undefined}
                    value={ssot}
                    onChange={handleSsotChange}
                 textPlaceholder={t("editor.body")}
                 pageLimit={pageLimit}
                 onLimitMessage={setLimitMessage}
                 publicBasePath={publicPath}
                 entitlements={entitlements}
               />
             )}
           </div>
           {modernBookUi&&<details className="mt-8 border-t border-neutral-100 pt-2 text-xs text-neutral-500"><summary className="cursor-pointer">{t("editor.options")}</summary><div className="flex flex-wrap gap-3 py-2"><a href="/my/settings#english-authoring" target="_blank" rel="noopener noreferrer">{t("editor.settings")}</a><button type="button" onClick={handleCopyPublicUrl}>{copyMessage||t("works.copyURL")}</button>{entitlements.canExportEpub&&<button type="button" disabled={isDirty||isExportingEpub} onClick={handleExportEpub}>{t("editor.epubExport")}</button>}</div></details>}
           
           </div>
           
        </>
      )}
    </main>
          </div>
          </EnglishAuthoringProvider>
  );
}

function EditorSaveButton({
  status,
  isDirty,
  canSave,
  onSave,
}: {
  status: LoadStatus;
  isDirty: boolean;
  canSave: boolean;
  onSave: () => void;
}) {
  const isSaving = status.type === "saving";
  const isLoading = status.type === "loading";
  const isDisabled = isSaving || isLoading || !canSave;

  const {t}=usePreferredUiLocale("ja");
  const label = t(getSaveButtonLabel({
    status,
    isDirty,
    canSave,
  }));

  const colorClass = getSaveButtonColorClass({
    status,
    isDirty,
    canSave,
  });

  return (
    <button
      type="button"
      onClick={onSave}
      disabled={isDisabled}
      title={status.message}
      className={[
        "rounded-full px-4 py-1.5 text-xs font-bold text-white shadow-sm transition",
        colorClass,
        isDisabled ? "cursor-not-allowed opacity-70" : "",
      ].join(" ")}
    >
      {label}
    </button>
  );
}

function getSaveButtonLabel({
  status,
  isDirty,
  canSave,
}: {
  status: LoadStatus;
  isDirty: boolean;
  canSave: boolean;
}) {
  if (status.type === "loading") {
    return "editor.loading";
  }

  if (status.type === "saving") {
    return "studio.saveInProgress";
  }

  if (!canSave) {
    return "editor.saveUnavailable";
  }

  if (status.type === "error" && isDirty) {
    return "editor.retry";
  }

  if (isDirty) {
    return "common.save";
  }

  return "editor.savedCheck";
}

function getSaveButtonColorClass({
  status,
  isDirty,
  canSave,
}: {
  status: LoadStatus;
  isDirty: boolean;
  canSave: boolean;
}): string {
  if (status.type === "saving" || status.type === "loading" || !canSave) {
    return "bg-neutral-500";
  }

  if (status.type === "error" && isDirty) {
    return "bg-red-600 hover:bg-red-500";
  }

  if (isDirty) {
    return "bg-red-600 hover:bg-red-500";
  }

  return "bg-sky-600 hover:bg-sky-500";
}

function getWebStructureWarnings(ssot: string): string[] {
  if (!isWebLikeSsot(ssot)) {
    return [];
  }

  const parsed = parseWebSsot(ssot);
  const warnings: string[] = [];

  const slugCounts = new Map<string, number>();

  for (const page of parsed.pages) {
    const normalizedSlug = normalizeWebWarningSlug(page.slug);

    if (!normalizedSlug) {
      continue;
    }

    slugCounts.set(
      normalizedSlug,
      (slugCounts.get(normalizedSlug) ?? 0) + 1,
    );
  }

  for (const [slug, count] of slugCounts) {
    if (count > 1) {
      warnings.push(
        `slug「${slug}」が${count}つのPAGEで使われています。`,
      );
    }
  }

  const explicitHomePages = parsed.pages.filter(
    (page) => page.isHome,
  );

  if (explicitHomePages.length > 1) {
    warnings.push(
      `HOME指定が${explicitHomePages.length}つのPAGEに設定されています。`,
    );
  }

  return warnings;
}

function normalizeWebWarningSlug(value: string): string {
  return String(value ?? "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-");
}

function extractWorkTitle(ssot: string): string {
  const normalized = String(ssot ?? "").replace(/\r\n/g, "\n").trimStart();

  if (!normalized) {
    return "";
  }

  const lines = normalized.split("\n");

  const firstLine = String(lines[0] ?? "").trim();

  if (/^\[(BOOK|BOOKINFO)\b/i.test(firstLine)) {
    return extractTitleFromLeadingInfoBlock(lines, ["BOOK", "BOOKINFO"]);
  }

  if (/^\[(PAGE|PAGEINFO)\b/i.test(firstLine)) {
    return extractTitleFromLeadingInfoBlock(lines, ["PAGE", "PAGEINFO"]);
  }

  // 念のため、先頭以外にBOOKがある古いデータにも対応する
  const bookTitle = extractTitleFromFirstBlock(normalized, ["BOOK", "BOOKINFO"]);

  if (bookTitle) {
    return bookTitle;
  }

  return extractTitleFromFirstBlock(normalized, ["PAGE", "PAGEINFO"]);
}


function extractTitleFromLeadingInfoBlock(lines: string[], tags: string[]): string {
  const firstLine = String(lines[0] ?? "").trim();
  const inlineTitle = extractInlinePanelTitle(firstLine, tags);

  for (let index = 1; index < lines.length; index += 1) {
    const line = String(lines[index] ?? "").trim();

    if (/^\[[A-Za-z][A-Za-z0-9_]*(?::[^\]]+)?\]/.test(line)) {
      break;
    }

    const titleMatched = line.match(/^title\s*:\s*(.*)$/i);

    if (titleMatched) {
      const metaTitle = String(titleMatched[1] ?? "").trim();

      if (metaTitle) {
        return metaTitle;
      }
    }
  }

  return inlineTitle;
}

function extractTitleFromFirstBlock(ssot: string, tags: string[]): string {
  const lines = ssot.split("\n");

  for (let index = 0; index < lines.length; index += 1) {
    const line = String(lines[index] ?? "").trim();

    if (!isTargetInfoLine(line, tags)) {
      continue;
    }

    return extractTitleFromLeadingInfoBlock(lines.slice(index), tags);
  }

  return "";
}

function extractInlinePanelTitle(line: string, tags: string[]): string {
  const tagPattern = new RegExp(
    `^\\s*\\[(${tags.join("|")})(?::[^\\]]+)?\\]\\s*(.*)$`,
    "i",
  );

  const matched = line.match(tagPattern);

  return String(matched?.[2] ?? "").trim();
}

function isTargetInfoLine(line: string, tags: string[]): boolean {
  const tagPattern = new RegExp(
    `^\\s*\\[(${tags.join("|")})(?::[^\\]]+)?\\]`,
    "i",
  );

  return tagPattern.test(line);
}


// apps/tools/parari/src/app/editor-v2/[id]/page.tsx
// 2026-06-29 19:35 JST
// PART: TAG line compatibility
// コメント:
// - [TAG] と [TAG] value の両方をPANEL開始行として扱う
// - 旧BOOK記法の [PAGE] はじめに / [IMAGE] URL を壊さない
// - [TAG]の直後にスペースがあってもなくてもよい

function extractFirstPanelRaw(ssot: string, tag: string): string {
  const normalizedTag = tag.trim().toUpperCase();
  const lines = ssot.replace(/\r\n/g, "\n").split("\n");

  let startIndex = -1;

  for (let index = 0; index < lines.length; index += 1) {
    const tagLine = parsePanelTagLine(lines[index]);

    if (tagLine?.tag === normalizedTag) {
      startIndex = index;
      break;
    }
  }

  if (startIndex < 0) {
    return "";
  }

  let endIndex = lines.length;

  for (let index = startIndex + 1; index < lines.length; index += 1) {
    const tagLine = parsePanelTagLine(lines[index]);

    if (tagLine) {
      endIndex = index;
      break;
    }
  }

  return lines.slice(startIndex, endIndex).join("\n");
}

function parsePanelTagLine(line: string): { tag: string; tail: string } | null {
  const match = line.trim().match(/^\[([A-Z0-9_:-]+)\]\s*(.*)$/i);

  if (!match) {
    return null;
  }

  return {
    tag: match[1].trim().toUpperCase(),
    tail: match[2]?.trim() ?? "",
  };
}
