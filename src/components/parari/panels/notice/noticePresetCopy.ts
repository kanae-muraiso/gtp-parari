import type { UiLocale } from "@/lib/parari/i18n/locale";

type Copy = [heading: string, standard: string, info: string, tip: string, warning: string, important: string, reference: string];
export const noticePresetCopy: Record<UiLocale, Copy> = {
  ja: ["デザインプリセット", "標準・コラム", "補足情報", "ヒント", "注意事項", "重要事項", "参考・豆知識"],
  en: ["Design presets", "Standard / column", "Information", "Tip", "Caution", "Important", "Reference"],
  ko: ["디자인 프리셋", "기본 · 칼럼", "보충 정보", "팁", "주의 사항", "중요 사항", "참고 · 상식"],
  "zh-CN": ["设计预设", "标准 / 专栏", "补充信息", "提示", "注意事项", "重要事项", "参考 / 小知识"],
  "zh-TW": ["設計預設", "標準 / 專欄", "補充資訊", "提示", "注意事項", "重要事項", "參考 / 小知識"],
  es: ["Diseños predefinidos", "Estándar / columna", "Información", "Consejo", "Precaución", "Importante", "Referencia"],
  "pt-BR": ["Predefinições de design", "Padrão / coluna", "Informação", "Dica", "Atenção", "Importante", "Referência"],
  de: ["Designvorlagen", "Standard / Kolumne", "Information", "Tipp", "Achtung", "Wichtig", "Referenz"],
  fr: ["Styles prédéfinis", "Standard / encadré", "Information", "Astuce", "Attention", "Important", "Référence"],
  it: ["Stili predefiniti", "Standard / rubrica", "Informazione", "Suggerimento", "Attenzione", "Importante", "Riferimento"],
};
