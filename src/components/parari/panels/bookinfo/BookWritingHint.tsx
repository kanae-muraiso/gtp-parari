"use client";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
export function BookWritingHint({mode}:{mode:"book"|"personal"|"exchange"}){
 const {t}=usePreferredUiLocale("ja");
 return <details open={mode!=="book"?true:undefined} className="my-3 rounded-xl border border-neutral-200 bg-white p-3">
  <summary className="cursor-pointer text-sm font-bold text-neutral-800">ⓘ {t("diary.bookHintTitle")}</summary>
  <p className="mt-2 text-sm leading-6 text-neutral-700">{t("diary.bookHint")}</p>
  <div className="my-3 flex flex-wrap items-center justify-center gap-2 text-xs font-semibold text-neutral-700" aria-hidden="true">
   {["1","2","3"].map((n,i)=><div key={n} className="rounded-md border bg-neutral-50 px-3 py-3 text-center">PAGE {n}{mode==="exchange"&&<div className="mt-1 text-neutral-500">{i===1?"B":"A"}</div>}</div>)}
   <span>→</span><div className="rounded-md bg-[#18332b] px-4 py-4 text-white">BOOK</div>
  </div>
  <p className="text-sm leading-6 text-neutral-700">{t(mode==="personal"?"diary.personalHint":mode==="exchange"?"diary.exchangeHint":"diary.generalHint")}</p>
 </details>;
}
