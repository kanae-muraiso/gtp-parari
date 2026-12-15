"use client";
import { createContext, useContext, useState, lazy, Suspense } from "react";
import type { PlanEntitlements } from "@/lib/billing/plan";
import type { PageContent } from "@/lib/parari/newsletter/edition";
import { ArticlePanelView } from "./ArticlePanelView";
const Composer = lazy(() =>
  import("../mvp/PagePanelComposer").then((m) => ({
    default: m.PagePanelComposer,
  })),
);
export const ArticlePlan = createContext<PlanEntitlements | undefined>(
  undefined,
);
export function ArticlePicker({ add }: { add: (p: PageContent) => void }) {
  const [open, set] = useState(false);
  const plan = useContext(ArticlePlan);
  return (
    <div className="w-full min-w-0">
      <button
        type="button"
        className="w-full rounded-lg border bg-white px-3 text-sm"
        aria-expanded={open}
        onClick={() => set(!open)}
      >
        {open ? "パネル一覧を閉じる" : "＋ PAGEのパネル"}
      </button>
      {open && (
        <Suspense fallback="読み込み中…">
          <Composer
            articleMode="pick"
            entitlements={plan}
            value=""
            onChange={(ssot) => {
              if (ssot) {
                set(false);
                add({ kind: "page", ssot });
              }
            }}
          />
        </Suspense>
      )}
    </div>
  );
}
export function ArticlePanelEditor({
  panel,
  change,
  inline = false,
  iconOnly = false,
}: {
  panel: PageContent;
  change: (ssot: string) => void;
  inline?: boolean;
  iconOnly?: boolean;
}) {
  const plan = useContext(ArticlePlan);
  const [open, set] = useState(!inline);
  return (
    <div className="min-w-0">
      {inline && (
        <button
          type="button"
          aria-label={open ? "完了" : "パネルを編集"}
          className="rounded-md border px-2 text-xs"
          onClick={() => set(!open)}
        >
          {iconOnly ? (open ? "✓" : "✎") : open ? "完了" : "パネルを編集"}
        </button>
      )}
      {open ? (
        <Suspense fallback="読み込み中…">
          <Composer
            articleMode="edit"
            entitlements={plan}
            value={panel.ssot ?? ""}
            onChange={change}
          />
        </Suspense>
      ) : (
        <ArticlePanelView panel={panel} />
      )}
    </div>
  );
}
