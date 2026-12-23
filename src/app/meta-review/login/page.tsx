import type { Metadata } from "next";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { metaReviewConfig } from "@/lib/parari/auth/metaReviewPolicy";
import ReviewLogin from "./ReviewLogin";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const metadata: Metadata = {
  title: "PARARI — Meta App Review",
  robots: { index: false, follow: false, nocache: true },
  referrer: "no-referrer",
};

export default async function MetaReviewLoginPage() {
  const config = metaReviewConfig((await headers()).get("host") ?? "", process.env);
  if (!config) notFound();
  return <ReviewLogin userId={config.userId} emailHash={config.emailHash} workId={config.workId} />;
}
