import {notFound} from "next/navigation";
import NewsletterArticlePreview from "./NewsletterArticlePreview";

export const dynamic="force-dynamic";
export const metadata={title:"NEWSLETTER ARTICLE preview",robots:{index:false,follow:false}};
// A local/Preview-only test entrypoint. Never enable on production or normal works.
export default function NewsletterArticlePreviewPage(){
  if(process.env.VERCEL_ENV!=="preview"&&process.env.NODE_ENV!=="development")notFound();
  return <NewsletterArticlePreview/>;
}
