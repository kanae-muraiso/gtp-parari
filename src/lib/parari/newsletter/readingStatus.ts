// 2026-12-16 JST — reader-only operational state, not saved manuscript.
import type {UiLocale} from "@/lib/parari/i18n/locale";
export type IssueReadStatus="unopened"|"opened"|"confirmed"|"backnumber";
export type IssueReading={issueId:string;status:IssueReadStatus;confirmation?:"open"|"button"};
export type IssueReadingMap=Record<string,IssueReading>;
export type ReadingReceipt={issue_id:string;opened_at:string|null;confirmed_at:string|null};
export function issueStatus(id:string,latest:string|undefined,receipt?:ReadingReceipt,confirmation:"open"|"button"="button"):IssueReadStatus {
  return receipt?.confirmed_at||confirmation==="open"&&receipt?.opened_at?"confirmed":receipt?.opened_at?"opened":receipt||id===latest?"unopened":"backnumber";
}
export function publicationSignal(statuses:IssueReadStatus[]):IssueReadStatus|undefined{
  return statuses.includes("unopened")?"unopened":statuses.includes("opened")?"opened":undefined;
}
const copy:Record<UiLocale,readonly string[]>={
 ja:["未開封","開封済み・読了未確認","読了確認","読了確認済み","保存できませんでした。もう一度お試しください。"],
 en:["Unopened","Opened, not confirmed","Confirm reading","Reading confirmed","Could not save. Please try again."],
 ko:["미개봉","열었지만 확인하지 않음","읽기 확인","읽기 확인 완료","저장하지 못했습니다. 다시 시도하세요."],
 "zh-CN":["未打开","已打开，未确认","确认读完","已确认读完","保存失败，请重试。"],
 "zh-TW":["未開啟","已開啟，未確認","確認讀完","已確認讀完","儲存失敗，請重試。"],
 es:["Sin abrir","Abierto, sin confirmar","Confirmar lectura","Lectura confirmada","No se pudo guardar. Inténtalo de nuevo."],
 "pt-BR":["Não aberto","Aberto, não confirmado","Confirmar leitura","Leitura confirmada","Não foi possível salvar. Tente novamente."],
 de:["Ungeöffnet","Geöffnet, nicht bestätigt","Lesen bestätigen","Lesen bestätigt","Speichern fehlgeschlagen. Erneut versuchen."],
 fr:["Non ouvert","Ouvert, non confirmé","Confirmer la lecture","Lecture confirmée","Impossible d’enregistrer. Réessayez."],
 it:["Non aperto","Aperto, non confermato","Conferma lettura","Lettura confermata","Impossibile salvare. Riprova."],
};
export function readingCopy(locale:UiLocale){const [unopened,opened,confirm,confirmed,failure]=copy[locale]??copy.en;return{unopened,opened,confirm,confirmed,failure};}
