"use client";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import type {PanelAudience} from "@/lib/parari/ssot-v2/panelAudience";
export function PanelAudienceControls({value,onChange,fixedNonSubscriber=false}:{value:PanelAudience|"invalid";onChange:(value:PanelAudience)=>void;fixedNonSubscriber?:boolean}) {
  const {locale}=usePreferredUiLocale("ja");
  const ja=locale==="ja";
  // SUBSCRIBE already gates its entire region by the target BOOK's actual
  // subscription status. Do not offer contradictory generic audience choices.
  if(fixedNonSubscriber){
    const c=subscribeCopy(locale);
    // Keep old preview restrictions intact unless the author explicitly resets them.
    return value==="public"
      ? <span data-fixed-panel-audience="non-subscriber" className="text-xs font-normal text-neutral-500">{c.nonSubscribersOnly}</span>
      : <button type="button" data-reset-subscription-audience className="text-xs text-neutral-600 underline" onClick={()=>onChange("public")}>{c.resetSubscriptionAudience}</button>;
  }
  return <label className="inline-flex items-center gap-1 text-xs font-normal text-neutral-500">
    {ja?"閲覧範囲":"Audience"}
    <select aria-label={ja?"閲覧範囲":"Audience"} data-panel-audience value={value} onChange={event=>onChange(event.target.value as PanelAudience)} className="max-w-[145px] rounded border border-neutral-200 bg-white px-1 py-1 text-xs text-neutral-700">
      {value==="invalid"&&<option value="invalid" disabled>{ja?"要確認":"Invalid"}</option>}
      <option value="public">{ja?"全員":"Everyone"}</option>
      <option value="subscriber">{ja?"購読者限定":"Subscribers"}</option>
      <option value="paid">{ja?"有料購読者限定":"Paid subscribers"}</option>
    </select>
  </label>;
}

// Old SSOT restrictions remain effective until intentionally migrated by the
// author. They must not be silently stripped or widened by the new editor.
export function LegacyPanelAudienceNotice({value}:{value:PanelAudience|"invalid"}) {
  const {locale}=usePreferredUiLocale("ja");
  if(value==="public")return null;
  const ja=locale==="ja";
  const label=value==="paid"?(ja?"有料購読者限定":"Paid subscribers"):value==="subscriber"?(ja?"購読者限定":"Subscribers"):(ja?"要確認":"Invalid");
  return <span data-legacy-panel-audience={value} className="text-[11px] font-normal text-neutral-500" title={ja?"既存の制限は安全のため保持しています。":"Existing restriction retained for safety."}>{ja?"既存の制限":"Existing restriction"}: {label}</span>;
}
