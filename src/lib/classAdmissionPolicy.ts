import "server-only";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";
import type { ClassProduct } from "@/lib/classProduct";

export async function readClassAdmissionPolicy(schoolId: string, classId: string | null | undefined, fallback: {
  terms: string; payment: "free" | "onsite" | "advance";
}) {
  if (!classId) return fallback;
  const result = await db.from("school_classes").select("product:school_class_products(design)")
    .eq("school_id", schoolId).eq("id", classId).maybeSingle();
  if (result.error) throw result.error;
  const relation = result.data?.product;
  const product = (Array.isArray(relation) ? relation[0] : relation) as {design?:ClassProduct}|null|undefined;
  const design = product?.design;
  const terms = typeof design?.termsRequired === "boolean"
    ? design.termsRequired ? design.termsText ?? "" : ""
    : fallback.terms;
  const method = design?.paymentMethods?.[0];
  const payment = method === "onsite" ? "onsite" : method ? "advance" : fallback.payment;
  return { terms, payment };
}
