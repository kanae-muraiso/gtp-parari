"use client";

// PART: Login security check and recovery (2026-12-22 19:12 JST)
// Keep token validation mandatory; recover the widget without clearing the login form.
import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {legacyUiLanguage} from "@/lib/parari/i18n/locale";

type TurnstileClient = {
  render: (container: HTMLElement, settings: {
    sitekey: string;
    callback: (token: string) => void;
    "expired-callback": () => void;
    "error-callback": (errorCode: string) => void;
    "timeout-callback": () => void;
    theme: "auto";
    language?: "ja"|"en";
  }) => string;
  remove: (widgetId: string) => void;
  reset: (widgetId: string) => void;
};

type CheckState =
  | {kind: "loading" | "checking" | "verified" | "expired" | "timeout"}
  | {kind: "error"; code: string | null; retryable: boolean}
  | {kind: "unavailable"};

function turnstileApi(): TurnstileClient | undefined {
  return (window as Window & { turnstile?: TurnstileClient }).turnstile;
}

// Only display a documented numeric reference; never surface raw provider error data.
function safeErrorCode(value: unknown): string | null {
  const code = typeof value === "string" || typeof value === "number" ? String(value) : "";
  return /^\d{6}$/.test(code) ? code : null;
}

// Cloudflare identifies these error families/codes as recoverable.
// Configuration errors and unknown codes are not automatically retried by PARARI.
function canRetryCode(code: string | null): boolean {
  return code !== null && (/^(300|600)\d{3}$/.test(code) || ["110600", "110620", "200500"].includes(code));
}

/**
 * Only a public site key is accepted here. Never expose the Turnstile secret.
 * Supabase Auth validates captchaToken after CAPTCHA is enabled in its dashboard.
 */
export default function LoginTurnstile({
  siteKey,
  onToken,
  resetNonce,
  disabled = false,
}: {
  siteKey: string;
  onToken: (token: string | null) => void;
  resetNonce: number;
  disabled?: boolean;
}) {
  const {t,locale}=usePreferredUiLocale("ja");
  const language=legacyUiLanguage(locale);
  const container = useRef<HTMLDivElement>(null);
  const widget = useRef<string | null>(null);
  const tokenCallback = useRef(onToken);
  const [ready, setReady] = useState(false);
  const [state, setState] = useState<CheckState>({kind: "loading"});
  tokenCallback.current = onToken;

  function resetCheck() {
    tokenCallback.current(null);
    const api = turnstileApi();
    if (!api || widget.current === null) {
      setState({kind: "unavailable"});
      return;
    }
    setState({kind: "checking"});
    try {
      api.reset(widget.current);
    } catch {
      setState({kind: "unavailable"});
    }
  }

  useEffect(() => {
    if (!ready || !container.current) return;
    const api = turnstileApi();
    if (!api) {
      tokenCallback.current(null);
      setState({kind: "unavailable"});
      return;
    }
    let active = true;
    setState({kind: "checking"});
    tokenCallback.current(null);

    let id: string;
    try {
      id = api.render(container.current, {
        sitekey: siteKey,
        theme: "auto",
        language,
        callback: (token) => {
          if (!active) return;
          tokenCallback.current(token);
          setState({kind: "verified"});
        },
        "expired-callback": () => {
          if (!active) return;
          tokenCallback.current(null);
          setState({kind: "expired"});
        },
        "error-callback": (errorCode) => {
          if (!active) return;
          tokenCallback.current(null);
          const code = safeErrorCode(errorCode);
          setState({kind: "error", code, retryable: canRetryCode(code)});
        },
        "timeout-callback": () => {
          if (!active) return;
          tokenCallback.current(null);
          setState({kind: "timeout"});
        },
      });
    } catch {
      active = false;
      tokenCallback.current(null);
      setState({kind: "unavailable"});
      return;
    }
    widget.current = id;
    return () => {
      active = false;
      tokenCallback.current(null);
      widget.current = null;
      api.remove(id);
    };
  }, [ready, siteKey,language]);

  useEffect(() => {
    if (resetNonce === 0 || widget.current === null) return;
    resetCheck();
  }, [resetNonce]);

  const retryable = state.kind === "expired" || state.kind === "timeout" ||
    (state.kind === "error" && state.retryable);
  const failureMessage = state.kind === "expired" ? t("auth.securityExpired")
    : state.kind === "timeout" ? t("auth.securityTimeout")
    : state.kind === "error" && state.retryable ? t("auth.securityFailed")
    : state.kind === "error" || state.kind === "unavailable" ? t("auth.securityUnavailable")
    : null;

  return <div className="mt-4 space-y-2" aria-label={t("auth.security")}>
    <Script
      src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      strategy="afterInteractive"
      onReady={() => setReady(true)}
      onError={() => { setState({kind: "unavailable"}); tokenCallback.current(null); }}
    />
    <div ref={container} className="min-h-16" />
    {state.kind === "loading" && <p role="status" className="text-xs text-neutral-600">{t("auth.securityLoading")}</p>}
    {state.kind === "checking" && <p role="status" className="text-xs text-neutral-600">{t("auth.securityChecking")}</p>}
    {state.kind === "verified" && <p role="status" className="text-xs text-neutral-600">{t("auth.securityVerified")}</p>}
    {failureMessage && <div role="alert" className="space-y-1 text-xs text-red-700">
      <p>{failureMessage}</p>
      {state.kind === "error" && state.code && <p>{t("auth.securityErrorCode").replace("{code}", state.code)}</p>}
    </div>}
    {retryable && <button type="button" disabled={disabled} onClick={resetCheck}
      className="rounded-lg border border-neutral-300 px-3 py-2 text-xs font-medium text-neutral-800 disabled:opacity-40">
      {t("auth.securityRetry")}
    </button>}
  </div>;
}
