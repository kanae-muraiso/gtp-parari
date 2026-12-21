// src/components/parari/panels/table/TableStyleControls.tsx
// 2026-12-21 JST
// PART: Compact TABLE style controls; no changes to the cell text or selection.
"use client";
import { useId, useState } from "react";
import type { UiLocale } from "@/lib/parari/i18n/locale";
import { RICH_TEXT_COLOR_HEX } from "@/lib/parari/richText/textColors";
import { TEXT_HIGHLIGHT_HEX } from "@/lib/parari/richText/textDecorations";
import { cellIsBold, changeCellStyle, selectedCellStyle } from "./tableCellStyles";
import { TABLE_BACKGROUND_COLORS, TABLE_TEXT_COLORS, isTableBorderWidth, type TableCellStyle, type TablePanelData } from "./tableSsot";

type Labels = [cell: string, borders: string, bold: string, italic: string, underline: string, strike: string, textColor: string, background: string, width: string, noBorder: string, color: string, defaultValue: string, resetCell: string, resetBorders: string];
type ColorLabels = [black: string, gray: string, red: string, orange: string, yellow: string, green: string, blue: string, purple: string, pink: string];
const copy: Record<UiLocale, Labels> = {
  ja: ["文字・背景", "罫線", "太字", "斜体", "下線", "取り消し線", "文字色", "セルの背景色", "罫線の太さ", "なし", "罫線の色", "標準", "セルの装飾を解除", "罫線を標準に戻す"],
  en: ["Text & background", "Borders", "Bold", "Italic", "Underline", "Strikethrough", "Text color", "Cell background", "Border width", "None", "Border color", "Default", "Clear cell styling", "Reset borders"],
  ko: ["글자·배경", "테두리", "굵게", "기울임", "밑줄", "취소선", "글자 색", "셀 배경색", "테두리 두께", "없음", "테두리 색", "기본값", "셀 서식 지우기", "테두리 초기화"],
  "zh-CN": ["文字与背景", "边框", "粗体", "斜体", "下划线", "删除线", "文字颜色", "单元格背景色", "边框粗细", "无", "边框颜色", "默认", "清除单元格格式", "重置边框"],
  "zh-TW": ["文字與背景", "框線", "粗體", "斜體", "底線", "刪除線", "文字顏色", "儲存格背景色", "框線粗細", "無", "框線顏色", "預設", "清除儲存格格式", "重設框線"],
  es: ["Texto y fondo", "Bordes", "Negrita", "Cursiva", "Subrayado", "Tachado", "Color del texto", "Fondo de celda", "Grosor del borde", "Ninguno", "Color del borde", "Predeterminado", "Borrar formato de celda", "Restablecer bordes"],
  "pt-BR": ["Texto e fundo", "Bordas", "Negrito", "Itálico", "Sublinhado", "Tachado", "Cor do texto", "Fundo da célula", "Espessura da borda", "Nenhuma", "Cor da borda", "Padrão", "Limpar formatação da célula", "Redefinir bordas"],
  de: ["Text & Hintergrund", "Rahmen", "Fett", "Kursiv", "Unterstrichen", "Durchgestrichen", "Textfarbe", "Zellhintergrund", "Rahmenstärke", "Keine", "Rahmenfarbe", "Standard", "Zellformat löschen", "Rahmen zurücksetzen"],
  fr: ["Texte et fond", "Bordures", "Gras", "Italique", "Souligné", "Barré", "Couleur du texte", "Fond de cellule", "Épaisseur des bordures", "Aucune", "Couleur des bordures", "Par défaut", "Effacer le format de cellule", "Réinitialiser les bordures"],
  it: ["Testo e sfondo", "Bordi", "Grassetto", "Corsivo", "Sottolineato", "Barrato", "Colore del testo", "Sfondo della cella", "Spessore del bordo", "Nessuno", "Colore del bordo", "Predefinito", "Cancella formato cella", "Ripristina bordi"],
};
const colorCopy: Record<UiLocale, ColorLabels> = {
  ja: ["黒", "グレー", "赤", "オレンジ", "黄", "緑", "青", "紫", "ピンク"],
  en: ["Black", "Gray", "Red", "Orange", "Yellow", "Green", "Blue", "Purple", "Pink"],
  ko: ["검정", "회색", "빨강", "주황", "노랑", "초록", "파랑", "보라", "분홍"],
  "zh-CN": ["黑色", "灰色", "红色", "橙色", "黄色", "绿色", "蓝色", "紫色", "粉色"],
  "zh-TW": ["黑色", "灰色", "紅色", "橙色", "黃色", "綠色", "藍色", "紫色", "粉紅色"],
  es: ["Negro", "Gris", "Rojo", "Naranja", "Amarillo", "Verde", "Azul", "Morado", "Rosa"],
  "pt-BR": ["Preto", "Cinza", "Vermelho", "Laranja", "Amarelo", "Verde", "Azul", "Roxo", "Rosa"],
  de: ["Schwarz", "Grau", "Rot", "Orange", "Gelb", "Grün", "Blau", "Violett", "Rosa"],
  fr: ["Noir", "Gris", "Rouge", "Orange", "Jaune", "Vert", "Bleu", "Violet", "Rose"],
  it: ["Nero", "Grigio", "Rosso", "Arancione", "Giallo", "Verde", "Blu", "Viola", "Rosa"],
};
const colorNames = [...TABLE_TEXT_COLORS, "pink"] as const;

