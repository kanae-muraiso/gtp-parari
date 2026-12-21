import type { UiLocale } from "@/lib/parari/i18n/locale";

// Keep the new controls in the user's UI language.
type LayoutCopy = [left: string, center: string, right: string, reset: string, resize: string, alignment: string];
export const tableLayoutCopy: Record<UiLocale, LayoutCopy> = {
  ja: ["左揃え", "中央揃え", "右揃え", "列幅を標準に戻す", "列幅を調整（ドラッグまたは矢印キー）", "選択セルの揃え"],
  en: ["Left", "Center", "Right", "Reset widths", "Resize columns (drag or arrow keys)", "Selected cell alignment"],
  ko: ["왼쪽 정렬", "가운데 정렬", "오른쪽 정렬", "열 너비 초기화", "열 너비 조절 (드래그 또는 방향키)", "선택한 셀 정렬"],
  "zh-CN": ["左对齐", "居中", "右对齐", "重置列宽", "调整列宽（拖动或方向键）", "所选单元格对齐"],
  "zh-TW": ["靠左", "置中", "靠右", "重設欄寬", "調整欄寬（拖曳或方向鍵）", "所選儲存格對齊"],
  es: ["Izquierda", "Centro", "Derecha", "Restablecer anchos", "Ajustar columnas (arrastrar o flechas)", "Alineación de la celda"],
  "pt-BR": ["Esquerda", "Centro", "Direita", "Redefinir larguras", "Ajustar colunas (arrastar ou setas)", "Alinhamento da célula"],
  de: ["Links", "Zentriert", "Rechts", "Spaltenbreiten zurücksetzen", "Spaltenbreite ändern (ziehen oder Pfeiltasten)", "Zellausrichtung"],
  fr: ["Gauche", "Centre", "Droite", "Réinitialiser les largeurs", "Ajuster les colonnes (glisser ou flèches)", "Alignement de la cellule"],
  it: ["Sinistra", "Centro", "Destra", "Ripristina larghezze", "Regola colonne (trascina o frecce)", "Allineamento della cella"],
};
