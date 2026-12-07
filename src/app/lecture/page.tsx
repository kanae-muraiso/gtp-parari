import {requestUiLocale} from "@/lib/parari/i18n/server";
import type { Metadata } from "next";
import LectureMembership from "../lecture-extractor/LectureMembership";
import {annualPlusAvailability} from "@/lib/billing/videoMixerPricing";
import {lectureSalesAvailability} from "@/lib/billing/lecturePricing";
export const dynamic="force-dynamic";
export async function generateMetadata():Promise<Metadata>{
 const live=lectureSalesAvailability(process.env).mode==="live";
 const title="LECTURE by PARARI",description="Extract slides and audio from recorded lectures. Watch, navigate and read your notes on your own device.";
 const url="https://www.parari.app/lecture",image=url+"/opengraph-image";
 return {title,description,alternates:{canonical:url},robots:{index:live,follow:live},openGraph:{title,description,url,siteName:"PARARI",type:"website",images:[{url:image,width:1200,height:630,alt:"LECTURE by PARARI"}]},twitter:{card:"summary_large_image",title,description,images:[image]}};
}
export default async function LecturePage({searchParams}:{searchParams:Promise<{lang?:string}>}){const locale=await requestUiLocale((await searchParams).lang);return <LectureMembership availability={lectureSalesAvailability(process.env)} locale={locale} annual={annualPlusAvailability(process.env)}/>;}
