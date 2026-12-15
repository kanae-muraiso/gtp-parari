import type { Metadata } from "next";
import { publicCover } from "@/lib/parari/newsletter/publicCover";
import { imagePath } from "@/components/parari/newsletter/coverImage";
import Read from "./Read";
type Props = {
  params: Promise<{ book: string }>;
  searchParams: Promise<{ issue?: string }>;
};
export async function generateMetadata({
  params,
  searchParams,
}: Props): Promise<Metadata> {
  const { book } = await params,
    { issue } = await searchParams;
  const item = await publicCover(book, issue).catch(() => null);
  if (!item)
    return { title: "PARARI", robots: { index: false, follow: false } };
  const { image, id } = item;
  const origin =
    process.env.VERCEL_ENV === "preview" && process.env.VERCEL_URL
      ? "https://" + process.env.VERCEL_URL
      : "https://www.parari.app";
  const url = origin + "/letters/" + book + (issue ? "?issue=" + issue : "");
  const title = [image.title, image.feature, image.issue]
    .filter(Boolean)
    .join(" ｜ ");
  const description = item.description || image.publisher + "のニュースレター";
  const src = origin + imagePath(book, id);
  return {
    title,
    description,
    openGraph: {
      type: "article",
      siteName: "PARARI",
      url,
      title,
      description,
      images: [
        { url: src, type: "image/png", width: 1200, height: 630, alt: title },
      ],
    },
    twitter: { card: "summary_large_image", title, description, images: [src] },
  };
}
export default async function Page({ params, searchParams }: Props) {
  const { book } = await params,
    { issue } = await searchParams;
  if (
    !/^[a-f0-9-]{36}$/i.test(book) ||
    (issue !== undefined &&
      (typeof issue !== "string" || !/^[a-f0-9-]{36}$/i.test(issue)))
  )
    return <p>URLを確認してください。</p>;
  return <Read book={book} issue={issue} key={book + issue} />;
}
