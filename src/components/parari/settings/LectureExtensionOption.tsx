"use client";
import {useEffect,useState} from "react";
import {supabase} from "@/lib/supabaseClient";
import {usePreferredUiLocale} from "./PreferredUiLocale";
import {extensionSetup} from "@/lib/parari/extensions/setup";
import {extensionGroupLabels} from "@/lib/parari/extensions/groupLabels";
import Link from "next/link";
import EnglishAuthoringSettings from "./EnglishAuthoringSettings";
import {localizedHref} from "@/lib/parari/i18n/locale";
import {activateStudioForCurrentUser} from "@/lib/parari/workspace/activateStudio";
const KEY=extensionSetup["lecture"].key;
const CALENDAR_KEY=extensionSetup["calendar-panel"].key;
const COLLABORATION_KEY=extensionSetup["collaboration"].key;
const EXCHANGE_KEY=extensionSetup["exchange-diary"].key;
const VIDEO_KEY=extensionSetup["video-mixer"].key;
const GAME_KEY=extensionSetup.game.key;
const FORTUNE_KEY=extensionSetup.fortune.key;
const MULTILINGUAL_KEY=extensionSetup.multilingual.key;
const STEPBOOK_KEY=extensionSetup.stepbook.key;
const NEWSLETTER_KEY=extensionSetup.newsletter.key;
const EVENT="parari-extensions-changed";
// Authoring preference only; never use this for permissions or billing.
function useExtensionPreference(key:string){
 const [enabled,setEnabled]=useState(false),[loading,setLoading]=useState(true);
 useEffect(()=>{
  let live=true,seq=0;
  async function reload(){const ticket=++seq;const {data:{session}}=await supabase.auth.getSession();if(live&&ticket===seq){setEnabled(session?.user.user_metadata?.[key]===true);setLoading(false);}}
  void reload();
  const {data:{subscription}}=supabase.auth.onAuthStateChange((_event,session)=>{seq++;if(live){setEnabled(session?.user.user_metadata?.[key]===true);setLoading(false);}});
  window.addEventListener(EVENT,reload);
  return()=>{live=false;subscription.unsubscribe();window.removeEventListener(EVENT,reload);};
 },[key]);
 return {enabled,loading};
}
export function useVideoMixerExtension(){return useExtensionPreference(VIDEO_KEY);}
export function useLectureExtension(){return useExtensionPreference(KEY);}
export function useCalendarPageExtension(){return useExtensionPreference(CALENDAR_KEY);}
export function useCollaborationExtension(){return useExtensionPreference(COLLABORATION_KEY);}
export function useMultilingualExtension(){return useExtensionPreference(MULTILINGUAL_KEY);}
export function useStepbookExtension(){return useExtensionPreference(STEPBOOK_KEY);}
export function useNewsletterExtension(){return useExtensionPreference(NEWSLETTER_KEY);}
export function useGameExtension(){return useExtensionPreference(GAME_KEY);}
export function useFortuneExtension(){return useExtensionPreference(FORTUNE_KEY);}
export function useExchangeDiaryExtension(){return useExtensionPreference(EXCHANGE_KEY);}
export function LectureExtensionOption(){
 const {enabled,loading}=useLectureExtension(),{t,locale}=usePreferredUiLocale("ja");
 const video=useVideoMixerExtension();
 const collaboration=useCollaborationExtension();
 const calendar=useCalendarPageExtension();
 const exchange=useExchangeDiaryExtension();
 const fortune=useFortuneExtension(),game=useGameExtension();
 const multilingual=useMultilingualExtension();
 const newsletter=useNewsletterExtension();
 const stepbook=useStepbookExtension();
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 async function change(value:boolean,key:(typeof extensionSetup)[keyof typeof extensionSetup]["key"]=KEY){
  setBusy(true);setError("");
  try{const {error}=await supabase.auth.updateUser({data:{[key]:value}});if(error)throw error;window.dispatchEvent(new Event(EVENT));}
  catch{setError(t("extensions.saveFailed"));}finally{setBusy(false);}
 }
 const groups=extensionGroupLabels[locale];
 return (
  <section id="extensions" className="scroll-mt-4 rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <h3 className="text-sm font-bold">PARARI EXTENSIONS</h3>
    <Link href={localizedHref("/extension",locale)} className="text-xs font-bold text-neutral-700 underline underline-offset-4">{t("extensions.tools")} →</Link>
   </div>
   <p className="my-2 text-xs text-neutral-600">{t("extensions.settingsDescription")}</p>
   <div className="divide-y divide-neutral-100">
    <fieldset className="py-3">
     <legend className="pt-2 text-xs font-bold text-neutral-500">{groups[0]}</legend>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={video.enabled} disabled={video.loading||busy} onChange={e=>void change(e.target.checked,VIDEO_KEY)}/>VIDEO MIXER</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.videoMixer.description")}</p>
     <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={enabled} disabled={loading||busy} onChange={e=>void change(e.target.checked)}/>LECTURE</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.lecture.description")}</p>
    </fieldset>
    <fieldset className="py-3">
     <legend className="pt-2 text-xs font-bold text-neutral-500">{groups[1]}</legend>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={calendar.enabled} disabled={calendar.loading||busy} onChange={e=>void change(e.target.checked,CALENDAR_KEY)}/>CALENDAR PANEL</label>
     <p className="ml-6 text-xs text-neutral-500">{t("diary.description")}</p>
     <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={collaboration.enabled} disabled={collaboration.loading||busy} onChange={e=>void change(e.target.checked,COLLABORATION_KEY)}/>COLLABORATION</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.collaboration.description")}</p>
     <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={exchange.enabled} disabled={exchange.loading||busy} onChange={e=>void change(e.target.checked,EXCHANGE_KEY)}/>{t("diary.exchangeName")}</label>
     <p className="ml-6 text-xs text-neutral-500">{t("diary.exchangeDescription")}</p>
    </fieldset>
    <fieldset className="py-3">
     <legend className="pt-2 text-xs font-bold text-neutral-500">{groups[2]}</legend>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={game.enabled} disabled={game.loading||busy} onChange={e=>void change(e.target.checked,GAME_KEY)}/>GAME PANEL</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.game.description")}</p>
     <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={fortune.enabled} disabled={fortune.loading||busy} onChange={e=>void change(e.target.checked,FORTUNE_KEY)}/>FORTUNE PANEL</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.fortune.description")}</p>
    </fieldset>
    <fieldset className="py-3">
     <legend className="pt-2 text-xs font-bold text-neutral-500">{groups[3]}</legend>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={multilingual.enabled} disabled={multilingual.loading||busy} onChange={e=>void change(e.target.checked,MULTILINGUAL_KEY)}/>MULTILINGUAL</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.multilingual.description")}</p>
     <label className="mt-2 flex items-center gap-2 text-sm"><input type="checkbox" checked={newsletter.enabled} disabled={newsletter.loading||busy} onChange={e=>void change(e.target.checked,NEWSLETTER_KEY)}/>NEWSLETTER</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.newsletter.description")}</p>
    </fieldset>
    <fieldset className="py-3">
     <legend className="pt-2 text-xs font-bold text-neutral-500">{groups[4]}</legend>
     <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={stepbook.enabled} disabled={stepbook.loading||busy} onChange={e=>void change(e.target.checked,STEPBOOK_KEY)}/>STEPBOOK</label>
     <p className="ml-6 text-xs text-neutral-500">{t("extensions.stepbook.description")}</p>
     <EnglishAuthoringSettings/>
    </fieldset>
   </div>
   <button type="button" disabled={busy} onClick={async()=>{setBusy(true);setError("");try{await activateStudioForCurrentUser();window.location.assign("/editor/new#extensions");}catch{setError(t("extensions.saveFailed"));setBusy(false);}}} className="mt-4 inline-flex rounded-lg border px-3 py-2 text-sm font-bold disabled:opacity-50">{t("create.title")} →</button>
   {error&&<p role="alert" className="text-xs text-red-700">{error}</p>}
  </section>
 );
}
