"use client";
import { useState, type ReactNode } from "react";
import { FocusPanelControls } from "../mvp/FocusPanelControls";
import { PanelFrame } from "../panels/shared/PanelFrame";
import { usePreferredUiLocale } from "../settings/PreferredUiLocale";
import {
  allFocusPanelModes,
  focusPanelMode,
  overrideFocusPanelMode,
  selectAllFocusPanelMode,
  type FocusPanelMode,
} from "@/lib/parari/ssot-v2/focusPanelModes";
import css from "./desk.module.css";
export function useWritingPanels(keys: string[]) {
  const { locale } = usePreferredUiLocale("ja");
  const [state, set] = useState(() => allFocusPanelModes("view"));
  const [viewReset, resetView] = useState(0);
  const [toolsOpen, showTools] = useState(false);
  const quiet = keys.every((k) => focusPanelMode(state, k) === "view");
  const change = (key: string, mode: FocusPanelMode) =>
    set((s) => overrideFocusPanelMode(s, key, mode));
  return {
    state,
    quiet,
    viewReset,
    toolsOpen,
    showTools,
    change,
    inserted(at: number) {
      set((s) => {
        const overrides: typeof s.overrides = {};
        for (const [key, mode] of Object.entries(s.overrides)) {
          overrides[Number(key) >= at ? String(Number(key) + 1) : key] = mode;
        }
        return overrideFocusPanelMode(
          { ...s, overrides },
          String(at),
          s.defaultMode === "edit" ? "edit" : "view",
        );
      });
    },
    menu: (
      <FocusPanelControls
        locale={locale}
        modesInUse={keys.map((k) => focusPanelMode(state, k))}
        defaultMode={state.defaultMode}
        showBoundaries={state.showBoundaries}
        onChange={(mode) => {
          if (mode === "view") resetView((i) => i + 1);
          showTools(false);
          set((s) => selectAllFocusPanelMode(s, mode, keys));
        }}
      />
    ),
  };
}
export function WritingPanel({
  focus,
  id,
  name,
  children,
  settings,
}: {
  focus?: ReturnType<typeof useWritingPanels>;
  id: string;
  name: string;
  children: ReactNode;
  settings: ReactNode;
}) {
  if (!focus) return <>{children}</>;
  const mode = focusPanelMode(focus.state, id);
  if (!mode)
    return (
      <button
        className={css.folded}
        type="button"
        aria-expanded={false}
        onClick={() => focus.change(id, "view")}
      >
        ▸ {name}
      </button>
    );
  return (
    <div
      className={css.writingPanel}
      data-design-panel-boundary={mode === "edit" || undefined}
    >
      <PanelFrame
        suppressGap
        editorBoundary={mode === "view" && focus.state.showBoundaries}
      >
        {mode === "edit" ? (
          <>
            <div className={css.panelHead}>
              <b>{name}</b>
              <button onClick={() => focus.change(id, "view")}>完了</button>
              <button onClick={() => focus.change(id, null)}>閉じる</button>
            </div>
            {settings}
          </>
        ) : (
          <>
            <button
              type="button"
              aria-label={name + "の設定"}
              className={css.editPanel}
              onClick={() => focus.change(id, "edit")}
            >
              <svg
                aria-hidden="true"
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
              >
                <path d="M3 6h4m4 0h10M3 18h10m4 0h4" />
                <circle cx="9" cy="6" r="2" />
                <circle cx="15" cy="18" r="2" />
              </svg>
            </button>
            {children}
          </>
        )}
      </PanelFrame>
    </div>
  );
}
