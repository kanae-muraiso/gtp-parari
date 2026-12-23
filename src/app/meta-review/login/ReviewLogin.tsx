"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@supabase/supabase-js";
import { supabase } from "@/lib/supabaseClient";
import LoginTurnstile from "@/components/parari/auth/LoginTurnstile";
import { isEmailOtpSession, reviewEmailMatches } from "@/lib/parari/auth/metaReviewPolicy";

const siteKey = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim() || "";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL || "";
const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";
const primary = "w-full rounded-xl bg-neutral-900 px-4 py-3 text-sm font-semibold text-white disabled:opacity-40";
const field = "mt-1 w-full rounded-xl border border-neutral-300 px-3 py-2 text-sm";
const secondary = "w-full rounded-xl border border-neutral-300 px-4 py-3 text-sm font-semibold disabled:opacity-40";

function newPassword() {
  // 256 bits from Web Crypto; prefix satisfies a strong mixed-character policy.
  return "Aa1!" + Array.from(crypto.getRandomValues(new Uint8Array(32)), b => b.toString(16).padStart(2, "0")).join("");
}

export default function ReviewLogin({ userId, emailHash, workId }: { userId: string; emailHash: string; workId: string }) {
  const [mode, setMode] = useState<"loading" | "login" | "owner" | "signedIn" | "other">("loading");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [generated, setGenerated] = useState("");
  const [verified, setVerified] = useState(false);
  const [visible, setVisible] = useState(false);
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [resetNonce, setResetNonce] = useState(0);
  const locking = useRef(false);

  useEffect(() => {
    let active = true;
    (async () => {
      if (!supabase) { if (active) { setStatus("Authentication is unavailable."); setMode("login"); } return; }
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) { if (active) setMode("login"); return; }
        const { data: { user }, error } = await supabase.auth.getUser();
        if (!active) return;
        if (error || !user) { setMode("login"); return; }
        if (user.id !== userId || !user.email || !(await reviewEmailMatches(user.email, emailHash))) {
          if (active) setMode("other");
          return;
        }
        const { data } = await supabase.auth.getClaims();
        if (!active) return;
        setEmail(user.email);
        setMode(data?.claims?.sub === userId && isEmailOtpSession(data.claims.amr) ? "owner" : "signedIn");
      } catch { if (active) { setStatus("Unable to check your session."); setMode("login"); } }
    })();
    return () => { active = false; };
  }, [emailHash, userId]);

  function resetCaptcha() { if (siteKey) { setToken(null); setResetNonce(n => n + 1); } }

  async function signIn(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (locking.current || !supabase || !password || (siteKey && !token)) return;
    locking.current = true; setBusy(true); setStatus("");
    try {
      // Only the explicitly configured review identity can use this UI.
      if (!(await reviewEmailMatches(email, emailHash))) throw Error("credentials");
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(), password,
        ...(siteKey && token ? { options: { captchaToken: token } } : {}),
      });
      if (error || !data.session || !data.user) throw Error("credentials");
      if (data.user.id !== userId) {
        await supabase.auth.signOut({ scope: "local" });
        throw Error("credentials");
      }
      setPassword(""); setMode("signedIn"); setStatus("Signed in successfully.");
    } catch { setStatus("Unable to sign in. Check the review credentials and security check."); }
    finally { locking.current = false; setBusy(false); setPassword(""); resetCaptcha(); }
  }

  async function provision() {
    if (locking.current || !supabase || mode !== "owner" || generated) return;
    locking.current = true; setBusy(true); setStatus(""); setVerified(false);
    try {
      // Auth verifies the current user. Never accept a requested target user ID.
      const { data: { user }, error } = await supabase.auth.getUser();
      const { data: claims } = await supabase.auth.getClaims();
      if (error || user?.id !== userId || !user.email ||
          !(await reviewEmailMatches(user.email, emailHash)) ||
          claims?.claims?.sub !== userId || !isEmailOtpSession(claims.claims.amr)) throw Error("account");
      const secret = newPassword();
      const { data, error: updateError } = await supabase.auth.updateUser({ password: secret });
      if (updateError || data.user?.id !== userId) throw Error("setup");
      setGenerated(secret);
      setStatus("Review password created. Verify it before sharing it with Meta.");
    } catch { setStatus("Could not create the password. Sign in through the email link again and retry; no credentials were shown."); }
    finally { locking.current = false; setBusy(false); }
  }

  async function verify() {
    if (locking.current || !generated || !url || !anonKey || (siteKey && !token)) return;
    locking.current = true; setBusy(true); setStatus("");
    // Independent Auth client: no persisted or pre-existing session.
    const verifier = createClient(url, anonKey, { auth: {
      persistSession: false, autoRefreshToken: false, detectSessionInUrl: false,
      storageKey: "parari-meta-review-verifier",
    } });
    try {
      const { data, error } = await verifier.auth.signInWithPassword({
        email, password: generated,
        ...(siteKey && token ? { options: { captchaToken: token } } : {}),
      });
      if (error || !data.session || data.user?.id !== userId) throw Error("verification");
      const { data: identity, error: identityError } = await verifier.auth.getUser();
      if (identityError || identity.user?.id !== userId) throw Error("verification");
      const { error: signOutError } = await verifier.auth.signOut({ scope: "local" });
      if (signOutError) throw Error("cleanup");
      setVerified(true); setStatus("Verified: a fresh, independent password login succeeded. Save the review password now; it disappears when you leave this page.");
    } catch { setStatus("Password verification did not complete. Keep the generated password and retry after the security check."); }
    finally { locking.current = false; setBusy(false); resetCaptcha(); }
  }

  async function copy() {
    try { await navigator.clipboard.writeText(generated); setStatus("Review password copied. Store it securely; do not place it in public files."); }
    catch { setStatus("Clipboard is unavailable. Reveal and copy the password manually."); }
  }

  async function logout() {
    if (!supabase || locking.current) return;
    locking.current = true; setBusy(true);
    try {
      const { error } = await supabase.auth.signOut({ scope: "local" });
      if (error) throw error;
      setMode("login"); setEmail(""); setPassword(""); setGenerated(""); setVisible(false); setVerified(false); setStatus("");
    } catch { setStatus("Unable to sign out. Please retry."); }
    finally { locking.current = false; setBusy(false); resetCaptcha(); }
  }

  const captcha = siteKey ? <LoginTurnstile siteKey={siteKey} onToken={setToken} resetNonce={resetNonce} /> : null;
  const reviewUrl = "/my/reel-create?workId=" + encodeURIComponent(workId) + "&lang=en";

  return <main lang="en" className="mx-auto flex min-h-screen max-w-md flex-col justify-center p-6">
    <section className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6">
      <header><p className="text-sm font-semibold text-blue-800">PARARI</p><h1 className="mt-1 text-xl font-semibold">Meta App Review sign-in</h1>
        <p className="mt-2 text-sm text-neutral-600">Dedicated review account. This is a test environment using synthetic travel photos.</p></header>
      {mode === "loading" && <p role="status">Checking your session…</p>}
      {mode === "login" && <form onSubmit={signIn} className="space-y-3">
        <label className="block text-sm">Review email<input className={field} type="email" autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} required disabled={busy} /></label>
        <label className="block text-sm">Review password<input className={field} type="password" autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} required disabled={busy} /></label>
        {captcha}
        <button type="submit" disabled={busy || !email || !password || Boolean(siteKey && !token)} className={primary}>{busy ? "Signing in…" : "Sign in"}</button>
      </form>}
      {mode === "other" && <><p className="text-sm">A different PARARI account is signed in. Sign out of this preview session only to use the dedicated review account.</p><button onClick={logout} disabled={busy} className={secondary}>Sign out of this session</button></>}
      {mode === "owner" && <>
        <p className="text-sm text-neutral-600">Review account authenticated by email. Create a strong, dedicated PARARI password for the review; your email and Instagram passwords are not used.</p>
        {!generated && <button onClick={provision} disabled={busy} className={primary}>Generate review password</button>}
        {generated && <div className="space-y-3">
          <label className="block text-sm">Generated review password<input className={field} type={visible ? "text" : "password"} readOnly value={generated} autoComplete="off" /></label>
          <div className="flex gap-2"><button onClick={() => setVisible(v => !v)} className={secondary}>{visible ? "Hide" : "Reveal"}</button><button onClick={copy} className={secondary}>Copy password</button></div>
          {!verified && <>{captcha}<button onClick={verify} disabled={busy || Boolean(siteKey && !token)} className={primary}>Verify independent password login</button></>}
        </div>}
      </>}
      {(mode === "signedIn" || (mode === "owner" && verified)) && <>
        <a href={reviewUrl} className="block rounded-xl bg-neutral-900 px-4 py-3 text-center text-sm font-semibold text-white">Open sample Reel creator</a>
        <a href="/my/works" className="block text-center text-sm underline">My works</a>
        <button onClick={logout} disabled={busy} className={secondary}>Sign out of this session</button>
      </>}
      {status && <p role="status" className="rounded-lg bg-neutral-100 p-3 text-sm">{status}</p>}
      <p className="text-xs text-neutral-500">No personal Instagram account is connected to this review account. Use a test Instagram professional account only.</p>
    </section>
  </main>;
}
