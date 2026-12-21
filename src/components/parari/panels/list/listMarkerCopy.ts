// 2026-12-22 JST — list appearance selection in supported UI locales.
import type { UiLocale } from "@/lib/parari/i18n/locale";
type Copy = [design: string, format: string, bullet: string, number: string, check: string, none: string, background: string, standard: string];
export const listMarkerCopy: Record<UiLocale, Copy> = {
  ja: ["デザイン", "リスト形式", "箇条書き", "番号付き", "チェックマーク", "記号なし", "背景色", "標準"],
  en: ["Design", "List format", "Bullets", "Numbered", "Check marks", "No markers", "Background color", "Standard"],
  ko: ["디자인", "목록 형식", "글머리 기호", "번호 매기기", "체크 표시", "기호 없음", "배경색", "표준"],
  "zh-CN": ["设计", "列表格式", "项目符号", "编号", "勾选标记", "无标记", "背景色", "标准"],
  "zh-TW": ["設計", "清單格式", "項目符號", "編號", "勾選標記", "無標記", "背景色", "標準"],
  es: ["Diseño", "Formato de lista", "Viñetas", "Numerada", "Marcas de verificación", "Sin marcadores", "Color de fondo", "Estándar"],
  "pt-BR": ["Design", "Formato da lista", "Marcadores", "Numerada", "Marcas de seleção", "Sem marcadores", "Cor de fundo", "Padrão"],
  de: ["Design", "Listenformat", "Aufzählung", "Nummeriert", "Häkchen", "Ohne Zeichen", "Hintergrundfarbe", "Standard"],
  fr: ["Design", "Format de liste", "Puces", "Numérotée", "Coches", "Sans marqueurs", "Couleur de fond", "Standard"],
  it: ["Design", "Formato elenco", "Punti elenco", "Numerato", "Spunte", "Senza simboli", "Colore di sfondo", "Standard"],
};
