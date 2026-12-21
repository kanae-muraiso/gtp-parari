// src/components/parari/panels/richText/RichTextInlineInsertMenu.tsx
// PARARI RichTextPanel: active text panel secondary toolbar
// 2026/08/04 8:42

// src/components/parari/panels/richText/RichTextInlineInsertMenu.tsx
// PARARI RichTextPanel: active text panel secondary toolbar
// - 文字装飾・画像・リンクは直接表示
// - VIDEO / AUDIO / YOUTUBEは「メディア」
// - NOTICE等は「パネル」
// - PAGEは「区切り」
// - パネル間挿入メニューと同じ小型ボタンサイズ

"use client";

import { Fragment, useState, type ReactNode } from "react";
import type { PanelizeTag } from "@/lib/parari/ssot-v2/patchBlocks";
import type { RichTextColorName } from "@/lib/parari/richText/textColors";

import { TEXT_HIGHLIGHT_NAMES, TEXT_HIGHLIGHT_HEX, type TextHighlightName, type TextSizePercent, type TextAlignment } from "@/lib/parari/richText/textDecorations";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { textHighlightCopy } from "@/lib/parari/i18n/textHighlightCopy";

export type RichTextInlineMenuAction =
  | { kind: "undo" | "redo"; label: string; title: string; disabled: boolean }
  | { kind: "clearFormat"; label: string; title: string }
  | { kind: "highlight"; background: TextHighlightName | null; label: string; title?: string }
  | { kind: "size"; size: TextSizePercent; label: string; title?: string }
  | { kind: "alignment"; alignment: TextAlignment; label: string; title?: string }
  | {
      kind: "block";
      block: "h2" | "h3" | "plain";
      label: string;
      title?: string;
    }
  | {
      kind: "format";
      format: "bold" | "italic" | "underline" | "strikethrough" | "red";
      label: string;
      title?: string;
    }
  | {
      kind: "color";
      color: RichTextColorName | null;
      label: string;
      swatch?: string;
      title?: string;
    }
  | {
      kind: "divider";
      label: string;
      title?: string;
    }
  | {
      kind: "splitText";
      label: string;
      title?: string;
    }
  | {
      kind: "link";
      label: string;
      title?: string;
    }
  | {
      kind: "linkExternal";
      label: string;
      title?: string;
    }
  | {
      kind: "linkNote";
      label: string;
      title?: string;
    }
  | {
      kind: "linkRemove";
      label: string;
      title?: string;
    }
  | {
      kind: "linkCancel";
      label: string;
      title?: string;
    }
  | {
      kind: "panelMenu";
      label: string;
      title?: string;
    }
  | {
      kind: "panel";
      tag: PanelizeTag;
      label: string;
      title?: string;
    };

type RichTextInlineMenuPosition = {
  left: number;
  top: number;
};

type RichTextInlineInsertMenuProps = {
  visible: boolean;
  quiet?: boolean;
  allowHighlight?: boolean;
  textActions: RichTextInlineMenuAction[];
  panelActions: RichTextInlineMenuAction[];
  position?: RichTextInlineMenuPosition | null;
  onSelect: (action: RichTextInlineMenuAction) => void;
  trailingControls?: ReactNode;
};

type OpenMenu =
  | "link"
  | "color"
  | "highlight"
  | "size"
  | "alignment"
  | "media"
  | "panel"
  | "structure"
  | null;

const MEDIA_TAGS = new Set<PanelizeTag>([
  "VIDEO",
  "AUDIO",
  "YOUTUBE",
]);

const PANEL_TAGS = new Set<PanelizeTag>([
  "ACCORDION",
  "NOTICE",
  "LIST",
  "LINKS",
  "QA",
  "BUTTON",
]);

const STRUCTURE_TAGS = new Set<PanelizeTag>([
  "CHAPTER",
  "PAGE",
]);

