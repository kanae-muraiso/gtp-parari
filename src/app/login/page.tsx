// src/app/login/page.tsx
// 2026-12-28 JST / PART: Login request feedback and explicit retry guidance.
// Keep Supabase Auth authoritative; local cooldown is only UI anti-repeat guidance.

"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import {usePreferredUiLocale,setPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {normalizeUiLocale,localizedHref} from "@/lib/parari/i18n/locale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import LoginTurnstile from "@/components/parari/auth/LoginTurnstile";
import { authReturnTo } from "@/lib/parari/auth/returnTo";
import {
  classifyLoginError, needsLocalRetryWait, remainingRetrySeconds,
  restoreLocalRetryDeadline, LOGIN_RETRY_WAIT_SECONDS, LOGIN_RETRY_STORAGE_KEY,
  type LoginFeedback,
} from "@/lib/parari/auth/loginFeedback";
import type { MessageKey } from "@/lib/parari/i18n/messages";

// Set this public site key in Vercel BEFORE enabling CAPTCHA in Supabase Auth.
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";

const FEEDBACK_COPY: Partial<Record<LoginFeedback, MessageKey>> = {
  sending: "login.sending",
  accepted: "login.sent",
  rateLimited: "login.rateLimited",
  rejected: "login.rejected",
  unknown: "login.outcomeUnknown",
  securityRequired: "login.securityRequired",
  securityRetry: "login.securityRetry",
  securityRejected: "login.securityRejected",
  sessionCheckFailed: "login.sessionCheckFailed",
  unavailable: "login.unavailable",
};

