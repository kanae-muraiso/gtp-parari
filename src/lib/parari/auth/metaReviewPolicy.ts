// Preview review login is intentionally separate from the ordinary login route.
export type ReviewConfig = { host: string; userId: string; emailHash: string; workId: string; expiresAt: string };
const REVIEW_BRANCH = "feature/instagram-reels-20261222";
const REVIEW_DB = "https://nthvimbghnxiqrilwgkp.supabase.co";
const uuid = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

export function metaReviewConfig(host: string, env: Record<string, string | undefined>, now = Date.now()): ReviewConfig | null {
  if (env.VERCEL_ENV !== "preview" || env.VERCEL_GIT_COMMIT_REF !== REVIEW_BRANCH ||
      env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, "") !== REVIEW_DB || !env.PARARI_META_REVIEW_CONFIG) return null;
  try {
    const c = JSON.parse(env.PARARI_META_REVIEW_CONFIG) as ReviewConfig;
    if (!c || typeof c.host !== "string" || !/^[a-z0-9-]+\.vercel\.app$/.test(c.host) ||
        host !== c.host || !uuid.test(c.userId) || !uuid.test(c.workId) ||
        !/^[a-f0-9]{64}$/.test(c.emailHash) || !Number.isFinite(Date.parse(c.expiresAt)) ||
        Date.parse(c.expiresAt) <= now) return null;
    return { host: c.host, userId: c.userId, emailHash: c.emailHash, workId: c.workId, expiresAt: c.expiresAt };
  } catch { return null; }
}

export function isEmailOtpSession(amr: unknown): boolean {
  return Array.isArray(amr) && amr.some(a => a && (a.method === "otp" || a.method === "magiclink") ) &&
    !amr.some(a => a?.method === "password");
}

export async function reviewEmailMatches(email: string, expected: string): Promise<boolean> {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(email.trim().toLowerCase()));
  return Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2, "0")).join("") === expected;
}
