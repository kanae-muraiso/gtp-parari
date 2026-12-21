// UI-only labels, in the same order as TEXT_HIGHLIGHT_NAMES.
import type {UiLocale} from "./locale";
type Copy = { title: string; clear: string; colors: readonly [string, string, string, string, string, string, string] };
export const textHighlightCopy: Record<UiLocale, Copy> = {
  ja: {title:"文字の背景色",clear:"背景色を解除",colors:["黄色","ピンク","オレンジ","緑","青","紫","グレー"]},
  en: {title:"Text highlight",clear:"Remove highlight",colors:["Yellow","Pink","Orange","Green","Blue","Purple","Gray"]},
  ko: {title:"텍스트 배경색",clear:"배경색 지우기",colors:["노랑","분홍","주황","초록","파랑","보라","회색"]},
  "zh-CN": {title:"文字背景色",clear:"清除背景色",colors:["黄色","粉色","橙色","绿色","蓝色","紫色","灰色"]},
  "zh-TW": {title:"文字背景色",clear:"清除背景色",colors:["黃色","粉紅色","橙色","綠色","藍色","紫色","灰色"]},
  es: {title:"Resaltado de texto",clear:"Quitar resaltado",colors:["Amarillo","Rosa","Naranja","Verde","Azul","Morado","Gris"]},
  "pt-BR": {title:"Realce de texto",clear:"Remover realce",colors:["Amarelo","Rosa","Laranja","Verde","Azul","Roxo","Cinza"]},
  de: {title:"Textmarker",clear:"Markierung entfernen",colors:["Gelb","Rosa","Orange","Grün","Blau","Lila","Grau"]},
  fr: {title:"Surlignage du texte",clear:"Supprimer le surlignage",colors:["Jaune","Rose","Orange","Vert","Bleu","Violet","Gris"]},
  it: {title:"Evidenzia testo",clear:"Rimuovi evidenziazione",colors:["Giallo","Rosa","Arancione","Verde","Blu","Viola","Grigio"]},
};
