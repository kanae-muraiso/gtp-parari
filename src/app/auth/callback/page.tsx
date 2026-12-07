// src/app/auth/callback/page.tsx
// 2026/09/15 JST

"use client";

import React from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";
import {usePreferredUiLocale,setPreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import {normalizeUiLocale} from "@/lib/parari/i18n/locale";
import {translate,type MessageKey} from "@/lib/parari/i18n/messages";
import {rememberVideoHome} from "@/lib/parari/workspace/videoHome";

export default function AuthCallbackPage() {
  const router = useRouter();
  const {t,locale}=usePreferredUiLocale("ja");
  const [status, setStatus] = React.useState("");

  React.useEffect(() => {
    const run = async () => {
      try {
        const url = new URL(window.location.href);
        const code = url.searchParams.get("code");
        const lang=normalizeUiLocale(url.searchParams.get("lang"))??locale;
        if(normalizeUiLocale(url.searchParams.get("lang")))setPreferredUiLocale(lang);
        const msg=(key:MessageKey)=>translate(lang,key);
        setStatus(msg("auth.signing"));

        // returnTo / next が明示されている場合は、その導線を優先する。
        // 通常ログインは / に戻し、起動画面設定をそこで解決する。
        const rawReturnTo =
          url.searchParams.get("returnTo") ||
          url.searchParams.get("next") ||
          "/";

        const returnTo =
          rawReturnTo.startsWith("/") && !rawReturnTo.startsWith("//") && !rawReturnTo.includes("\\")
            ? rawReturnTo
            : "/";

        if (code) {
          const { error } = await supabase.auth.exchangeCodeForSession(code);
          if (error) {
            setStatus(msg("auth.failed")+": " + error.message);
            return;
          }
        }

        const { data, error } = await supabase.auth.getSession();
        if (error) {
          setStatus(msg("auth.failed")+": " + error.message);
          return;
        }

        if (!data.session) {
          setStatus(msg("auth.noSession"));
          return;
        }

        // Magic Linkでメール所有が確認された後にだけ、
        // 同じメールで申し込まれたゲストAPPLICATIONをこのユーザーへ紐付ける。
        // claimに失敗してもログイン自体は成功させる。
        setStatus(msg("auth.checking"));

        try {
          const claimResponse = await fetch(
            "/api/application/claim-guest",
            {
              method: "POST",
              headers: {
                Authorization: `Bearer ${data.session.access_token}`,
              },
            },
          );

          if (!claimResponse.ok) {
            const claimResult = await claimResponse
              .json()
              .catch(() => null);

            console.warn(
              "guest application claim did not complete",
              claimResult,
            );
          }
        } catch (claimError) {
          console.warn(
            "guest application claim failed",
            claimError,
          );
        }

        const targetPath=new URL(returnTo,window.location.origin);
        if(targetPath.origin===window.location.origin&&(targetPath.pathname==="/video-mixer"||targetPath.pathname==="/my/video-mixer"||targetPath.pathname.startsWith("/my/video-mixer/"))){
          try{await rememberVideoHome();}catch(error){console.warn("VIDEO startup preference will be retried on entry",error);}
        }
        router.replace(returnTo);
      } catch (e) {
        setStatus(t("auth.failed"));
      }
    };

    void run();
  }, [router]);

  return (
    <main lang={locale} className="min-h-screen p-6">
      <div className="text-sm opacity-70">{status||t("auth.signing")}</div>
    </main>
  );
}
