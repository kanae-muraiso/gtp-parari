"use client";
import {UI_LOCALES,isUiLocale,localizedHref,type UiLocale} from "@/lib/parari/i18n/locale";
import {translate} from "@/lib/parari/i18n/messages";
import {setPreferredUiLocale} from "./PreferredUiLocale";
export default function PublicLocaleSelect({locale}:{locale:UiLocale}){
 return <label className="inline-flex items-center gap-2 text-sm"><span aria-hidden="true">◎</span><span className="sr-only">{translate(locale,"common.language")}</span><select aria-label={translate(locale,"common.language")} value={locale} onChange={event=>{const next=event.target.value;if(!isUiLocale(next))return;setPreferredUiLocale(next);window.location.assign(localizedHref(window.location.pathname+window.location.search+window.location.hash,next));}} className="max-w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900">{UI_LOCALES.map(item=><option key={item.code} value={item.code} lang={item.code}>{item.label}</option>)}</select></label>;
}
