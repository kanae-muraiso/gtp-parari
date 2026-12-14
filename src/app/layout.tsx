// apps/tools/parari/src/app/layout.tsx
// apps/tools/parari/src/app/layout.tsx
// 2026-04-26 JST

import "./globals.css";
import PublicAnalytics from "@/components/parari/analytics/PublicAnalytics";

import React from "react";
import type { Metadata } from "next";
import {UiLanguageDocument} from "@/components/parari/settings/UiLanguage";
import CppTestBanner from "@/components/parari/cpp/CppTestBanner";
import { ParticipationProvider } from "@/components/parari/navigation/ParticipationProvider";
import StudioRouteBoundary from "@/components/parari/navigation/StudioRouteBoundary";

/**
 * PART: site metadata
 * コメント:
 * - トップページ共有時に LinkedIn / Facebook / X で
 *   ロゴ付きリンクプレビューが出るようにする
 * - metadataBase を入れて相対画像URLを正しく解決させる
 * - OGP/Twitter の両方を定義する
 * - SEOのため「PARARI（ぱらり）」を正式表記として入れる
 */
export const metadata: Metadata = {
  metadataBase: new URL("https://parari.app"),
  title: "PARARI（ぱらり）｜写真と文章で作品をつくるアプリ",
  description:
    "PARARI（ぱらり）は、写真と文章でページを作り、束ねて1冊の本にできるデジタル・コミュニケーションツールです。ぱらりと読めて、きちんと届くURLを作れます。",
  openGraph: {
    title: "PARARI（ぱらり）",
    description:
      "写真と文章でページを作り、束ねて1冊の本にできるデジタル・コミュニケーションツールです。",
    url: "https://parari.app",
    siteName: "PARARI（ぱらり）",
    locale: "ja_JP",
    type: "website",
    images: [
      {
        url: "/ogp/parari-ogp.png",
        width: 1200,
        height: 630,
        alt: "PARARI（ぱらり）",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "PARARI（ぱらり）",
    description:
      "写真と文章でページを作り、束ねて1冊の本にできるデジタル・コミュニケーションツールです。",
    images: ["/ogp/parari-ogp.png"],
  },
};

/**
 * PART: RootLayout
 * コメント:
 * - アプリ全体の共通レイアウト
 */
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body><UiLanguageDocument/><ParticipationProvider><StudioRouteBoundary>{children}</StudioRouteBoundary><CppTestBanner /><PublicAnalytics /></ParticipationProvider></body>
    </html>
  );
}
