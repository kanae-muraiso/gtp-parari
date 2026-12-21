// src/components/parari/panels/richText/RichTextInlineInsertMenu.tsx
// PARARI RichTextPanel: active text panel secondary toolbar
// 2026/08/04 8:42

// src/components/parari/panels/richText/RichTextInlineInsertMenu.tsx
// PARARI RichTextPanel: active text panel secondary toolbar
// - よく使う太字・履歴・画像・リンクは直接操作、他は小型プルダウン
// - VIDEO / AUDIO / YOUTUBEは「メディア」
// - NOTICE等は「パネル」
// - PAGEは「区切り」
// - パネル間挿入メニューと同じ小型ボタンサイズ

"use client";

import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import type { PanelizeTag } from "@/lib/parari/ssot-v2/patchBlocks";
import type { RichTextColorName } from "@/lib/parari/richText/textColors";

import { TEXT_HIGHLIGHT_NAMES, TEXT_HIGHLIGHT_HEX, type TextHighlightName, type TextSizePercent, type TextAlignment } from "@/lib/parari/richText/textDecorations";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { textHighlightCopy } from "@/lib/parari/i18n/textHighlightCopy";
import { textToolbarCopy } from "@/lib/parari/i18n/textToolbarCopy";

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
  | "heading"
  | "format"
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
  const toolbarRef = useRef<HTMLDivElement>(null);
  const {locale} = usePreferredUiLocale("ja");
  const copy = textToolbarCopy[locale];
  // Full TEXT editors expose the grouped controls; short inline-only fields retain
  // their existing compact direct-format controls and allowed operations.
  const compact = allowHighlight;
  useEffect(() => {
    if (!visible) { setOpenMenu(null); return; }
    if (!openMenu) return;
    const dismissOutside = (event: MouseEvent) => {
      if (!toolbarRef.current?.contains(event.target as Node)) setOpenMenu(null);
    };
    const dismissEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpenMenu(null);
    };
    document.addEventListener("mousedown", dismissOutside);
    document.addEventListener("keydown", dismissEscape);
    return () => {
      document.removeEventListener("mousedown", dismissOutside);
      document.removeEventListener("keydown", dismissEscape);
    };
  }, [visible, openMenu]);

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
      (action.kind !== "alignment" || action.alignment === "left") &&
      (!compact || (
        (action.kind !== "block" || action.block === "h2") &&
        (action.kind !== "format" || action.format === "bold" || action.format === "red") &&
        action.kind !== "clearFormat" && action.kind !== "divider"
      )),
  );

  // Put the split-bold control immediately after heading, before size.
  if (compact) {
    const sizeIndex = visibleTextActions.findIndex(action => action.kind === "size");
    const boldIndex = visibleTextActions.findIndex(action => action.kind === "format" && action.format === "bold");
    if (sizeIndex >= 0 && boldIndex > sizeIndex) {
      const [sizeAction] = visibleTextActions.splice(sizeIndex, 1);
      visibleTextActions.splice(boldIndex, 0, sizeAction);
    }
  }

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
      (action) => action.kind === "splitText" || (compact && action.kind === "divider"),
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
    <div ref={toolbarRef} className={quiet?"sticky top-[calc(var(--parari-focus-topbar-height,20px)+28px)] z-40 mb-2 border-y border-neutral-200 bg-white py-1 [&_button]:shadow-none [&_button]:font-normal [&_button:not([aria-label])]:border-transparent [&_button:not([aria-label])]:bg-white [&_button:not([aria-label])]:text-neutral-500 [&_button:not([aria-label]):hover]:text-neutral-800 [&_button.text-red-600]:!text-[#a36d77] [&_button[aria-expanded=true]]:!bg-neutral-50":"sticky top-[56px] z-40 -mx-3 mb-2 border-b border-neutral-200 bg-neutral-100/95 px-3 py-1 shadow-sm backdrop-blur"}>
      <div data-text-toolbar className="flex w-full max-w-full flex-wrap items-center gap-1 overflow-visible">
          {visibleTextActions.map((action) =>
            action.kind === "size" || action.kind === "alignment" ? (
              <ToolbarDropdown key={action.kind} label={action.kind === "size" ? "A" : "≡"} title={action.kind === "size" ? "文字サイズ" : "文字揃え"} open={openMenu === action.kind} actions={textActions.filter(item => item.kind === action.kind)} onToggle={() => toggleMenu(action.kind)} onSelect={handleAction} />
            ) : compact && action.kind === "block" ? (
              <ToolbarDropdown key="heading" label="H" title={copy.heading} open={openMenu === "heading"}
                actions={textActions.filter(item => item.kind === "block")}
                actionLabel={item => item.kind === "block" ? item.block === "plain" ? copy.plain : item.block.toUpperCase() : item.label}
                onToggle={() => toggleMenu("heading")} onSelect={handleAction} />
            ) : compact && action.kind === "format" && action.format === "bold" ? (
              <ToolbarDropdown key="format" label="B" title={copy.formatting} primaryAction={action} open={openMenu === "format"}
                actions={textActions.filter(item => item.kind === "clearFormat" || (item.kind === "format" && item.format !== "bold" && item.format !== "red"))}
                actionLabel={item => item.kind === "clearFormat" ? `T×  ${item.title}` : item.kind === "format" ? <span className="flex items-center gap-2"><span className="w-4 text-center">{item.format === "italic" ? <em>I</em> : item.format === "underline" ? <u>U</u> : <s>S</s>}</span>{item.format === "italic" ? copy.italic : item.format === "underline" ? copy.underline : item.title}</span> : item.label}
                onToggle={() => toggleMenu("format")} onSelect={handleAction} />
            ) : action.kind === "format" && action.format === "red" ? (
              compact ? <CombinedColorToolbarControl key={getActionKey(action)} primaryAction={action} open={openMenu === "color"}
                colorActions={colorActions} onToggle={() => toggleMenu("color")} onSelect={handleAction} />
              : <ColorToolbarControl key={getActionKey(action)} primaryAction={action} open={openMenu === "color"}
                colorActions={colorActions} onToggle={() => toggleMenu("color")} onSelect={handleAction} />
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
            label={compact ? "…" : "区切り"}
            title={compact ? copy.more : undefined}
            actionLabel={item => item.kind === "divider" ? copy.divider : item.label}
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

// Measure the popup itself: the grouped palettes can be wider than the
// trigger, particularly at either edge of a mobile toolbar.
function ToolbarPopup({children, className = ""}: {children: ReactNode; className?: string}) {
  const popupRef = useRef<HTMLDivElement>(null);
  const [left, setLeft] = useState(0);
  useLayoutEffect(() => {
    const place = () => {
      const popup = popupRef.current;
      const anchor = popup?.parentElement;
      if (!popup || !anchor) return;
      const rect = anchor.getBoundingClientRect();
      const width = popup.getBoundingClientRect().width;
      const x = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
      setLeft(x - rect.left);
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, []);
  return <div ref={popupRef} data-toolbar-popup style={{left}} className={`absolute top-full z-50 mt-1 max-w-[calc(100vw-16px)] rounded-xl border border-neutral-200 bg-white shadow-lg ${className}`}>{children}</div>;
}

function CombinedColorToolbarControl({
  primaryAction, open, colorActions, onToggle, onSelect,
}: {
  primaryAction: Extract<RichTextInlineMenuAction, {kind:"format"}>;
  open: boolean;
  colorActions: Array<Extract<RichTextInlineMenuAction, {kind:"color"}>>;
  onToggle: () => void;
  onSelect: (action: RichTextInlineMenuAction) => void;
}) {
  const {locale} = usePreferredUiLocale("ja");
  const highlight = textHighlightCopy[locale];
  const copy = textToolbarCopy[locale];
  const clearColor = colorActions.find(action => action.color === null);
  return (
    <div className="relative">
      <button type="button" title={copy.colors} aria-label={copy.colors} aria-expanded={open}
        onMouseDown={event => {event.preventDefault(); onToggle();}}
        onClick={event => {if (event.detail === 0) onToggle();}}
        className="rounded-full border border-neutral-300 bg-white px-2 py-1 text-[10px] font-semibold text-neutral-600 shadow-sm hover:bg-neutral-100">
        <span className="text-red-600">{locale === "ja" || locale.startsWith("zh") ? "色" : "A"}</span> ▾
      </button>
      {open ? (
        <ToolbarPopup className="w-44 p-2">
          <div role="group" aria-label={copy.foreground}>
            <div className="mb-1 text-[11px] font-semibold text-neutral-600">{copy.foreground}</div>
            <div className="grid grid-cols-4 gap-2">
              {colorActions.filter(action => action.color !== null).map(action => (
                <button key={getActionKey(action)} type="button" title={action.color === "red" ? copy.setRed : action.title ?? action.label} aria-label={action.color === "red" ? copy.setRed : action.label}
                  onMouseDown={event => {event.preventDefault(); onSelect(action);}}
                  onClick={event => {if (event.detail === 0) onSelect(action);}}
                  className="h-7 w-7 rounded-full border border-black/10 ring-offset-2 hover:ring-2 hover:ring-neutral-300" style={{backgroundColor:action.swatch}} />
              ))}
            </div>
            <button type="button" title={primaryAction.title} className="mt-1 block w-full rounded-lg px-2 py-1 text-left text-[11px] font-semibold text-red-600 hover:bg-neutral-100"
              onMouseDown={event => {event.preventDefault(); onSelect(primaryAction);}} onClick={event => {if (event.detail === 0) onSelect(primaryAction);}}>{copy.toggleRed}</button>
            {clearColor ? <button type="button" title={clearColor.title} className="block w-full rounded-lg px-2 py-1 text-left text-[11px] text-neutral-500 hover:bg-neutral-100"
              onMouseDown={event => {event.preventDefault(); onSelect(clearColor);}} onClick={event => {if (event.detail === 0) onSelect(clearColor);}}>{copy.resetColor}</button> : null}
          </div>
          <div role="group" aria-label={highlight.title} className="mt-2 border-t border-neutral-200 pt-2">
            <div className="mb-1 text-[11px] font-semibold text-neutral-600">{highlight.title}</div>
            <div className="grid grid-cols-4 gap-2">
              {TEXT_HIGHLIGHT_NAMES.map((background, i) => {
                const action = {kind:"highlight" as const, background, label:highlight.colors[i]};
                return <button key={background} type="button" title={action.label} aria-label={action.label}
                  onMouseDown={event => {event.preventDefault(); onSelect(action);}}
                  onClick={event => {if (event.detail === 0) onSelect(action);}}
                  className="h-7 w-7 rounded-md border border-black/10 ring-offset-2 hover:ring-2 hover:ring-neutral-300" style={{backgroundColor:TEXT_HIGHLIGHT_HEX[background]}} />;
              })}
            </div>
            <button type="button" title={highlight.clear} className="mt-1 w-full rounded-lg px-2 py-1 text-left text-[11px] text-neutral-500 hover:bg-neutral-100"
              onMouseDown={event => {event.preventDefault(); onSelect({kind:"highlight",background:null,label:highlight.clear});}}
              onClick={event => {if (event.detail === 0) onSelect({kind:"highlight",background:null,label:highlight.clear});}}>{highlight.clear}</button>
          </div>
        </ToolbarPopup>
      ) : null}
    </div>
  );
}

function ToolbarDropdown({
  label, title, open, actions, onToggle, onSelect, primaryAction, actionLabel,
}: {
  label: string;
  title?: string;
  open: boolean;
  actions: RichTextInlineMenuAction[];
  onToggle: () => void;
  onSelect: (action: RichTextInlineMenuAction) => void;
  primaryAction?: RichTextInlineMenuAction;
  actionLabel?: (action: RichTextInlineMenuAction) => ReactNode;
}) {
  return (
    <div className="relative flex">
      {primaryAction ? (
        <button type="button" title={primaryAction.title} aria-label={primaryAction.title}
          onMouseDown={event => {event.preventDefault(); onSelect(primaryAction);}}
          onClick={event => {if (event.detail === 0) onSelect(primaryAction);}}
          className="rounded-l-full border border-r-0 border-neutral-300 bg-white px-2 py-1 text-[10px] !font-semibold text-neutral-600 hover:bg-neutral-100">
          {primaryAction.label}
        </button>
      ) : null}
      <button type="button" title={title} aria-label={title} aria-expanded={open}
        onMouseDown={event => {event.preventDefault(); onToggle();}}
        onClick={event => {if (event.detail === 0) onToggle();}}
        className={[
          primaryAction ? "rounded-r-full px-1.5" : "rounded-full px-2",
          "border py-1 text-[10px] font-semibold shadow-sm transition",
          open ? "border-neutral-400 bg-neutral-800 text-white" : "border-neutral-300 bg-white text-neutral-600 hover:bg-neutral-100",
        ].join(" ")}>
        {primaryAction ? "▾" : `${label} ▾`}
      </button>
      {open ? (
        <ToolbarPopup className="min-w-32 w-max p-1">
          {actions.map(action => (
            <button key={getActionKey(action)} type="button" title={action.title}
              onMouseDown={event => {event.preventDefault(); onSelect(action);}}
              onClick={event => {if (event.detail === 0) onSelect(action);}}
              className="block w-full rounded-lg px-3 py-2 text-left text-[11px] font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900">
              {actionLabel ? actionLabel(action) : action.label}
            </button>
          ))}
        </ToolbarPopup>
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
