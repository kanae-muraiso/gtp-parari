// 2026-12-28 JST / PART: Login request outcome and local retry guidance.
// Supabase Auth is authoritative. The local deadline is only UI anti-repeat
// guidance, never the provider's rate-limit reset time or an auth credential.
export type LoginFeedback =
  | "idle" | "sending" | "accepted" | "rateLimited" | "rejected"
  | "unknown" | "securityRequired" | "securityRetry" | "securityRejected"
  | "sessionCheckFailed" | "unavailable";

export const LOGIN_RETRY_WAIT_SECONDS = 60;
export const LOGIN_RETRY_STORAGE_KEY = "parari:auth:retry-not-before";

export function classifyLoginError(error: unknown): LoginFeedback {
  const data = typeof error === "object" && error !== null
    ? error as { code?: unknown; status?: unknown }
    : {};
  const code = typeof data.code === "string" ? data.code : "";
  const status = typeof data.status === "number" ? data.status : undefined;

  if (status === 429 || code === "over_email_send_rate_limit" || code === "over_request_rate_limit") {
    return "rateLimited";
  }
  if (code === "captcha_failed") return "securityRejected";
  // A response denying the request can be described as a rejection.
  // Do not reveal account existence, provider-specific details or raw errors.
  if (status !== undefined && status >= 400 && status < 500 && status !== 408) {
    return "rejected";
  }
  // Transport/timeout/server failures may occur after acceptance. Never claim
  // either delivery or definitive non-delivery when the result is unknown.
  return "unknown";
}

export function needsLocalRetryWait(feedback: LoginFeedback): boolean {
  return feedback === "accepted" || feedback === "rateLimited" || feedback === "unknown";
}

export function remainingRetrySeconds(deadline: number, now: number): number {
  return Math.max(0, Math.ceil((deadline - now) / 1000));
}

export function restoreLocalRetryDeadline(value: string | null, now: number): number {
  const deadline = Number(value);
  // Ignore corrupt or stale browser storage; it is not a permission check.
  return Number.isFinite(deadline) && deadline > now &&
    deadline <= now + LOGIN_RETRY_WAIT_SECONDS * 1000 ? deadline : 0;
}
