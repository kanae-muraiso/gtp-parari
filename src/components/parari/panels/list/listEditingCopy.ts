// 2026-12-22 JST — compact LIST editing controls in all supported locales.
import type { UiLocale } from "@/lib/parari/i18n/locale";

const keys = ["title", "item", "bulk", "bulkHint", "apply", "cancel", "invalid", "drag", "up", "down", "remove", "indent", "outdent"] as const;
type Copy = Record<(typeof keys)[number], string>;
function copy(...values: string[]): Copy {
  return Object.fromEntries(keys.map((key, i) => [key, values[i]])) as Copy;
}
export const listEditingCopy: Record<UiLocale, Copy> = {
  ja: copy("リストのタイトル（任意）", "項目", "一括入力", "1行につき1項目（末尾に追加）", "追加", "キャンセル", "1〜500行、50,000文字以内で入力してください。パネル記法は使用できません。", "ドラッグして移動", "上へ移動", "下へ移動", "削除", "字下げ（Tab）", "字下げ解除（Shift+Tab）"),
  en: copy("List title (optional)", "Item", "Bulk input", "One item per line (append to list)", "Add", "Cancel", "Enter 1–500 lines, up to 50,000 characters, without panel tags.", "Drag to move", "Move up", "Move down", "Delete", "Indent (Tab)", "Outdent (Shift+Tab)"),
  ko: copy("목록 제목 (선택)", "항목", "일괄 입력", "한 줄에 한 항목 (목록 끝에 추가)", "추가", "취소", "패널 태그 없이 1~500줄, 최대 50,000자로 입력하세요.", "끌어서 이동", "위로 이동", "아래로 이동", "삭제", "들여쓰기 (Tab)", "내어쓰기 (Shift+Tab)"),
  "zh-CN": copy("列表标题（可选）", "项目", "批量输入", "每行一项（追加到末尾）", "添加", "取消", "请输入1–500行，不超过50,000字符，不使用面板标签。", "拖动移动", "上移", "下移", "删除", "增加缩进（Tab）", "减少缩进（Shift+Tab）"),
  "zh-TW": copy("清單標題（選填）", "項目", "批次輸入", "每行一項（新增至末尾）", "新增", "取消", "請輸入1–500行，不超過50,000字元，不使用面板標籤。", "拖曳移動", "上移", "下移", "刪除", "增加縮排（Tab）", "減少縮排（Shift+Tab）"),
  es: copy("Título de lista (opcional)", "Elemento", "Entrada múltiple", "Un elemento por línea (añadir al final)", "Añadir", "Cancelar", "Introduce de 1 a 500 líneas, hasta 50.000 caracteres, sin etiquetas de panel.", "Arrastrar para mover", "Subir", "Bajar", "Eliminar", "Aumentar sangría (Tab)", "Reducir sangría (Shift+Tab)"),
  "pt-BR": copy("Título da lista (opcional)", "Item", "Entrada em lote", "Um item por linha (adicionar ao final)", "Adicionar", "Cancelar", "Insira de 1 a 500 linhas, até 50.000 caracteres, sem tags de painel.", "Arraste para mover", "Mover para cima", "Mover para baixo", "Excluir", "Aumentar recuo (Tab)", "Diminuir recuo (Shift+Tab)"),
  de: copy("Listentitel (optional)", "Eintrag", "Mehrfacheingabe", "Ein Eintrag pro Zeile (am Ende hinzufügen)", "Hinzufügen", "Abbrechen", "1–500 Zeilen mit bis zu 50.000 Zeichen ohne Panel-Tags eingeben.", "Zum Verschieben ziehen", "Nach oben", "Nach unten", "Löschen", "Einrücken (Tab)", "Ausrücken (Shift+Tab)"),
  fr: copy("Titre de liste (facultatif)", "Élément", "Saisie multiple", "Un élément par ligne (ajout à la fin)", "Ajouter", "Annuler", "Saisissez 1 à 500 lignes, jusqu’à 50 000 caractères, sans balises de panneau.", "Glisser pour déplacer", "Monter", "Descendre", "Supprimer", "Augmenter le retrait (Tab)", "Réduire le retrait (Shift+Tab)"),
  it: copy("Titolo elenco (facoltativo)", "Elemento", "Inserimento multiplo", "Un elemento per riga (aggiungi in fondo)", "Aggiungi", "Annulla", "Inserisci da 1 a 500 righe, fino a 50.000 caratteri, senza tag di pannello.", "Trascina per spostare", "Sposta su", "Sposta giù", "Elimina", "Aumenta rientro (Tab)", "Riduci rientro (Shift+Tab)"),
};
