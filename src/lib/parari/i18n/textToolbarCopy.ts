import type {UiLocale} from "./locale";

// Labels for the grouped TEXT toolbar. Individual edit commands retain their
// existing input, serialization and permissions.
type Copy = {
  heading: string; formatting: string; colors: string; foreground: string;
  more: string; plain: string; italic: string; underline: string; divider: string;
  toggleRed: string; setRed: string; resetColor: string;
};
export const textToolbarCopy: Record<UiLocale, Copy> = {
  ja: {heading:"見出し",formatting:"文字装飾",colors:"文字色・背景色",foreground:"文字色",more:"その他・区切り",plain:"標準",italic:"斜体",underline:"下線",divider:"区切り線",toggleRed:"赤字の切り替え",setRed:"赤字を設定",resetColor:"文字色を標準に戻す"},
  en: {heading:"Headings",formatting:"Text formatting",colors:"Text and highlight colors",foreground:"Text color",more:"More / structure",plain:"Normal",italic:"Italic",underline:"Underline",divider:"Divider",toggleRed:"Toggle red text",setRed:"Set red text",resetColor:"Reset text color"},
  ko: {heading:"제목",formatting:"텍스트 서식",colors:"글자색 및 배경색",foreground:"글자색",more:"더 보기 / 구분",plain:"일반",italic:"기울임꼴",underline:"밑줄",divider:"구분선",toggleRed:"빨간 글자 전환",setRed:"빨간 글자 설정",resetColor:"글자색 초기화"},
  "zh-CN": {heading:"标题",formatting:"文字格式",colors:"文字颜色和背景色",foreground:"文字颜色",more:"更多 / 分隔",plain:"正文",italic:"斜体",underline:"下划线",divider:"分隔线",toggleRed:"切换红字",setRed:"设为红字",resetColor:"恢复默认文字颜色"},
  "zh-TW": {heading:"標題",formatting:"文字格式",colors:"文字顏色和背景色",foreground:"文字顏色",more:"更多 / 分隔",plain:"正文",italic:"斜體",underline:"底線",divider:"分隔線",toggleRed:"切換紅字",setRed:"設為紅字",resetColor:"恢復預設文字顏色"},
  es: {heading:"Encabezados",formatting:"Formato de texto",colors:"Color y resaltado",foreground:"Color del texto",more:"Más / estructura",plain:"Normal",italic:"Cursiva",underline:"Subrayado",divider:"Separador",toggleRed:"Alternar texto rojo",setRed:"Aplicar rojo",resetColor:"Restablecer color"},
  "pt-BR": {heading:"Títulos",formatting:"Formatação de texto",colors:"Cor e realce",foreground:"Cor do texto",more:"Mais / estrutura",plain:"Normal",italic:"Itálico",underline:"Sublinhado",divider:"Separador",toggleRed:"Alternar texto vermelho",setRed:"Aplicar vermelho",resetColor:"Restaurar cor"},
  de: {heading:"Überschriften",formatting:"Textformatierung",colors:"Textfarbe und Markierung",foreground:"Textfarbe",more:"Mehr / Struktur",plain:"Normal",italic:"Kursiv",underline:"Unterstreichen",divider:"Trennlinie",toggleRed:"Rot umschalten",setRed:"Rot anwenden",resetColor:"Textfarbe zurücksetzen"},
  fr: {heading:"Titres",formatting:"Mise en forme",colors:"Couleur et surlignage",foreground:"Couleur du texte",more:"Plus / structure",plain:"Normal",italic:"Italique",underline:"Souligné",divider:"Séparateur",toggleRed:"Basculer en rouge",setRed:"Appliquer le rouge",resetColor:"Réinitialiser la couleur"},
  it: {heading:"Titoli",formatting:"Formattazione testo",colors:"Colore ed evidenziazione",foreground:"Colore del testo",more:"Altro / struttura",plain:"Normale",italic:"Corsivo",underline:"Sottolineato",divider:"Separatore",toggleRed:"Attiva/disattiva rosso",setRed:"Applica rosso",resetColor:"Ripristina colore"},
};
