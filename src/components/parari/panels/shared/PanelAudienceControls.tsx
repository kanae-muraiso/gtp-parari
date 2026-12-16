"use client";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import type {PanelAudience} from "@/lib/parari/ssot-v2/panelAudience";
export function PanelAudienceControls({value,onChange}:{value:PanelAudience|"invalid";onChange:(value:PanelAudience)=>void}) {
  const {locale}=usePreferredUiLocale("ja");
  const ja=locale==="ja";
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
