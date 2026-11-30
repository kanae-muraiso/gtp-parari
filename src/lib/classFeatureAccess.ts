import "server-only";
import { supabaseAdmin as db } from "@/lib/billing/supabaseAdmin";

// Existing monitor owners can exercise CLASS B without a billing contract.
export async function hasClassBMonitorAccess(userId: string): Promise<boolean> {
  if (process.env.VERCEL_ENV !== "production" && (process.env.VERCEL_ENV !== "preview" ||
      process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !== "https://nthvimbghnxiqrilwgkp.supabase.co")) return false;
  const { data, error } = await db.from("profiles").select("is_monitor").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.is_monitor === true;
}
export async function classFeatureAccess(schoolId: string, userId: string) {
  const [school, monitor, entitlement] = await Promise.all([
    db.from("class_schools").select("id,owner_user_id").eq("id",schoolId).is("archived_at",null).maybeSingle(),
    hasClassBMonitorAccess(userId),
    db.from("class_feature_plans").select("plan,active_until").eq("school_id",schoolId).maybeSingle(),
  ]);
  if (school.error||entitlement.error) throw school.error??entitlement.error;
  if (!school.data || school.data.owner_user_id !== userId) return { canManage: false, canCreateEvents: false, plan: "a" as const };
  const active = entitlement.data?.plan === "b" &&
    (!entitlement.data.active_until || Date.parse(entitlement.data.active_until)>Date.now());
  // CLASS A includes one event slot per business; APPLICATION Lite has its own quota.
  return { canManage: true, canCreateEvents: true, plan: (active||monitor?"b":"a") as "a"|"b" };
}
