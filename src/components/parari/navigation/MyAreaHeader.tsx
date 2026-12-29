// src/components/parari/navigation/MyAreaHeader.tsx
// 2026/10/28 JST
//
// PARARI共通ヘッダー
// - 左上の PARARI は現在の利用環境の HOME へ戻る
// - 利用環境の切り替えは専用リンクから行う
// - 新規作成は作品一覧から行う（共通ヘッダーには常設しない）
// - アカウント操作は右上のプルダウンへまとめる

import type { ReactNode } from "react";
import WorkspaceLinks from "@/components/parari/navigation/WorkspaceLinks";
import WorkspaceVisitTracker from "@/components/parari/navigation/WorkspaceVisitTracker";
import { WORKSPACE_PALETTE } from "@/components/parari/navigation/workspacePalette";

type WorkspaceArea = "library" | "studio" | "settings" | "operations";

type MyAreaHeaderProps = {
  title: string;
  navigation?: ReactNode;
  showManagementLinks?: boolean;
  area?: WorkspaceArea;
};

export default function MyAreaHeader({
  title,
  navigation,
  showManagementLinks = true,
  area,
}: MyAreaHeaderProps) {
  const resolvedArea: WorkspaceArea =
    area ?? (showManagementLinks ? "library" : "studio");

  const isStudio = resolvedArea === "studio";

  return (
    <>
      {resolvedArea === "library" || resolvedArea === "studio" ? (
        <WorkspaceVisitTracker workspace={resolvedArea} />
      ) : null}

      <div
        className={[
          "rounded-2xl border px-4 py-3",
          isStudio
            ? WORKSPACE_PALETTE.studio.header
            : resolvedArea === "library"
              ? WORKSPACE_PALETTE.library.header
              : "border-neutral-200 bg-white",
        ].join(" ")}
      >
        <WorkspaceLinks area={resolvedArea} />

        {/* 2026-10-31 JST — PART: Integrated workspace navigation. */}
        <h1 className={navigation ? "sr-only" : "mt-4 text-xl font-bold text-neutral-950"}>
          {title}
        </h1>
        {navigation ? <div className="mt-3 border-t border-neutral-200 pt-3">{navigation}</div> : null}
      </div>
    </>
  );
}
