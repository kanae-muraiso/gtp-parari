// src/app/auth/callback/page.tsx
// 2026/09/15 JST

"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import {usePreferredUiLocale,setPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {normalizeUiLocale} from "@/lib/parari/i18n/locale";
import {type MessageKey} from "@/lib/parari/i18n/messages";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";
import {authCallbackError,authLinkErrorKey,authReturnTo,authRetryHref,type AuthCallbackErrorKey} from "@/lib/parari/auth/returnTo";

// 2026-12-26 JST / PART: One recoverable callback for all registration paths.
type AuthOutcome = { returnTo: string; lang: ReturnType<typeof usePreferredUiLocale>["locale"]; error: AuthCallbackErrorKey | null };

export default function AuthCallbackPage() {
  const router = useRouter();
  const {t,locale}=usePreferredUiLocale("ja");
  const [status, setStatus] = React.useState<MessageKey>("auth.signing");
  const [retryHref, setRetryHref] = React.useState<string | null>(null);
  // React Strict Mode can repeat the effect. Exchange a one-use code only once.
  // Registration/login never changes APPLICATION history or consent.
  const pending = React.useRef<Promise<AuthOutcome> | null>(null);

  React.useEffect(() => {
    let active = true;
    const run = async (): Promise<AuthOutcome> => {
      const url = new URL(window.location.href);
      const returnTo = authReturnTo(url.searchParams);
      const lang = normalizeUiLocale(url.searchParams.get("lang")) ?? locale;
      const fail = (error: AuthCallbackErrorKey): AuthOutcome => ({returnTo,lang,error});
      // An expired or rejected link must never continue with a previous session.
      const linkError = authCallbackError(url);
      if (linkError) return fail(linkError);
      if (!supabase) return fail("auth.failed");
      try {
        const code = url.searchParams.get("code");
        if(normalizeUiLocale(url.searchParams.get("lang")))setPreferredUiLocale(lang);
        setStatus("auth.signing");

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            return fail(authLinkErrorKey(error.code));
          }
        }

        const { data, error } = await supabase.auth.getSession();
        if (error) {
          return fail("auth.failed");
        }

        if (!data.session) {
          return fail("auth.noSession");
        }

        // Past guest bookings may be claimed only by the member's explicit
        // action in /my/applications, not as a side effect of sign-in.

        const targetPath=new URL(returnTo,window.location.origin);
        if(targetPath.origin===window.location.origin&&(targetPath.pathname==="/video-mixer"||targetPath.pathname==="/my/video-mixer"||targetPath.pathname.startsWith("/my/video-mixer/"))){
          try{await rememberVideoHome();}catch(error){console.warn("VIDEO startup preference will be retried on entry",error);}
        }
        return {returnTo,lang,error:null};
      } catch {
        return fail("auth.failed");
      }
    };

    if (!pending.current) pending.current = run();
    void pending.current.then(result => {
      if (!active) return;
      if (result.error) {
        setPreferredUiLocale(result.lang);
        setStatus(result.error);
        setRetryHref(authRetryHref(result.returnTo,result.lang));
      } else {
        setStatus("auth.completed");
        router.replace(result.returnTo);
      }
    });
    return () => { active = false; };
  }, [router]);

  return (
    <main lang={locale} className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
      <div className="rounded-2xl border p-6">
        <div className="text-lg font-semibold">PARARI</div>
        <div role={retryHref ? "alert" : "status"} className="mt-3 text-sm leading-6">{t(status)}</div>
        {retryHref && <a href={retryHref} className="mt-4 inline-block rounded-xl bg-black px-4 py-3 text-sm text-white">{t("auth.reissueLink")}</a>}
      </div>
    </main>
  );
}
