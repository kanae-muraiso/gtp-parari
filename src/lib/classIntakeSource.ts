import "server-only";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import { classRecruitmentOfferRoute } from "@/lib/classRecruitmentOfferRoute";
import type { ClassProduct } from "@/lib/classProduct";
import type { SchoolClass } from "@/lib/classes";

const columns = "public_id,school_id,information,kind,route,application_text,payment_mode,payment_url,arrival_text,confirmation_text,booking_weeks,office_duration,office_location,show_class_schedule,audience";

export async function readClassIntakeSource(id: string) {
  const offer = await db.from("school_recruitment_offers").select("id,school_id,name,information,class_ids,enabled,route_override,audience_override").eq("id", id).maybeSingle();
  if (offer.error) throw offer.error;
  if (offer.data && !offer.data.enabled) return null;
  const query = db.from("school_recruitment").select(columns).eq("enabled", true);
  const recruitment = await (offer.data ? query.eq("school_id", offer.data.school_id) : query.eq("public_id", id)).maybeSingle();
  if (recruitment.error) throw recruitment.error;
  let route = offer.data?.route_override ?? recruitment.data?.route;
  if (offer.data && recruitment.data && offer.data.class_ids?.length) {
    const classes = await db.from("school_classes").select("id,product_id").eq("school_id", offer.data.school_id).in("id", offer.data.class_ids);
    if (classes.error) throw classes.error;
    const productIds = [...new Set((classes.data ?? []).flatMap(item => item.product_id ? [item.product_id] : []))];
    if (productIds.length) {
      const products = await db.from("school_class_products").select("id,design").eq("school_id", offer.data.school_id).in("id", productIds);
      if (products.error) throw products.error;
      route = classRecruitmentOfferRoute(offer.data, classes.data as Pick<SchoolClass, "id" | "product_id">[],
        (products.data ?? []).map(item => ({ ...item, design: item.design as ClassProduct })), recruitment.data.route);
    }
  }
  // Legacy business audiences are fallback only; class-specific audiences come from the product.
  let audience = offer.data?.audience_override ?? recruitment.data?.audience;
  if (recruitment.data && !audience) {
    const setting = await db.from("school_admission_settings").select("briefing_design").eq("school_id", recruitment.data.school_id).maybeSingle();
    if (setting.error) throw setting.error;
    audience = setting.data?.briefing_design?.audience === "minor" ? "minor" : "adult";
  }
  return recruitment.data ? { recruitment: { ...recruitment.data, audience, route }, offer: offer.data ? { ...offer.data, information: offer.data.information?.trim() ? offer.data.information : recruitment.data.information } : null } : null;
}
