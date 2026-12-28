// src/lib/parari/auth/returnTo.ts
// 2026-12-26 JST / PART: Shared, same-origin auth continuation.
// 作品のSSOTや購読権限には触れず、認証前の内部経路を保持する。

const INTERNAL_ORIGIN = "https://parari.invalid";

export function safeAuthReturnTo(raw: string | null | undefined): string {
  if (!raw || !raw.startsWith("/") || raw.startsWith("//") || /[\\\u0000-\u0020\u007f]/.test(raw)) return "/";
  try {
    const url = new URL(raw, INTERNAL_ORIGIN);
    if (url.origin !== INTERNAL_ORIGIN || url.pathname.startsWith("//")) return "/";
    const decodedPath = decodeURIComponent(url.pathname);
    if (decodedPath.startsWith("//") || /[\\\u0000-\u001f\u007f]/.test(decodedPath)) return "/";
    // Never send a completed sign-in directly back into its own auth flow.
    if (/^\/(?:login|auth\/callback)\/?$/i.test(decodedPath)) return "/";
    return `${url.pathname}${url.search}${url.hash}`;
  } catch {
    return "/";
  }
}

export function authReturnTo(params: URLSearchParams): string {
  return safeAuthReturnTo(params.get("returnTo") || params.get("next"));
}

export function authRetryHref(returnTo: string, lang: string): string {
  const params = new URLSearchParams({ returnTo: safeAuthReturnTo(returnTo), lang, reauth: "1" });
  return `/login?${params.toString()}`;
}

// Supabase link errors can arrive in either the query or the fragment.
// Expiration itself remains the Auth service's responsibility.
export type AuthCallbackErrorKey = "auth.linkInvalid" | "auth.noSession" | "auth.failed";

// These are Auth service decisions, not locally timed link expiration.
export function authLinkErrorKey(code: string | null | undefined): AuthCallbackErrorKey {
  return code === "otp_expired" || code === "flow_state_expired" || code === "flow_state_not_found"
    ? "auth.linkInvalid" : "auth.failed";
}

export function authCallbackError(url: URL): AuthCallbackErrorKey | null {
  for (const params of [url.searchParams, new URLSearchParams(url.hash.slice(1))]) {
    if (params.has("error") || params.has("error_code") || params.has("error_description")) {
      return authLinkErrorKey(params.get("error_code"));
    }
  }
  return null;
}