export default function LoginPage() {
  const router = useRouter();
  const {t,locale}=usePreferredUiLocale("ja");
  React.useEffect(()=>{const lang=normalizeUiLocale(new URLSearchParams(location.search).get("lang"));if(lang)setPreferredUiLocale(lang)},[]);

  // Preserve the existing same-origin continuation for every registration path.
  function getReturnTo(currentLocale = locale) {
    if (typeof window === "undefined") return "/";
    const params = new URLSearchParams(window.location.search);
    const raw = authReturnTo(params);
    const locale = normalizeUiLocale(params.get("lang")) ?? currentLocale;
    const target=new URL(raw,window.location.origin);
    const path=target.pathname;
    return ["/","/extension","/lecture","/video-mixer","/packages","/my/video-mixer","/my/video-mixer/settings"].includes(path)?localizedHref(raw,locale):raw;
  }

  const [email, setEmail] = React.useState("");
  const [feedback, setFeedback] = React.useState<LoginFeedback>("idle");
  const isSending = feedback === "sending";
  const hasSent = feedback === "accepted";
  const inFlight = React.useRef(false);
  const [captchaToken, setCaptchaToken] = React.useState<string | null>(null);
  const [captchaResetNonce, setCaptchaResetNonce] = React.useState(0);
  const [authChecked, setAuthChecked] = React.useState(false);

  // One absolute deadline; the rendered seconds are derived from it, including
  // after browser backgrounding. Only the deadline (no email or auth data) is
  // optionally retained for a same-tab reload.
  const retryDeadline = React.useRef(0);
  const [cooldown, setCooldown] = React.useState(0);
  const waiting = cooldown > 0;

  React.useEffect(() => {
    const now = Date.now();
    try {
      retryDeadline.current = restoreLocalRetryDeadline(window.sessionStorage.getItem(LOGIN_RETRY_STORAGE_KEY), now);
    } catch { /* Browser storage may be unavailable. */ }
    setCooldown(remainingRetrySeconds(retryDeadline.current, now));
  }, []);

  React.useEffect(() => {
    if (!waiting) return;
    const update = () => setCooldown(remainingRetrySeconds(retryDeadline.current, Date.now()));
    const timer = window.setInterval(update, 250);
    window.addEventListener("focus", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", update);
      document.removeEventListener("visibilitychange", update);
    };
  }, [waiting]);

  function startLocalRetryWait() {
    retryDeadline.current = Date.now() + LOGIN_RETRY_WAIT_SECONDS * 1000;
    setCooldown(LOGIN_RETRY_WAIT_SECONDS);
    try { window.sessionStorage.setItem(LOGIN_RETRY_STORAGE_KEY, String(retryDeadline.current)); }
    catch { /* Keep the in-memory wait if storage is unavailable. */ }
  }

  React.useEffect(() => {
    let mounted = true;
    const check = async () => {
      if (!supabase) {
        if (mounted) { setFeedback("unavailable"); setAuthChecked(true); }
        return;
      }
      // A failed magic link must permit retry even if a previous session exists.
      if (new URLSearchParams(window.location.search).get("reauth") === "1") {
        if (mounted) setAuthChecked(true);
        return;
      }
      try {
        const { data, error } = await supabase.auth.getSession();
        if (!mounted) return;
        if (!error && data.session) {
          router.replace(getReturnTo());
          return;
        }
        if (error) setFeedback("sessionCheckFailed");
      } catch {
        if (mounted) setFeedback("sessionCheckFailed");
      }
      if (mounted) setAuthChecked(true);
    };
    void check();
    return () => { mounted = false; };
  }, [router]);

  function resetCaptcha() {
    setCaptchaToken(null);
    setCaptchaResetNonce(n => n + 1);
  }

  const sendMagicLink = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail || inFlight.current || Date.now() < retryDeadline.current || !supabase) return;
    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setFeedback("securityRequired");
      return;
    }

    inFlight.current = true; // Synchronous guard even before React updates.
    setFeedback("sending");

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
          emailRedirectTo: `${window.location.origin}/auth/callback?returnTo=${encodeURIComponent(getReturnTo())}&lang=${encodeURIComponent(locale)}`,
          ...(TURNSTILE_SITE_KEY ? { captchaToken: captchaToken! } : {}),
        },
      });
      const outcome = error ? classifyLoginError(error) : "accepted";
      if (needsLocalRetryWait(outcome)) startLocalRetryWait();
      if (TURNSTILE_SITE_KEY && error) resetCaptcha();
      // A successful Auth response confirms acceptance, not inbox delivery.
      setFeedback(outcome);
    } catch (error) {
      const outcome = classifyLoginError(error);
      if (needsLocalRetryWait(outcome)) startLocalRetryWait();
      if (TURNSTILE_SITE_KEY) resetCaptcha();
      setFeedback(outcome);
    } finally {
      inFlight.current = false;
    }
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await sendMagicLink();
  };

  const handleEditEmail = () => {
    if (inFlight.current) return;
    setFeedback("idle");
    // Editing does not clear the local wait. The provider limit may be
    // project-wide and is not released by changing the address.
    resetCaptcha();
  };

  const canSubmit = Boolean(supabase) && email.trim().length > 0 && !isSending && cooldown === 0 && (!TURNSTILE_SITE_KEY || Boolean(captchaToken));
  const feedbackKey = FEEDBACK_COPY[feedback];
  const actionableError = feedback === "rateLimited" || feedback === "rejected" ||
    feedback === "unknown" || feedback === "securityRejected" || feedback === "sessionCheckFailed" || feedback === "unavailable";
  const retryLabel = t("login.retryButtonIn").replace("{seconds}",String(cooldown));

  if (!authChecked) {
    return (
      <main lang={locale} className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
        <div role="status" className="rounded-2xl border p-6 text-sm opacity-70">{t("login.checkSession")}</div>
      </main>
    );
  }

  return (
    <main lang={locale} className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
      <div className="rounded-2xl border p-6">
        <div className="flex items-center justify-between gap-2"><div className="text-lg font-semibold">PARARI</div><PublicLocaleSelect locale={locale} inPlace disabled={isSending}/></div>
        {!hasSent ? (
          <>
            <div className="mt-2 space-y-2 text-sm leading-6 opacity-75">
              <p>{t("login.intro")}</p><p>{t("login.explain")}</p><p>{t("login.privacy")}</p>
            </div>
            <form onSubmit={handleSubmit}>
              <label htmlFor="login-email" className="mt-5 block text-xs opacity-70">{t("login.email")}</label>
              <input id="login-email" className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                value={email} onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com" type="email" autoComplete="email"
                required disabled={isSending}/>
              {TURNSTILE_SITE_KEY && <LoginTurnstile
                siteKey={TURNSTILE_SITE_KEY}
                onToken={setCaptchaToken}
                resetNonce={captchaResetNonce}
                disabled={isSending}
              />}
              {feedbackKey && <div role={actionableError ? "alert" : "status"}
                className={`mt-3 rounded-xl border p-3 text-sm leading-6 ${actionableError ? "border-amber-200 bg-amber-50 text-amber-950" : "border-neutral-200 text-neutral-700"}`}>
                {t(feedbackKey)}
                {feedback === "rateLimited" && <p className="mt-1">{t("login.rateLimitUnknown")}</p>}
              </div>}
              <button type="submit" className="mt-4 w-full rounded-xl bg-black px-3 py-2 text-sm text-white disabled:opacity-40" disabled={!canSubmit}>
                {isSending ? t("login.sending") : waiting ? retryLabel : t("login.send")}
              </button>
              {waiting && <p className="mt-2 text-xs leading-5 opacity-70">{t("login.retryButtonHint")}</p>}
            </form>
            <div className="mt-3 text-xs opacity-60">{t("login.sendHint")}</div>
          </>
        ) : (
          <>
            <div role="status" className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm leading-6 text-emerald-950">
              <div className="font-medium">{t("login.inbox")}</div>
              <p>{t("login.sent")}</p>
            </div>
            <div className="mt-3 break-all text-sm opacity-80">{email.trim()}</div>
            <div className="mt-4 space-y-2 text-sm leading-6 opacity-80">
              <p>{t("login.openLink")}</p><p>{t("login.newTab")}</p>
              <p>{t("login.closePage")}</p><p>{t("login.spam")}</p>
            </div>
            <button type="button" onClick={() => {
              if (inFlight.current || Date.now() < retryDeadline.current) return;
              if (TURNSTILE_SITE_KEY) {
                resetCaptcha();
                setFeedback("securityRetry");
              } else {
                void sendMagicLink();
              }
            }} className="mt-5 w-full rounded-xl bg-black px-3 py-2 text-sm text-white disabled:opacity-40" disabled={waiting}>
              {waiting ? retryLabel : t("login.resend")}
            </button>
            {waiting && <p className="mt-2 text-xs leading-5 opacity-70">{t("login.retryButtonHint")}</p>}
            <button type="button" onClick={handleEditEmail} className="mt-3 w-full rounded-xl border px-3 py-2 text-sm">
              {t("login.changeEmail")}
            </button>
          </>
        )}
      </div>
    </main>
  );
}
