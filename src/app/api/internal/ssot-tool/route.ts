// 2026-12-17 JST | Internal tool delivery. Keep private HTML out of public assets.
import { createHash } from "node:crypto";
import { brotliDecompressSync } from "node:zlib";
import type { NextRequest } from "next/server";
import { authenticateInternalAdmin } from "@/lib/auth/internalAdmin";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// Private SSOT contract build a9ee9124 (STEP 5). Encode HTML with Brotli, then base64.
// Pin its digest before rendering the trusted document on the application origin.
const digest =
  "6a02b36538f00533658c87eef682b46193f665741826e7705431bd1d2591b4d9";
const headers = {
  "Cache-Control": "private, no-store",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "X-Content-Type-Options": "nosniff",
  Vary: "Authorization",
};

export async function GET(request: NextRequest) {
  try {
    const auth = await authenticateInternalAdmin(request);
    if (auth.ok === false) return new Response(null, { status: auth.status, headers });
    const packed = process.env.PARARI_SSOT_TOOL_BR;
    if (packed) {
      const html = brotliDecompressSync(Buffer.from(packed, "base64"), {
        maxOutputLength: 512 * 1024,
      });
      if (createHash("sha256").update(html).digest("hex") === digest) {
        return new Response(html.toString("utf8"), {
          headers: { ...headers, "Content-Type": "text/plain; charset=utf-8" },
        });
      }
    }
  } catch {
    // Fail closed without logging the document or credentials.
  }
  return new Response(null, { status: 503, headers });
}
