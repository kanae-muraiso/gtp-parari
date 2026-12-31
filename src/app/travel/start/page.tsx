// src/app/travel/start/page.tsx
// 2027-01-01 JST — PART: Deliberate entry into the existing STUDIO/photo diary workflow.
import type { Metadata } from "next";
import Link from "next/link";
import { photoDiaryEnabled } from "@/lib/parari/photoDiary/assets";
import { CampaignLayout, travelGuidePath, travelPath } from "../shared";
import TravelStart from "./TravelStart";

export const metadata:Metadata = { title:"旅行記を作る｜PARARI",robots:{index:false,follow:false} };

export default function TravelStartPage(){
  return <CampaignLayout><main className="mx-auto min-h-[55vh] max-w-xl px-5 py-14 sm:px-8 sm:py-20">
    <Link className="text-sm font-semibold text-[#245d4b] underline underline-offset-4" href={travelPath}>← 旅を記録しよう！</Link>
    <h1 className="mt-5 text-3xl font-bold">写真から旅行記を作る</h1>
    <p className="mt-4 leading-8 text-[#405849]">スマートフォンの写真を選んで、旅の記録を始めましょう。作成した旅行記は非公開の下書きとして保存されます。</p>
    <div className="mt-7 rounded-2xl border border-[#214e3b]/15 bg-white p-6">
      {photoDiaryEnabled()?<TravelStart/>:<p role="status">この環境では旅行記作成は準備中です。</p>}
    </div>
    <Link href={travelGuidePath} className="mt-6 inline-block font-semibold text-[#245d4b] underline underline-offset-4">先に操作ガイドを見る</Link>
  </main></CampaignLayout>;
}
