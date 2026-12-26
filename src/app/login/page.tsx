// apps/tools/parari/src/app/login/page.tsx
// apps/tools/parari/src/app/login/page.tsx
// 2026-05-30 JST

"use client";

/**
 * PART: Login page with anti-repeat-send UX
 * コメント:
 * - マジックリンク送信後は「確認待ち画面」に切り替える
 * - 送信直後の再送事故を防ぐため cooldown を入れる
 * - email rate limit exceeded を起こしにくくする
 * - メールアドレスを修正したい場合は入力画面へ戻れる
 * - 既ログインなら login 画面を見せず / へ送る
 */

import React from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";
import {usePreferredUiLocale,setPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {normalizeUiLocale,localizedHref} from "@/lib/parari/i18n/locale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import LoginTurnstile from "@/components/parari/auth/LoginTurnstile";
import { authReturnTo } from "@/lib/parari/auth/returnTo";

const RESEND_COOLDOWN_SEC = 60;
// Set this public site key in Vercel BEFORE enabling CAPTCHA in Supabase Auth.
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";

export default function LoginPage() {
    const router = useRouter();
    const {t,locale}=usePreferredUiLocale("ja");
    React.useEffect(()=>{const lang=normalizeUiLocale(new URLSearchParams(location.search).get("lang"));if(lang)setPreferredUiLocale(lang)},[]);


    /**
     * PART: getReturnTo
     * コメント:
     * - returnTo と next の両方を受け取れるようにする
     * - APPLICATIONパネル側が /login?next=... で送ってきても元ページへ戻れる
     * - 外部URLへ飛ばされないよう、内部パスだけ許可する
     */
    // 2026-12-26 JST / PART: Shared auth continuation and explicit retry.
    function getReturnTo(currentLocale = locale) {
      if (typeof window === "undefined") return "/";

      const params = new URLSearchParams(window.location.search);
      const raw = authReturnTo(params);
      const locale = normalizeUiLocale(params.get("lang")) ?? currentLocale;

      // Preserve the chosen language only on migrated internal destinations.
      const target=new URL(raw,window.location.origin);
      const path=target.pathname;
      return ["/","/extension","/lecture","/video-mixer","/packages","/my/video-mixer","/my/video-mixer/settings"].includes(path)?localizedHref(raw,locale):raw;
    }

  const [email, setEmail] = React.useState("");
  const [status, setStatus] = React.useState<string>("");
  const [isSending, setIsSending] = React.useState(false);
  const [captchaToken, setCaptchaToken] = React.useState<string | null>(null);
  const [captchaResetNonce, setCaptchaResetNonce] = React.useState(0);

  /**
   * PART: auth check ready
   * コメント:
   * - 既ログイン判定が終わるまで login UI を出さない
   * - チラつき防止
   */
  const [authChecked, setAuthChecked] = React.useState(false);

  /**
   * PART: sent state
   * コメント:
   * - true になったら入力フォームではなく確認待ち画面を表示する
   */
  const [hasSent, setHasSent] = React.useState(false);

  /**
   * PART: cooldown
   * コメント:
   * - 再送可能になるまでの残り秒数
   */
  const [cooldown, setCooldown] = React.useState(0);

  /**
   * PART: existing session guard
   * コメント:
   * - 既にログイン済みなら / に送る
   * - login タブを後で開いても不要なログイン画面を見せない
   */
  React.useEffect(() => {
    let mounted = true;

    const check = async () => {
      if (!supabase) {
        if (mounted) { setStatus(t("auth.failed")); setAuthChecked(true); }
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
      } catch {
        if (mounted) setStatus(t("auth.failed"));
      }
      if (mounted) setAuthChecked(true);
    };

    void check();

    return () => {
      mounted = false;
    };
  }, [router]);

  React.useEffect(() => {
    if (cooldown <= 0) return;

    const timer = window.setInterval(() => {
      setCooldown((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => window.clearInterval(timer);
  }, [cooldown]);

  /**
   * PART: send magic link
   * コメント:
   * - 成功後は確認待ち画面へ切り替える
   * - cooldown 中は再送しない
   */
  const sendMagicLink = async () => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) return;
    if (isSending) return;
    if (cooldown > 0) return;
    if (!supabase) return;
    if (TURNSTILE_SITE_KEY && !captchaToken) {
      setStatus(t("login.securityRequired"));
      return;
    }

    setIsSending(true);
    setStatus(t("login.sending"));

    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: normalizedEmail,
        options: {
            emailRedirectTo: `${window.location.origin}/auth/callback?returnTo=${encodeURIComponent(getReturnTo())}&lang=${encodeURIComponent(locale)}`,
            ...(TURNSTILE_SITE_KEY ? { captchaToken: captchaToken! } : {}),
        },
      });
      if (error) {
        setStatus(t("login.sendFailed") + error.message);
        if (TURNSTILE_SITE_KEY) setCaptchaResetNonce(n => n + 1);
        return;
      }
      setHasSent(true);
      setCooldown(RESEND_COOLDOWN_SEC);
      setStatus(t("login.sent"));
    } catch {
      setStatus(t("auth.failed"));
      if (TURNSTILE_SITE_KEY) setCaptchaResetNonce(n => n + 1);
    } finally {
      setIsSending(false);
    }
  };

  /**
   * PART: form submit
   * コメント:
   * - Enter / Return で送信
   */
  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    await sendMagicLink();
  };

  /**
   * PART: edit email
   * コメント:
   * - メールアドレスを修正したい場合に入力画面へ戻す
   */
  const handleEditEmail = () => {
    setHasSent(false);
    setStatus("");
    setCooldown(0);
    setCaptchaToken(null);
    setCaptchaResetNonce(n => n + 1);
  };

  const canSubmit = Boolean(supabase) && email.trim().length > 0 && !isSending && cooldown === 0 && (!TURNSTILE_SITE_KEY || Boolean(captchaToken));
  const maskedEmail = email.trim();

  /**
   * PART: auth loading
   * コメント:
   * - 既ログイン判定中は何も見せず、チラつきを防ぐ
   */
  if (!authChecked) {
    return (
      <main lang={locale} className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
        <div className="rounded-2xl border p-6 text-sm opacity-70">
          {t("login.checkSession")}
        </div>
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
                       <p>
                         {t("login.intro")}
                       </p>
                       <p>
                         {t("login.explain")}
                       </p>
                       <p>
                         {t("login.privacy")}
                       </p>
                     </div>

            <form onSubmit={handleSubmit}>
              <label className="mt-5 block text-xs opacity-70">{t("login.email")}</label>
              <input
                className="mt-1 w-full rounded-xl border px-3 py-2 text-sm"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                type="email"
                autoComplete="email"
              />

              {TURNSTILE_SITE_KEY && <LoginTurnstile
                siteKey={TURNSTILE_SITE_KEY}
                onToken={setCaptchaToken}
                resetNonce={captchaResetNonce}
                disabled={isSending}
              />}

              <button
                type="submit"
                className="mt-4 w-full rounded-xl bg-black px-3 py-2 text-sm text-white disabled:opacity-40"
                disabled={!canSubmit}
              >
                {isSending ? t("login.sending") : t("login.send")}
              </button>
            </form>

            <div className="mt-3 text-xs opacity-60">
              {t("login.sendHint")}
            </div>

            {status ? <div className="mt-3 text-xs opacity-70">{status}</div> : null}
          </>
        ) : (
          <>
            <div className="mt-2 text-base font-medium">{t("login.inbox")}</div>

            <div className="mt-3 break-all text-sm opacity-80">
              {maskedEmail}
            </div>

             <div className="mt-4 space-y-2 text-sm leading-6 opacity-80">
               <p>
                 {t("login.openLink")}
               </p>
               <p>
                 {t("login.newTab")}
               </p>
               <p>
                 {t("login.closePage")}
               </p>
               <p>
                 {t("login.spam")}
               </p>
             </div>
            <button
              type="button"
              onClick={() => {
                if (TURNSTILE_SITE_KEY) {
                  setHasSent(false);
                  setCaptchaToken(null);
                  setCaptchaResetNonce(n => n + 1);
                  setStatus(t("login.securityRetry"));
                } else {
                  void sendMagicLink();
                }
              }}
              className="mt-5 w-full rounded-xl bg-black px-3 py-2 text-sm text-white disabled:opacity-40"
              disabled={isSending || cooldown > 0}
            >
              {isSending
                ? t("login.resending")
                : cooldown > 0
                  ? t("login.resendIn").replace("{seconds}",String(cooldown))
                  : t("login.resend")}
            </button>

            <button
              type="button"
              onClick={handleEditEmail}
              className="mt-3 w-full rounded-xl border px-3 py-2 text-sm"
              disabled={isSending}
            >
              {t("login.changeEmail")}
            </button>

            {status ? <div className="mt-3 text-xs opacity-70">{status}</div> : null}
          </>
        )}
      </div>
    </main>
  );
}