function ColorPalette<T extends string>({label, names, colors, value, onChange, locale}: {
  label: string; names: readonly T[]; colors: Record<T, string>; value?: T; onChange: (color: T | undefined) => void; locale: UiLocale;
}) {
  return <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label={label}>
    <span className="mr-1 text-xs text-neutral-600">{label}</span>
    <button type="button" title={`${label}: ${copy[locale][11]}`} aria-label={`${label}: ${copy[locale][11]}`} aria-pressed={!value}
      className="grid size-6 shrink-0 place-items-center rounded border border-neutral-300 bg-white text-xs text-neutral-500 aria-pressed:ring-2 aria-pressed:ring-sky-500 aria-pressed:ring-offset-1" onClick={()=>onChange(undefined)}>／</button>
    {names.map(name => {
      const colorLabel = colorCopy[locale][colorNames.indexOf(name as typeof colorNames[number])];
      return <button key={name} type="button" title={`${label}: ${colorLabel}`} aria-label={`${label}: ${colorLabel}`} aria-pressed={value === name}
        className="size-6 shrink-0 rounded border border-neutral-400/50 aria-pressed:ring-2 aria-pressed:ring-sky-500 aria-pressed:ring-offset-1"
        style={{backgroundColor: colors[name]}} onClick={()=>onChange(name)}/>;
    })}
  </div>;
}

export function TableStyleControls({data, row, col, locale, onChange}: {
  data: TablePanelData; row: number; col: number; locale: UiLocale; onChange: (data: TablePanelData) => void;
}) {
  const labels = copy[locale];
  const [menu, setMenu] = useState<"cell" | "borders" | null>(null);
  const panelId = useId();
  const style = selectedCellStyle(data, row, col);
  const bold = cellIsBold(data, row, col);
  const borders = data.borders ?? {width: 1 as const};
  const patch = (next: Partial<TableCellStyle>) => onChange(changeCellStyle(data, row, col, {...style, ...next}));
  const control = "rounded border border-neutral-300 bg-white px-2 py-1 text-xs aria-expanded:bg-sky-50";
  const format = "grid size-7 place-items-center rounded border border-neutral-300 bg-white text-sm aria-pressed:bg-sky-100";
  return <>
    <div className="inline-flex flex-wrap items-center gap-1.5" onKeyDown={e=>{if(e.key==="Escape"&&menu){e.stopPropagation();setMenu(null);}}}>
      <button type="button" className={control} aria-expanded={menu==="cell"} aria-controls={menu==="cell"?panelId:undefined} onClick={()=>setMenu(menu==="cell"?null:"cell")}>{labels[0]} <span aria-hidden="true">▾</span></button>
      <button type="button" className={control} aria-expanded={menu==="borders"} aria-controls={menu==="borders"?panelId:undefined} onClick={()=>setMenu(menu==="borders"?null:"borders")}>{labels[1]} <span aria-hidden="true">▾</span></button>
    </div>
    {menu && <div id={panelId} className="w-full space-y-2 rounded-md border border-neutral-200 bg-white p-2" onKeyDown={e=>{if(e.key==="Escape"){e.stopPropagation();setMenu(null);}}}>
      {menu==="cell" ? <>
        <div className="flex flex-wrap items-center gap-1.5">
          <button type="button" className={format+" font-bold"} title={labels[2]} aria-label={labels[2]} aria-pressed={bold}
            onClick={()=>patch({weight:bold?(data.header&&row===0?"normal":undefined):"bold"})}>B</button>
          <button type="button" className={format+" italic"} title={labels[3]} aria-label={labels[3]} aria-pressed={!!style.italic} onClick={()=>patch({italic:style.italic?undefined:true})}>I</button>
          <button type="button" className={format+" underline"} title={labels[4]} aria-label={labels[4]} aria-pressed={!!style.underline} onClick={()=>patch({underline:style.underline?undefined:true})}>U</button>
          <button type="button" className={format+" line-through"} title={labels[5]} aria-label={labels[5]} aria-pressed={!!style.strike} onClick={()=>patch({strike:style.strike?undefined:true})}>S</button>
          <button type="button" className="px-2 text-xs text-neutral-600 underline" onClick={()=>onChange(changeCellStyle(data,row,col,{}))}>{labels[12]}</button>
        </div>
        <ColorPalette label={labels[6]} names={TABLE_TEXT_COLORS} colors={RICH_TEXT_COLOR_HEX} value={style.color} onChange={color=>patch({color})} locale={locale}/>
        <ColorPalette label={labels[7]} names={TABLE_BACKGROUND_COLORS} colors={TEXT_HIGHLIGHT_HEX} value={style.background} onChange={background=>patch({background})} locale={locale}/>
      </> : <>
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-2 text-xs text-neutral-600">{labels[8]}
            <select value={borders.width} className="rounded border border-neutral-300 bg-white px-2 py-1"
              onChange={e=>{const width=Number(e.target.value);if(isTableBorderWidth(width))onChange({...data,borders:{...borders,width}});}}>
              <option value="0">{labels[9]}</option>
              {[1,2,3].map(width=><option key={width} value={width}>{width} px</option>)}
            </select>
          </label>
          <button type="button" className="px-2 text-xs text-neutral-600 underline" onClick={()=>onChange({...data,borders:undefined})}>{labels[13]}</button>
        </div>
        <ColorPalette label={labels[10]} names={TABLE_TEXT_COLORS} colors={RICH_TEXT_COLOR_HEX} value={borders.color}
          onChange={color=>onChange({...data,borders:{...borders,color}})} locale={locale}/>
      </>}
    </div>}
  </>;
}
