"use client";

import { useEffect, useRef, useState } from "react";
import type { PanelEditorProps } from "../panelDefinitionTypes";
import { RichTextField } from "../richText/RichTextField";
import type { ListPanelData } from "./parseListPanel";
import { serializeListPanel } from "./serializeListPanel";
import { listMarkerText, normalizeListMarker } from "./listMarker";
import { listMarkerCopy } from "./listMarkerCopy";
import { listEditingCopy } from "./listEditingCopy";
import { listDesignCopy } from "./listDesignCopy";
import { LIST_SIZES, LIST_SPACINGS, listFontSize, listSpacingClass, normalizeListDesign, type ListDesign, type ListSize, type ListSpacing } from "./listDesign";
import {
  normalizeListLevels, optionalListLevels, listSiblingNumbers, subtreeEnd,
  siblingIndex, moveListSubtree, indentListSubtree, deleteListRow,
  parseBulkListLines, MAX_BULK_LIST_CHARS, type ListRow,
} from "./listHierarchy";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";

const LIST_VARIANTS = ["", "light", "warning", "info", "success", "danger", "primary", "secondary", "dark"] as const;
const SELECT_CLASS = "min-w-0 w-full rounded-md border border-neutral-200 bg-white px-2 py-1.5 text-xs text-neutral-800";

type DraftRow = ListRow & { id: number };
type Draft = Omit<ListPanelData, "items" | "levels"> & { rows: DraftRow[] };

function toData(draft: Draft): ListPanelData {
  const { rows, ...settings } = draft;
  return { ...settings, items: rows.map(row => row.text),
    levels: optionalListLevels(rows.map(row => row.level), rows.length) };
}

