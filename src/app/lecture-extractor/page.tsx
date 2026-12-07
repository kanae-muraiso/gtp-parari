import type { Metadata } from "next";
import LectureMembership from "./LectureMembership";
import { lectureSalesAvailability } from "@/lib/billing/lecturePricing";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"LECTURE EXTRACTOR by PARARI",description:"Navigate recorded lectures by slide. Keep your videos, slides and notes on your device.",robots:{index:false,follow:false}};
export default function LecturePage(){
 return <LectureMembership availability={lectureSalesAvailability(process.env)} requireMembership={process.env.VERCEL_ENV==="production"}/>;
}
