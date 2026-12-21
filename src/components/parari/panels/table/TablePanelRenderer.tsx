// src/components/parari/panels/table/TablePanelRenderer.tsx
// PART: Semantic, escaped table display shared by editor and reader.
import type { PanelRendererProps } from "../panelDefinitionTypes";
import type { TablePanelData } from "./tableSsot";
import { columnPercentages } from "./tableLayout";
import { tableCellDisplayStyle } from "./tableCellStyles";

export function TablePanelRenderer({ data }: PanelRendererProps<TablePanelData>) {
  const widths = columnPercentages(data.columnWidths, data.rows[0]?.length ?? 1);
  const style = (r: number, c: number) => tableCellDisplayStyle(data, r, c);
  return <div className="max-w-full overflow-x-auto" tabIndex={0} role="region" aria-label={data.caption || "表"}>
    <table className="w-full border-collapse text-left text-sm" style={widths ? {tableLayout: "fixed", minWidth: widths.length * 64} : undefined}>
      {data.caption ? <caption className="mb-2 text-left font-semibold whitespace-pre-wrap">{data.caption}</caption> : null}
      {widths && <colgroup>{widths.map((width, i) => <col key={i} style={{width: `${width}%`}}/>)}</colgroup>}
      {data.header ? <thead><tr>{data.rows[0]?.map((cell, col) => <th key={col} scope="col" style={style(0, col)} className="border border-neutral-300 parari-tone-border-neutral-300 bg-neutral-100 parari-tone-bg-neutral-100 px-3 py-2 whitespace-pre-wrap break-words">{cell}</th>)}</tr></thead> : null}
      <tbody>{data.rows.slice(data.header ? 1 : 0).map((row, index) => <tr key={index}>{row.map((cell, col) => <td key={col} style={style(index + (data.header ? 1 : 0), col)} className="border border-neutral-300 parari-tone-border-neutral-300 px-3 py-2 whitespace-pre-wrap break-words">{cell}</td>)}</tr>)}</tbody>
    </table>
  </div>;
}
