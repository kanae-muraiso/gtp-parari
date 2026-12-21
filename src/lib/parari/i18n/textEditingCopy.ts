import type {UiLocale} from "./locale";
type Copy = {undo: string; redo: string; clear: string; strike: string};
export const textEditingCopy: Record<UiLocale, Copy> = {
  ja: {undo:"元に戻す",redo:"やり直す",clear:"書式をクリア",strike:"取り消し線"},
  en: {undo:"Undo",redo:"Redo",clear:"Clear formatting",strike:"Strikethrough"},
  ko: {undo:"실행 취소",redo:"다시 실행",clear:"서식 지우기",strike:"취소선"},
  "zh-CN": {undo:"撤销",redo:"重做",clear:"清除格式",strike:"删除线"},
  "zh-TW": {undo:"復原",redo:"重做",clear:"清除格式",strike:"刪除線"},
  es: {undo:"Deshacer",redo:"Rehacer",clear:"Borrar formato",strike:"Tachado"},
  "pt-BR": {undo:"Desfazer",redo:"Refazer",clear:"Limpar formatação",strike:"Tachado"},
  de: {undo:"Rückgängig",redo:"Wiederholen",clear:"Formatierung löschen",strike:"Durchstreichen"},
  fr: {undo:"Annuler",redo:"Rétablir",clear:"Effacer la mise en forme",strike:"Barré"},
  it: {undo:"Annulla",redo:"Ripeti",clear:"Cancella formattazione",strike:"Barrato"},
};
