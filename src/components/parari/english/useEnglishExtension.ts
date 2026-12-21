// 2026-12-22 JST — Account display preference, independent of plan and staff authorization.
"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { ENGLISH_AUTHORING_PREFERENCE } from "@/lib/parari/english/dictionary";

// Reuse the existing opt-in, so existing English authors need not configure it again.
// Never use this UI preference to grant access to paid or administrative APIs.
export function useEnglishExtension() {
  const [enabled, setEnabled] = useState(false);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    if (!supabase) { setLoading(false); return; }
    let live = true;
    let generation = 0;
    const client = supabase;
    async function reload() {
      const current = ++generation;
      try {
        const { data: { session }, error } = await client.auth.getSession();
        if (live && current === generation) setEnabled(!error && session?.user?.user_metadata?.[ENGLISH_AUTHORING_PREFERENCE] === true);
      } catch {
        if (live && current === generation) setEnabled(false);
      } finally {
        if (live && current === generation) setLoading(false);
      }
    }
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, session) => {
      generation++;
      if (live) {
        setEnabled(session?.user?.user_metadata?.[ENGLISH_AUTHORING_PREFERENCE] === true);
        setLoading(false);
      }
    });
    void reload();
    window.addEventListener("focus", reload);
    return () => {
      live = false;
      subscription.unsubscribe();
      window.removeEventListener("focus", reload);
    };
  }, []);
  return { enabled, loading };
}
