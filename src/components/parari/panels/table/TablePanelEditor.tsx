// src/components/parari/panels/table/TablePanelEditor.tsx
// PART: Direct cell editing with explicit row and column operations.
"use client";
import { useRef, useState, type ClipboardEvent, type PointerEvent } from "react";
import type { PanelEditorProps } from "../panelDefinitionTypes";
import { usePreferredUiLocale } from "@/components/parari/settings/PreferredUiLocale";
import { serializeTablePanel, type TablePanelData } from "./tableSsot";
import { cellAlignment, changeTableStructure, columnPercentages, resizeColumnPair, widthWeights, type TableCellAlignment } from "./tableLayout";
import { tableLayoutCopy } from "./tableLayoutCopy";
import { TableStyleControls } from "./TableStyleControls";
import { tableCellBoxStyle, tableCellTextStyle } from "./tableCellStyles";
import { TableGridControls } from "./TableGridControls";
import { tableGridCopy } from "./tableGridCopy";
import { moveTableAxis, parseTableGrid, prepareTablePaste, spreadsheetClipboardGrid, type TablePasteError, type TablePasteResult } from "./tableGridOperations";

type ColumnDrag = { pointerId: number; col: number; startX: number; width: number; weights: number[] };

export function TablePanelEditor({ data, onChangeRaw }: PanelEditorProps<TablePanelData>) {
  const {locale} = usePreferredUiLocale("ja");
  const copy = tableLayoutCopy[locale];
  const [selected, setSelected] = useState({ row: 0, col: 0 });
  const [draftWidths, setDraftWidths] = useState<number[]>();
  const [pasteError, setPasteError] = useState<TablePasteError>();
  const drag = useRef<ColumnDrag | null>(null);
  const table = useRef<HTMLTableElement>(null);
  const count = data.rows[0].length;
  const row = Math.min(selected.row, data.rows.length - 1);
  const col = Math.min(selected.col, count - 1);
  const update = (next: TablePanelData) => onChangeRaw?.(serializeTablePanel(next));
  const widths = columnPercentages(draftWidths ?? data.columnWidths, count);
  const gridCopy = tableGridCopy[locale];
  const paste = (result: TablePasteResult, r: number, c: number): boolean => {
    setPasteError(undefined);
    if (result.ok === false) {setPasteError(result.error);return false;}
    const prepared = prepareTablePaste(data,r,c,result.rows);
    if (!prepared) {setPasteError("tooLarge");return false;}
    if (prepared.overwritten && !window.confirm(gridCopy[13].replace("{n}",String(prepared.overwritten)))) return false;
    setSelected({row:r,col:c});
    update(prepared.data);
    return true;
  };
  const pasteFromCell = (e: ClipboardEvent<HTMLTextAreaElement>, r: number, c: number) => {
    const result = spreadsheetClipboardGrid(e.clipboardData.getData("text/plain"), e.clipboardData.getData("text/html"));
    if (!result) return; // Preserve regular single-cell / multiline text editing.
    e.preventDefault();
    e.stopPropagation();
    paste(result,r,c);
  };
  const move = (axis: "row" | "col", offset: -1 | 1) => {
    const from = axis === "row" ? row : col;
    const to = from + offset;
    const next = moveTableAxis(data,axis,from,to);
    if (next === data) return;
    setSelected(axis === "row" ? {row:to,col} : {row,col:to});
    update(next);
  };
  const remove = (axis: "row" | "col") => {
    const cells = axis === "row" ? data.rows[row] : data.rows.map(r => r[col]);
    if (cells.some(cell => cell.length > 0) && !window.confirm(`${axis === "row" ? "行" : "列"}の内容も削除しますか？`)) return;
    update(changeTableStructure(data, axis, axis === "row" ? row : col, "remove"));
  };
  const align = (alignment: TableCellAlignment) => update({
    ...data, cellAlignments: data.rows.map((cells, r) => cells.map((_, c) =>
      r === row && c === col ? alignment : cellAlignment(data, r, c))),
  });
  const measure = () => {
    const sizes = Array.from(table.current?.rows[0]?.cells ?? [], cell => cell.getBoundingClientRect().width);
    const measuredWidth = sizes.reduce((a, b) => a + b, 0);
    const weights = widthWeights(data.columnWidths ?? (sizes.length === count && sizes.every(w => w > 0) ? sizes : Array(count).fill(1)));
    return {weights, width: measuredWidth || table.current?.getBoundingClientRect().width || count * 128};
  };
  const resized = (active: ColumnDrag, x: number) => {
    const total = active.weights.reduce((a, b) => a + b, 0);
    return resizeColumnPair(active.weights, active.col, (x - active.startX) / active.width * total, Math.ceil(40 / active.width * total));
  };
  const startResize = (e: PointerEvent<HTMLButtonElement>, c: number) => {
    if (e.button !== 0 || drag.current) return;
    e.preventDefault();
    const {weights, width} = measure();
    drag.current = {pointerId: e.pointerId, col: c, startX: e.clientX, width, weights};
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const moveResize = (e: PointerEvent<HTMLButtonElement>) => {
    const active = drag.current;
    if (active?.pointerId === e.pointerId) setDraftWidths(resized(active, e.clientX));
  };
  const cancelResize = () => { drag.current = null; setDraftWidths(undefined); };
  const finishResize = (e: PointerEvent<HTMLButtonElement>) => {
    const active = drag.current;
    if (!active || active.pointerId !== e.pointerId) return;
    // Only write the completed gesture to SSOT; a click alone does not change layout.
    if (Math.abs(e.clientX - active.startX) >= 1) update({...data, columnWidths: resized(active, e.clientX)});
    cancelResize();
  };
  const button = "rounded border border-neutral-300 bg-white px-3 py-1.5 text-xs disabled:opacity-40";
  return <div className="space-y-3">
    <input aria-label="表のタイトル" placeholder="表のタイトル（任意）" className="w-full rounded border border-neutral-300 px-3 py-2 text-sm" value={data.caption} onChange={e => update({ ...data, caption: e.target.value })} />
    <div className="flex flex-wrap items-center gap-2">
      <label className="mr-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={data.header} onChange={e => update({ ...data, header: e.target.checked })} />先頭行を見出しにする</label>
      <button type="button" className={button} onClick={() => update(changeTableStructure(data, "row", row, "add"))}>下に行を追加</button>
      <button type="button" className={button} onClick={() => update(changeTableStructure(data, "col", col, "add"))}>右に列を追加</button>
      <button type="button" className={button} disabled={data.rows.length <= 1} onClick={() => remove("row")}>選択行を削除</button>
      <button type="button" className={button} disabled={count <= 1} onClick={() => remove("col")}>選択列を削除</button>
      <TableGridControls row={row} col={col} rows={data.rows.length} cols={count} locale={locale}
        onPaste={(value,delimiter)=>paste(parseTableGrid(value,delimiter),row,col)} onMove={move}/>
      {pasteError && <p className="w-full text-xs text-rose-700" role="alert">{gridCopy[pasteError==="empty"?10:pasteError==="invalid"?11:12]}</p>}
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <p className="mr-1 text-xs text-neutral-500">{row + 1}行・{col + 1}列を選択中</p>
      <div role="group" aria-label={copy[5]} className="inline-flex rounded border border-neutral-300 bg-white">
        {(["left", "center", "right"] as const).map((a, i) => <button type="button" key={a}
          aria-pressed={cellAlignment(data, row, col) === a} className="px-2 py-1 text-xs first:rounded-l last:rounded-r aria-pressed:bg-sky-100"
          onClick={() => align(a)}>{copy[i]}</button>)}
      </div>
      {data.columnWidths && <button type="button" className="px-1 text-xs text-neutral-600 underline" onClick={() => update({...data, columnWidths: undefined})}>{copy[3]}</button>}
      <TableStyleControls data={data} row={row} col={col} locale={locale} onChange={update}/>
    </div>
    <div className="max-w-full overflow-x-auto">
      <table ref={table} className="w-full border-collapse" style={widths ? {tableLayout: "fixed", minWidth: count * 64} : undefined}>
        {widths && <colgroup>{widths.map((width, i) => <col key={i} style={{width: `${width}%`}}/>)}</colgroup>}
        <tbody>{data.rows.map((cells, r) => <tr key={r}>{cells.map((cell, c) => <td key={c} style={tableCellBoxStyle(data, r, c)} className={`relative ${widths ? "" : "min-w-32"} border border-neutral-300 p-0 ${data.header && r === 0 ? "bg-neutral-100 font-semibold" : "bg-white"}`}>
          <textarea aria-label={`${r + 1}行${c + 1}列`} rows={2} value={cell} onFocus={() => setSelected({ row: r, col: c })} onPaste={e=>pasteFromCell(e,r,c)} onChange={e => update({ ...data, rows: data.rows.map((values, i) => i === r ? values.map((value, j) => j === c ? e.target.value : value) : values) })} style={{textAlign: cellAlignment(data, r, c), ...tableCellTextStyle(data, r, c)}} className={`block w-full ${widths ? "min-w-0" : "min-w-32"} resize-y bg-transparent p-2 text-sm outline-none ${r===row&&c===col?"ring-1 ring-inset ring-sky-300":""} focus:ring-2 focus:ring-inset focus:ring-amber-500`} />
          {r === 0 && c < count - 1 && <button type="button" role="separator" aria-orientation="vertical" aria-label={`${copy[4]} ${c + 1}–${c + 2}`} aria-valuenow={Math.round(widths?.[c] ?? 100 / count)}
            title={copy[4]} className="group absolute -right-2 top-0 z-10 flex h-full w-4 touch-none cursor-col-resize items-center justify-center focus-visible:outline-2 focus-visible:outline-sky-500"
            onPointerDown={e => startResize(e, c)} onPointerMove={moveResize} onPointerUp={finishResize} onPointerCancel={cancelResize} onLostPointerCapture={cancelResize}
            onKeyDown={e => {
              if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
              e.preventDefault();
              const {weights, width} = measure();
              const total = weights.reduce((a, b) => a + b, 0);
              update({...data, columnWidths: resizeColumnPair(weights, c, (e.key === "ArrowLeft" ? -1 : 1) * total / 100, Math.ceil(40 / width * total))});
            }}><span aria-hidden="true" className="h-6 w-1 rounded-full bg-sky-300 group-hover:bg-sky-600 group-focus-visible:bg-sky-600"/></button>}
        </td>)}</tr>)}</tbody>
      </table>
    </div>
  </div>;
}