export function RichTextInlineInsertMenu({
  visible,
  quiet=false,
  allowHighlight=false,
  textActions,
  panelActions,
  position,
  onSelect,
  trailingControls,
}: RichTextInlineInsertMenuProps) {
  const [openMenu, setOpenMenu] = useState<OpenMenu>(null);

  // 互換用。以前のfloating位置指定は第2メニューバーでは使わない。
  void position;

  if (!visible) {
    return null;
  }

  const colorActions = textActions.filter(
    (action): action is Extract<RichTextInlineMenuAction, { kind: "color" }> =>
      action.kind === "color",
  );

  const visibleTextActions = textActions.filter(
    (action) =>
      action.kind !== "color" &&
      action.kind !== "splitText" &&
      (action.kind !== "size" || action.size === 80) &&
      (action.kind !== "alignment" || action.alignment === "left"),
  );

  const mediaActions = filterPanelActions(
    panelActions,
    MEDIA_TAGS,
  );

  const groupedPanelActions = filterPanelActions(
    panelActions,
    PANEL_TAGS,
  );

  const structureActions: RichTextInlineMenuAction[] = [
    ...textActions.filter(
      (action) => action.kind === "splitText",
    ),
    ...filterPanelActions(
      panelActions,
      STRUCTURE_TAGS,
    ),
  ];

  const closeMenu = () => {
    setOpenMenu(null);
  };

  const toggleMenu = (
    menu: Exclude<OpenMenu, null>,
  ) => {
    setOpenMenu((current) =>
      current === menu ? null : menu,
    );
  };

  const handleAction = (
    action: RichTextInlineMenuAction,
  ) => {
    if (action.kind === "link") {
      toggleMenu("link");
      return;
    }

    if (action.kind === "linkCancel") {
      closeMenu();
      return;
    }

    closeMenu();
    onSelect(action);
  };

  return (
    <div className={quiet?"sticky top-[calc(var(--parari-focus-topbar-height,20px)+28px)] z-40 mb-2 border-y border-neutral-200 bg-white py-1 [&_button]:shadow-none [&_button]:font-normal [&_button:not([aria-label])]:border-transparent [&_button:not([aria-label])]:bg-white [&_button:not([aria-label])]:text-neutral-500 [&_button:not([aria-label]):hover]:text-neutral-800 [&_button.text-red-600]:!text-[#a36d77] [&_button[aria-expanded=true]]:!bg-neutral-50":"sticky top-[56px] z-40 -mx-3 mb-2 border-b border-neutral-200 bg-neutral-100/95 px-3 py-1 shadow-sm backdrop-blur"}>
      <div className="flex w-full max-w-full flex-wrap items-center gap-1 overflow-visible">
          {visibleTextActions.map((action) =>
            action.kind === "size" || action.kind === "alignment" ? (
              <ToolbarDropdown key={action.kind} label={action.kind === "size" ? "A" : "≡"} title={action.kind === "size" ? "文字サイズ" : "文字揃え"} open={openMenu === action.kind} actions={textActions.filter(item => item.kind === action.kind)} onToggle={() => toggleMenu(action.kind)} onSelect={handleAction} />
            ) : action.kind === "format" && action.format === "red" ? (
              <Fragment key={getActionKey(action)}>
              <ColorToolbarControl
                primaryAction={action}
                open={openMenu === "color"}
                colorActions={colorActions}
                onToggle={() => toggleMenu("color")}
                onSelect={handleAction}
              />
              {allowHighlight ? <HighlightToolbarControl open={openMenu === "highlight"} onToggle={() => toggleMenu("highlight")} onSelect={handleAction} /> : null}
              </Fragment>
            ) : (
              <ToolbarButton
                key={getActionKey(action)}
                action={action}
                active={
                  action.kind === "link" &&
                  openMenu === "link"
                }
                onSelect={handleAction}
              />
            ),
          )}

        {mediaActions.length > 0 ? (
          <ToolbarDropdown
            label="メディア"
            open={openMenu === "media"}
            actions={mediaActions}
            onToggle={() => toggleMenu("media")}
            onSelect={handleAction}
          />
        ) : null}

        {groupedPanelActions.length > 0 ? (
          <ToolbarDropdown
            label="パネル"
            open={openMenu === "panel"}
            actions={groupedPanelActions}
            onToggle={() => toggleMenu("panel")}
            onSelect={handleAction}
          />
        ) : null}

        {structureActions.length > 0 ? (
          <ToolbarDropdown
            label="区切り"
            open={openMenu === "structure"}
            actions={structureActions}
            onToggle={() => toggleMenu("structure")}
            onSelect={handleAction}
          />
        ) : null}

        {trailingControls ? (
          <div className="ml-auto shrink-0">{trailingControls}</div>
        ) : null}
      </div>

      {openMenu === "link" ? (
        <div className="mt-1 flex flex-wrap items-center gap-1 border-t border-neutral-200 pt-1">
          {[
            {
              kind: "linkExternal" as const,
              label: "外部リンク",
              title: "外部リンク",
            },
            {
              kind: "linkNote" as const,
              label: "注釈",
              title: "注釈 / 脚注",
            },
            {
              kind: "linkRemove" as const,
              label: "解除",
              title: "リンク解除",
            },
            {
              kind: "linkCancel" as const,
              label: "閉じる",
              title: "閉じる",
            },
          ].map((action) => (
            <ToolbarButton
              key={getActionKey(action)}
              action={action}
              onSelect={handleAction}
            />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ColorToolbarControl({
  primaryAction,
  open,
  colorActions,
  onToggle,
  onSelect,
}: {
  primaryAction: Extract<RichTextInlineMenuAction, { kind: "format" }>;
  open: boolean;
  colorActions: Array<Extract<RichTextInlineMenuAction, { kind: "color" }>>;
  onToggle: () => void;
  onSelect: (action: RichTextInlineMenuAction) => void;
}) {
  return (
    <div className="relative flex">
      <button
        type="button"
        title={primaryAction.title}
        onMouseDown={(event) => {
          event.preventDefault();
          onSelect(primaryAction);
        }}
        className="rounded-l-full border border-r-0 border-neutral-200 bg-white px-2 py-1 text-[10px] font-semibold text-red-600 shadow-sm transition hover:bg-neutral-100"
      >
        {primaryAction.label}
      </button>

      <button
        type="button"
        title="文字色"
        onMouseDown={(event) => {
          event.preventDefault();
          onToggle();
        }}
        className={[
          "rounded-r-full border px-1.5 py-1 text-[10px] font-semibold shadow-sm transition",
          open
            ? "border-neutral-400 bg-neutral-800 text-white"
            : "border-neutral-200 bg-white text-neutral-500 hover:bg-neutral-100",
        ].join(" ")}
        aria-expanded={open}
      >
        ▾
      </button>

      {open ? (
        <div className="absolute left-0 top-full z-50 mt-1 w-40 rounded-xl border border-neutral-200 bg-white p-2 shadow-lg">
          <div className="grid grid-cols-4 gap-2">
            {colorActions
              .filter((action) => action.color !== null)
              .map((action) => (
                <button
                  key={getActionKey(action)}
                  type="button"
                  title={action.title ?? action.label}
                  aria-label={action.label}
                  onMouseDown={(event) => {
                    event.preventDefault();
                    onSelect(action);
                  }}
                  className="h-7 w-7 rounded-full border border-black/10 shadow-sm ring-offset-2 hover:ring-2 hover:ring-neutral-300"
                  style={{ backgroundColor: action.swatch }}
                />
              ))}
          </div>

          {colorActions.some((action) => action.color === null) ? (
            <button
              type="button"
              onMouseDown={(event) => {
                event.preventDefault();
                const clearAction = colorActions.find((action) => action.color === null);
                if (clearAction) onSelect(clearAction);
              }}
              className="mt-2 w-full rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-neutral-500 hover:bg-neutral-100"
            >
              標準に戻す
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function HighlightToolbarControl({
  open, onToggle, onSelect,
}: {
  open: boolean;
  onToggle: () => void;
  onSelect: (action: RichTextInlineMenuAction) => void;
}) {
  const { locale } = usePreferredUiLocale("ja");
  const copy = textHighlightCopy[locale];
  const [alignRight, setAlignRight] = useState(false);
  return (
    <div className="relative">
      <button type="button" title={copy.title} aria-label={copy.title} aria-expanded={open}
        onMouseDown={event => { event.preventDefault(); setAlignRight(event.currentTarget.getBoundingClientRect().left + 160 > window.innerWidth - 8); onToggle(); }}
        className="flex items-center gap-1 rounded-full border border-neutral-200 bg-white px-2 py-1 text-[10px] font-semibold text-neutral-600 shadow-sm hover:bg-neutral-100">
        <span aria-hidden="true" className="rounded-sm bg-[#fff1a0] px-0.5 font-semibold text-neutral-700">A</span> ▾
      </button>
      {open ? (
        <div className={`absolute ${alignRight ? "right-0" : "left-0"} top-full z-50 mt-1 w-40 rounded-xl border border-neutral-200 bg-white p-2 shadow-lg`}>
          <div className="grid grid-cols-4 gap-2">
            {TEXT_HIGHLIGHT_NAMES.map((background, i) => (
              <button key={background} type="button" title={copy.colors[i]} aria-label={copy.colors[i]}
                onMouseDown={event => { event.preventDefault(); onSelect({kind:"highlight",background,label:copy.colors[i]}); }}
                className="h-7 w-7 rounded-md border border-black/10 ring-offset-2 hover:ring-2 hover:ring-neutral-300"
                style={{backgroundColor: TEXT_HIGHLIGHT_HEX[background]}} />
            ))}
          </div>
          <button type="button" title={copy.clear}
            onMouseDown={event => { event.preventDefault(); onSelect({kind:"highlight",background:null,label:copy.clear}); }}
            className="mt-2 w-full rounded-lg px-2 py-1.5 text-left text-[11px] font-semibold text-neutral-500 hover:bg-neutral-100">
            {copy.clear}
          </button>
        </div>
      ) : null}
    </div>
  );
}

function ToolbarDropdown({
  label,
  title,
  open,
  actions,
  onToggle,
  onSelect,
}: {
  label: string;
  title?: string;
  open: boolean;
  actions: RichTextInlineMenuAction[];
  onToggle: () => void;
  onSelect: (
    action: RichTextInlineMenuAction,
  ) => void;
}) {
  return (
    <div className="relative">
      <button
        type="button"
        title={title}
        aria-label={title}
        onMouseDown={(event) => {
          event.preventDefault();
          onToggle();
        }}
        className={[
          "rounded-full border px-2 py-1 text-[10px] font-semibold shadow-sm transition",
          open
            ? "border-neutral-400 bg-neutral-800 text-white"
            : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-100",
        ].join(" ")}
        aria-expanded={open}
      >
        {label} ▾
      </button>

      {open ? (
        <div className="absolute left-1/2 top-full z-50 mt-1 min-w-32 -translate-x-1/2 rounded-xl border border-neutral-200 bg-white p-1 shadow-lg">
          {actions.map((action) => (
            <button
              key={getActionKey(action)}
              type="button"
              title={action.title}
              onMouseDown={(event) => {
                event.preventDefault();
                onSelect(action);
              }}
              className="block w-full rounded-lg px-3 py-2 text-left text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
            >
              {action.label}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function ToolbarButton({
  action,
  onSelect,
  active = false,
}: {
  action: RichTextInlineMenuAction;
  onSelect: (
    action: RichTextInlineMenuAction,
  ) => void;
  active?: boolean;
}) {
  const emphasized =
    action.kind === "link" ||
    action.kind === "panel";

  const disabled = (action.kind === "undo" || action.kind === "redo") && action.disabled;
  const editingAction = action.kind === "undo" || action.kind === "redo" || action.kind === "clearFormat" || (action.kind === "format" && action.format === "strikethrough");
  return (
    <button
      type="button"
      title={action.title}
      disabled={disabled}
      aria-label={editingAction ? action.title : undefined}
      onClick={event => { if (editingAction && event.detail === 0 && !disabled) onSelect(action); }}
      onMouseDown={(event) => {
        event.preventDefault();
        if (!disabled) onSelect(action);
      }}
      className={[
        "rounded-full border px-2 py-1 text-[10px] font-semibold shadow-sm transition disabled:opacity-35 disabled:cursor-default",
        active
          ? "border-neutral-400 bg-neutral-800 text-white"
          : emphasized
            ? "border-neutral-300 bg-white text-neutral-700 hover:bg-neutral-100"
            : "border-neutral-200 bg-white text-neutral-600 hover:bg-neutral-100 hover:text-neutral-800",
      ].join(" ")}
    >
      {action.kind === "format" && action.format === "italic" ? <em>{action.label}</em> : action.kind === "format" && action.format === "underline" ? <u>{action.label}</u> : action.kind === "format" && action.format === "strikethrough" ? <s>{action.label}</s> : action.label}
    </button>
  );
}

function filterPanelActions(
  actions: RichTextInlineMenuAction[],
  allowedTags: Set<PanelizeTag>,
): RichTextInlineMenuAction[] {
  return actions.filter(
    (
      action,
    ): action is Extract<
      RichTextInlineMenuAction,
      { kind: "panel" }
    > =>
      action.kind === "panel" &&
      allowedTags.has(action.tag),
  );
}

function getActionKey(
  action: RichTextInlineMenuAction,
): string {
  if (action.kind === "highlight") return `highlight-${action.background ?? "none"}`;
  if (action.kind === "size") return `size-${action.size}`;
  if (action.kind === "alignment") return `alignment-${action.alignment}`;
  if (action.kind === "block") {
    return `block-${action.block}`;
  }

  if (action.kind === "format") {
    return `format-${action.format}`;
  }

  if (action.kind === "panel") {
    return `panel-${action.tag}`;
  }

  if (action.kind === "color") {
    return `color-${action.color ?? "default"}`;
  }

  return action.kind;
}