export function ListPanelEditor({ data, onChangeRaw }: PanelEditorProps<ListPanelData>) {
  const { locale } = usePreferredUiLocale("ja");
  const copy = listMarkerCopy[locale];
  const edit = listEditingCopy[locale];
  const designCopy = listDesignCopy[locale];
  const nextId = useRef(0);
  const makeDraft = ({ items, levels, ...settings }: ListPanelData): Draft => {
    const normalized = normalizeListLevels(levels, items.length);
    return { ...settings, rows: items.map((text, i) => ({ text, level: normalized[i], id: nextId.current++ })) };
  };
  const [draftData, setDraftData] = useState<Draft>(() => makeDraft(data));
  const draftRef = useRef(draftData);
  const lastCommitted = useRef(serializeListPanel(data));
  const [focusId, setFocusId] = useState<number | null>(null);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkText, setBulkText] = useState("");
  const [bulkError, setBulkError] = useState(false);
  const dragId = useRef<number | null>(null);
  const [dropTarget, setDropTarget] = useState<{ id: number; after: boolean } | null>(null);
  const incoming = serializeListPanel(data);

  useEffect(() => {
    // The parent echoes serialized edits. Keep local empty rows and editor IDs.
    if (incoming === lastCommitted.current || incoming === serializeListPanel(toData(draftRef.current))) return;
    const next = makeDraft(data);
    draftRef.current = next;
    lastCommitted.current = incoming;
    setDraftData(next);
    setFocusId(null);
  }, [incoming]);

  const apply = (next: Draft, save = true) => {
    draftRef.current = next;
    setDraftData(next);
    if (save) {
      const raw = serializeListPanel(toData(next));
      if (raw !== lastCommitted.current) {
        lastCommitted.current = raw;
        onChangeRaw?.(raw);
      }
    }
  };
  const updateAndCommitData = (partial: Partial<Draft>) => apply({ ...draftRef.current, ...partial });
  const updateRows = (rows: DraftRow[]) => {
    if (rows !== draftRef.current.rows) updateAndCommitData({ rows });
  };
  const findIndex = (id: number) => draftRef.current.rows.findIndex(row => row.id === id);
  const updateItem = (id: number, text: string) =>
    updateRows(draftRef.current.rows.map(row => row.id === id ? { ...row, text } : row));
  const addItem = (afterId?: number) => {
    const rows = [...draftRef.current.rows];
    const index = afterId === undefined ? -1 : findIndex(afterId);
    const row: DraftRow = { id: nextId.current++, text: "", level: rows[index]?.level ?? 0 };
    rows.splice(index < 0 ? rows.length : subtreeEnd(rows, index), 0, row);
    updateRows(rows);
    setFocusId(row.id);
  };
  const moveItem = (id: number, direction: "up" | "down") => {
    const rows = draftRef.current.rows, index = findIndex(id);
    const target = siblingIndex(rows, index, direction);
    if (target >= 0) updateRows(moveListSubtree(rows, index, target, direction === "down"));
  };
  const changeIndent = (id: number, delta: 1 | -1) => {
    const rows = draftRef.current.rows, next = indentListSubtree(rows, findIndex(id), delta);
    if (next === rows) return false;
    updateRows(next);
    return true;
  };
  const appendBulk = () => {
    const lines = parseBulkListLines(bulkText);
    if (!lines?.length) { setBulkError(true); return; }
    const added: DraftRow[] = lines.map(text => ({ text, level: 0, id: nextId.current++ }));
    updateRows([...draftRef.current.rows, ...added]);
    setFocusId(added[0].id);
    setBulkText("");
    setBulkError(false);
    setBulkOpen(false);
  };
  const clearDrag = () => { dragId.current = null; setDropTarget(null); };
  const numbers = listSiblingNumbers(draftData.rows);
  const classes = listDirectEditClasses(draftData.variant);
  const design = draftData.design;
  const changeDesign = (partial: Partial<ListDesign>) =>
    updateAndCommitData({ design: normalizeListDesign({ ...draftRef.current.design, ...partial }) });
  const itemFontSize = listFontSize(design?.textSize, 14);
  const sizeControl = (field: "textSize" | "titleSize", label: string) => (
    <label className="min-w-0">
      <span className="mb-1 block">{label}</span>
      <select aria-label={label} className={SELECT_CLASS} value={design?.[field] ?? "100"}
        onChange={event => changeDesign({ [field]: event.target.value === "100" ? undefined : event.target.value as ListSize })}>
        {LIST_SIZES.map(size => <option key={size} value={size}>{size}%</option>)}
      </select>
    </label>
  );

  return (
    <div className={["shadow-sm", classes.bg].join(" ")}>
      <input
        value={draftData.title}
        onChange={event => apply({ ...draftRef.current, title: event.target.value }, false)}
        onBlur={() => apply(draftRef.current)}
        className={["mb-2 w-full border-0 bg-transparent p-0 text-base font-semibold outline-none placeholder:opacity-50", classes.text].join(" ")}
        style={design?.titleSize ? { fontSize: listFontSize(design.titleSize, 16) } : undefined}
        placeholder={edit.title}
      />

      <div data-list-editor-items className={listSpacingClass(design?.spacing, true)}>
        {draftData.rows.map((row, index) => (
          <div key={row.id} data-list-row data-list-level={row.level}
            style={{ marginInlineStart: row.level * 18 }}
            className={["group flex items-start gap-1 border-y border-transparent",
              dropTarget?.id === row.id ? (dropTarget.after ? "border-b-sky-500" : "border-t-sky-500") : ""].join(" ")}
            onDragOver={event => {
              if (dragId.current === null || dragId.current === row.id) return;
              const bounds = event.currentTarget.getBoundingClientRect();
              const after = event.clientY > bounds.top + bounds.height / 2;
              const rows = draftRef.current.rows;
              if (moveListSubtree(rows, findIndex(dragId.current), findIndex(row.id), after) === rows) {
                setDropTarget(null); return;
              }
              event.preventDefault();
              event.dataTransfer.dropEffect = "move";
              setDropTarget({ id: row.id, after });
            }}
            onDrop={event => {
              if (dragId.current === null) return;
              event.preventDefault();
              const bounds = event.currentTarget.getBoundingClientRect();
              const rows = draftRef.current.rows;
              updateRows(moveListSubtree(rows, findIndex(dragId.current), findIndex(row.id), event.clientY > bounds.top + bounds.height / 2));
              clearDrag();
            }}>
            <span draggable onDragStart={event => {
              dragId.current = row.id;
              event.dataTransfer.effectAllowed = "move";
              event.dataTransfer.setData("text/plain", "parari-list-item");
            }} onDragEnd={clearDrag} aria-label={edit.drag} title={edit.drag}
              className="mt-2 cursor-grab select-none text-xs text-neutral-400 sm:opacity-0 sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">⠿</span>
            {draftData.marker !== "none" && <span data-list-editor-marker className={["mt-2.5 shrink-0 text-sm tabular-nums", classes.text].join(" ")} style={itemFontSize ? {fontSize: itemFontSize} : undefined} aria-hidden="true">{listMarkerText(draftData.marker, numbers[index] - 1)}</span>}
            <div className="min-w-0 flex-1" onKeyDownCapture={event => {
              if (event.key !== "Tab" || event.altKey || event.ctrlKey || event.metaKey || event.nativeEvent.isComposing ||
                !(event.target instanceof Element) || !event.target.closest('[contenteditable="true"]')) return;
              if (changeIndent(row.id, event.shiftKey ? -1 : 1)) {
                event.preventDefault();
                event.stopPropagation();
              }
            }}>
              <RichTextField value={row.text} onChange={value => updateItem(row.id, value)}
                onEnter={() => addItem(row.id)} autoFocus={focusId === row.id}
                placeholder={edit.item + " " + (index + 1)} minHeightClassName="min-h-[32px]"
                borderless inlineOnly contentFontSize={itemFontSize} />
            </div>
            <div className="mt-1 flex flex-wrap justify-end sm:opacity-0 transition sm:group-hover:opacity-100 sm:group-focus-within:opacity-100">
              <button type="button" aria-label={edit.outdent} title={edit.outdent} onClick={() => changeIndent(row.id, -1)} disabled={indentListSubtree(draftData.rows, index, -1) === draftData.rows} className="px-1 text-xs text-neutral-400 disabled:opacity-20">⇤</button>
              <button type="button" aria-label={edit.indent} title={edit.indent} onClick={() => changeIndent(row.id, 1)} disabled={indentListSubtree(draftData.rows, index, 1) === draftData.rows} className="px-1 text-xs text-neutral-400 disabled:opacity-20">⇥</button>
              <button type="button" aria-label={edit.up} title={edit.up} onClick={() => moveItem(row.id, "up")} disabled={siblingIndex(draftData.rows, index, "up") < 0} className="px-1 text-xs text-neutral-400 disabled:opacity-20">↑</button>
              <button type="button" aria-label={edit.down} title={edit.down} onClick={() => moveItem(row.id, "down")} disabled={siblingIndex(draftData.rows, index, "down") < 0} className="px-1 text-xs text-neutral-400 disabled:opacity-20">↓</button>
              <button type="button" aria-label={edit.remove} title={edit.remove} onClick={() => updateRows(deleteListRow(draftRef.current.rows, findIndex(row.id)))} className="px-1 text-xs text-neutral-400 hover:text-rose-600">×</button>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-2 flex flex-wrap gap-3 text-xs font-bold text-neutral-400">
        <button type="button" onClick={() => addItem()} className="hover:text-neutral-700">＋ {edit.item}</button>
        <button type="button" onClick={() => { setBulkOpen(open => !open); setBulkError(false); }} aria-expanded={bulkOpen} className="hover:text-neutral-700">{edit.bulk}</button>
      </div>
      {bulkOpen && <div className="mt-2 space-y-2 text-xs text-neutral-600">
        <label className="block">
          <span>{edit.bulkHint}</span>
          <textarea value={bulkText} onChange={event => { setBulkText(event.target.value); setBulkError(false); }}
            maxLength={MAX_BULK_LIST_CHARS + 1} rows={4} className="mt-1 block w-full rounded border border-neutral-200 bg-white p-2 text-sm" />
        </label>
        {bulkError && <div role="alert" className="text-rose-600">{edit.invalid}</div>}
        <div className="flex gap-3">
          <button type="button" className="rounded border border-neutral-300 bg-white px-3 py-1" onClick={appendBulk}>{edit.apply}</button>
          <button type="button" onClick={() => { setBulkOpen(false); setBulkText(""); setBulkError(false); }}>{edit.cancel}</button>
        </div>
      </div>}

      <details className="mt-3 text-xs text-neutral-500">
        <summary className="cursor-pointer select-none font-bold">{copy[0]}</summary>
        <div className="mt-2 grid grid-cols-2 gap-2 rounded-md border border-neutral-200 bg-white p-2 sm:grid-cols-3">
          <label className="min-w-0">
            <span className="mb-1 block">{copy[1]}</span>
            <select aria-label={copy[1]} className={SELECT_CLASS} value={draftData.marker ?? ""}
              onChange={event => updateAndCommitData({ marker: normalizeListMarker(event.target.value) })}>
              <option value="">{copy[2]}</option>
              <option value="number">{copy[3]}</option>
              <option value="check">{copy[4]}</option>
              <option value="none">{copy[5]}</option>
            </select>
          </label>
          <label className="min-w-0">
            <span className="mb-1 block">{designCopy.spacing}</span>
            <select aria-label={designCopy.spacing} className={SELECT_CLASS} value={design?.spacing ?? "standard"}
              onChange={event => changeDesign({ spacing: event.target.value === "standard" ? undefined : event.target.value as ListSpacing })}>
              {LIST_SPACINGS.map((spacing, i) => <option key={spacing} value={spacing}>{designCopy.spacings[i]}</option>)}
            </select>
          </label>
          {sizeControl("textSize", designCopy.textSize)}
          {sizeControl("titleSize", designCopy.titleSize)}
          <label className="min-w-0">
            <span className="mb-1 block">{copy[6]}</span>
            <div className="flex items-center gap-1">
              <span aria-hidden="true" className={"h-5 w-5 shrink-0 rounded border border-neutral-300 " + classes.bg}/>
              <select aria-label={copy[6]} className={SELECT_CLASS} value={draftData.variant ?? ""}
                onChange={event => updateAndCommitData({ variant: event.target.value })}>
                {LIST_VARIANTS.map((variant,i) => <option key={variant} value={variant}>{designCopy.colors[i]}</option>)}
              </select>
            </div>
          </label>
          {design && <button type="button" className="col-span-2 text-left text-xs text-neutral-600 underline sm:col-span-3"
            onClick={() => updateAndCommitData({ design: undefined })}>{designCopy.reset}</button>}
        </div>
      </details>
    </div>
  );
}

function listDirectEditClasses(variant?: string) {
  switch (variant) {
    case "primary": return { border: "border-blue-200", bg: "bg-blue-50", text: "text-blue-800" };
    case "success": return { border: "border-green-200", bg: "bg-green-50", text: "text-green-800" };
    case "danger": return { border: "border-red-200", bg: "bg-red-50", text: "text-red-800" };
    case "warning": return { border: "border-yellow-200", bg: "bg-yellow-50", text: "text-yellow-900" };
    case "info": return { border: "border-cyan-200", bg: "bg-cyan-50", text: "text-cyan-800" };
    case "dark": return { border: "border-neutral-300", bg: "bg-neutral-100", text: "text-neutral-900" };
    case "light": return { border: "border-neutral-200", bg: "bg-white", text: "text-neutral-700" };
    default: return { border: "border-neutral-200", bg: "bg-neutral-50", text: "text-neutral-700" };
  }
}
