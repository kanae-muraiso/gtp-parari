import {redirect} from "next/navigation";
import {requestUiLocale} from "@/lib/parari/i18n/server";
import {legacyUiLanguage} from "@/lib/parari/i18n/locale";
import {translate} from "@/lib/parari/i18n/messages";
import {extensionSetup,isExtensionId} from "@/lib/parari/extensions/setup";
import VideoMembership from "@/components/parari/billing/VideoMembership";
import {videoSalesAvailability,annualPlusAvailability} from "@/lib/billing/videoMixerPricing";
import {lectureSalesAvailability} from "@/lib/billing/lecturePricing";
export const dynamic="force-dynamic";
export default async function ExtensionUpgradePage({searchParams}:{searchParams:Promise<{extension?:string;lang?:string}>}){
 const q=await searchParams,id=q.extension;if(!isExtensionId(id))redirect("/extension");
 const locale=await requestUiLocale(q.lang),language=legacyUiLanguage(locale);
 if(id==="game"||id==="fortune"||id==="multilingual"||id==="newsletter")redirect("/extension/start?extension="+id+"&lang="+encodeURIComponent(locale));
 return <main className="mx-auto min-h-screen max-w-5xl px-5 py-10"><a href={extensionSetup[id].path} className="text-sm font-bold">← {extensionSetup[id].name}</a><h1 className="my-6 text-3xl font-bold">{id==="exchange-diary"?translate(locale,"diary.exchangeName"):extensionSetup[id].name}</h1>{extensionSetup[id].paid&&<p className="mb-5 text-sm">{translate(locale,"diary.plusRequired")}</p>}<VideoMembership extensionId={id} source={id==="lecture"?"lecture-extractor":id==="video-mixer"?"video-mixer":"writers"} availability={id==="lecture"?lectureSalesAvailability(process.env):videoSalesAvailability(process.env)} annual={annualPlusAvailability(process.env)} locale={locale} language={language}/></main>;
}
