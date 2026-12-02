import { notFound } from "next/navigation";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { classIdPattern } from "@/lib/classes";
import { recruitmentMenuItems, selectClassBusinessFrontLinks } from "@/lib/classBusinessFront";
import { classBusinessFrontLinks, readClassBusinessFront } from "@/lib/classBusinessFrontServer";
import { ClassServiceRecruitment } from "@/components/parari/classes/ClassBusinessRecruitmentMenu";

export const dynamic = "force-dynamic";

export default async function ClassServicePage({ params }: { params: Promise<{ id: string; service: string }> }) {
  const { id, service } = await params;
  if (!classIdPattern.test(id)) notFound();

  const { data: school, error } = await db.from("class_schools").select("owner_user_id")
    .eq("id", id).is("archived_at", null).maybeSingle();
  if (error) throw error;
  if (!school) notFound();

  const { published } = await readClassBusinessFront(id);
  if (!published?.standardPage || !published.entries.includes(service)) notFound();

  const links = await classBusinessFrontLinks(id, school.owner_user_id, published.entries);
  const items = recruitmentMenuItems(selectClassBusinessFrontLinks(published.entries, links), links);
  const item = items.find(entry => entry.key === service);
  if (!item) notFound();

  return <main className="min-h-screen bg-neutral-50 px-5 py-12 sm:py-20">
    <ClassServiceRecruitment item={item} />
  </main>;
}
