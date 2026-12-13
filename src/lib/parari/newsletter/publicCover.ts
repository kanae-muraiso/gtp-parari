import { supabaseAdmin } from "@/lib/billing/supabaseAdmin";
import { isContributionUuid as uuid } from "@/lib/parari/book/contributions";
import { lake, unpack } from "./edition";
import { issueLabel } from "@/components/parari/newsletter/coverStyle";
import type { CoverImage } from "@/components/parari/newsletter/coverImage";
import { designFor } from "@/components/parari/newsletter/paper";

// Public images never inherit an editor's session, subscription or test token.
export async function publicCover(book: string, issue?: string) {
  if (!uuid(book) || (issue !== undefined && !uuid(issue))) return null;
  const { data, error } = await supabaseAdmin.rpc("newsletter_action", {
    p_actor: null,
    p_action: "read",
    p_book: book,
    p_issue: issue ?? null,
    p_data: {},
  });
  if (error || data?.book?.customer !== false || data.book.id !== book)
    return null;
  const b = data.book,
    i = data.issue;
  if (issue && i?.id !== issue) return null;
  if (!i && b.last_number !== 0) return null;
  if (i && (!uuid(i.id) || !i.published_at || !data.source)) return null;
  // Read only the header, never include the manuscript or TOC in metadata.
  const header = i
    ? unpack(data.source.split("\n[T]\n", 1)[0] + "\n[T]\n")
    : null;
  const image: CoverImage = {
    title: b.title,
    publisher: b.publisher,
    issue: i ? issueLabel(i.number, i.published_at) : "創刊準備中",
    feature: i?.title || "",
    design: header?.design ?? designFor(3, 1),
    src: header?.cover || lake(b.design),
  };
  if (
    !/^\/newsletter\/lake\/[0-7]\.webp$/.test(image.src) &&
    !/^data:image\/jpeg;base64,\/9j\/[a-zA-Z0-9+/]+=*$/.test(image.src)
  )
    return null;
  return {
    image,
    id: i?.id as string | undefined,
    description: b.intro as string,
  };
}
