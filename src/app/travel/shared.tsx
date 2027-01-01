// src/app/travel/shared.tsx
// 2027-01-01 JST — PART: Shared campaign navigation and feature-gated entry.
// Campaign copy is product UI, not a work manuscript. Existing works remain SSOT.
import Link from "next/link";
import type { ReactNode } from "react";
import type { Metadata } from "next";
import { photoDiaryEnabled } from "@/lib/parari/photoDiary/assets";
import { PHOTO_MAX_COUNT, PHOTO_MAX_BYTES } from "@/lib/parari/photoDiary/metadata";

export const travelPath = "/travel";
export const travelGuidePath = "/travel/guide";
export const travelStartPath = "/travel/start";
export const travelPhotoPath = "/my/photo-diary";
export const travelLoginPath = "/login?returnTo=" + encodeURIComponent(travelStartPath) + "&lang=ja";
export const fileLimit = `一度に最大${PHOTO_MAX_COUNT}枚、1枚${PHOTO_MAX_BYTES / 1024 / 1024}MBまで。JPEG・HEIC・PNG・WebPに対応しています。`;

export function travelMetadata(guide = false): Metadata {
  const title = guide ? "旅行記の作り方｜PARARI（ぱらり）" : "旅を記録しよう！｜写真から旅行記を作る PARARI";
  const description = guide ? "写真の選択から日付別の整理、文章の追加、保存・共有まで。PARARIで旅行記を作るための操作ガイド。" : "写真だけでは残せない、旅の記憶がある。PARARIで旅の写真を日付ごとに整理し、あなたの言葉を添えて旅行記に。";
  const url = "https://www.parari.app" + (guide ? travelGuidePath : travelPath);
  const index = process.env.VERCEL_ENV === "production" && photoDiaryEnabled();
  // 2027-01-01 JST — Dedicated landscape share image for /travel only.
  const images = guide
    ? [{ url: "/travel/waikiki-campaign.webp", width: 864, height: 1080, alt: "旅を記録しよう。ワイキキの夕暮れ。" }]
    : [{ url: "https://www.parari.app/travel/travel-ogp-2027.jpg", width: 1200, height: 630, alt: "今年は旅を記録に！ 写真だけでは残せない、旅の記憶がある。 PARARI" }];
  return { title, description, alternates: {canonical: url}, robots: { index, follow: index },
    openGraph: {title, description, url, siteName: "PARARI", type: "website", locale: "ja_JP", images},
    twitter: {card: "summary_large_image", title, description, images: [images[0].url]} };
}

export const primaryButton = "inline-flex min-h-12 items-center justify-center gap-3 rounded-full bg-[#245d4b] px-7 py-3.5 text-base font-bold text-white shadow-sm transition-colors hover:bg-[#174837] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#245d4b]";
export const secondaryButton = "inline-flex min-h-12 items-center justify-center rounded-full border border-[#245d4b]/35 px-6 py-3.5 text-sm font-bold text-[#245d4b] transition-colors hover:bg-[#e8efe7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#245d4b]";

export function CampaignHeader() {
  return <header className="border-b border-[#284c3c]/10 bg-[#faf8f2]">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-5 py-5 sm:px-10">
      <Link href={travelPath} className="flex items-center gap-3 text-[#18332b]">
        <span className="text-xl font-bold tracking-[.19em]">PARARI</span><span className="border-l border-[#274c3a]/25 pl-3 text-xs font-semibold tracking-widest">TRAVEL</span>
      </Link>
      <nav aria-label="旅行記ナビゲーション" className="flex items-center gap-5 text-sm font-semibold text-[#245d4b]">
        <Link href={travelGuidePath} className="underline-offset-4 hover:underline">作り方</Link>
        <Link href="/" className="underline-offset-4 hover:underline">PARARI HOME</Link>
      </nav>
    </div>
  </header>;
}

export function StartLink({label="旅行記を作ってみる"}:{label?:string}) {
  if (!photoDiaryEnabled()) return <p role="status" className="rounded-xl bg-[#e8efe7] px-5 py-3 text-sm text-[#254539]">写真からの旅行記作成は、この環境では準備中です。ガイドはご覧いただけます。</p>;
  return <Link href={travelStartPath} className={primaryButton}>{label}<span aria-hidden="true">→</span></Link>;
}

export function CampaignFooter() {
  return <footer className="border-t border-[#284c3c]/10 bg-[#f2eee4] py-8">
    <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 text-sm text-[#466054] sm:px-10">
      <Link href="/" className="font-bold tracking-[.18em]">PARARI</Link>
      <nav aria-label="関連情報" className="flex flex-wrap gap-5">
        <Link href={travelPath}>旅を記録しよう！</Link><Link href={travelGuidePath}>操作ガイド</Link><Link href="/packages">利用プラン</Link><Link href="/privacy">プライバシー</Link>
      </nav>
    </div>
  </footer>;
}
export function CampaignLayout({children}:{children: ReactNode}) {
  return <div lang="ja" className="min-h-screen bg-[#faf8f2] text-[#203d31]"><CampaignHeader/>{children}<CampaignFooter/></div>;
}

export const guideTopics = [
 {id:"first", title:"はじめての旅行記", description:"写真を選んで、旅行記を作成する"},
 {id:"daily", title:"旅先で記録する", description:"毎日の写真や思い出を追記する"},
 {id:"past", title:"過去の旅行をまとめる", description:"撮影日時を確認して日付ごとに整理"},
 {id:"book", title:"一冊の本にする", description:"PAGEとBOOKの使い分け"},
 {id:"share", title:"家族や友人と共有する", description:"公開範囲と共有リンクを確認"},
 {id:"private", title:"自分だけの記録にする", description:"非公開のまま保存する"},
 {id:"export", title:"電子書籍・PDFにする", description:"利用できる出力機能を確認"},
] as const;
