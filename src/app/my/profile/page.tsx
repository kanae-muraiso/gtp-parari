// src/app/my/profile/page.tsx
// src/app/my/profile/page.tsx
// 2026-09-22 JST
// PART: MVP profile settings
// コメント:
// - /my/works から使う公開URL設定ページ
// - username / display_name だけを編集するMVP版
// - 旧ホームページ作成・リンク集・画像設定は後で再統合する
// - 保存後は returnTo があればそこへ戻り、なければ /my/works へ戻る

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase as sharedSupabase } from "@/lib/supabaseClient";
import {useUiLanguage} from "@/components/parari/settings/UiLanguage";
import SettingsTabs from "@/components/parari/settings/SettingsTabs";
import VideoHeader from "@/components/parari/panels/videoMixer/VideoHeader";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import useParariExperience from "@/components/parari/hooks/useParariExperience";

const USERNAME_RE = /^(?=.{5,32}$)[a-z0-9]+(?:-[a-z0-9]+)*$/;

const RESERVED_USERNAMES = new Set([
  "admin",
  "api",
  "auth",
  "editor",
  "editor-v2",
  "login",
  "logout",
  "my",
  "new",
  "p",
  "signup",
  "travel",
  "works",
]);

type LoadStatus =
  | { type: "loading"; message: string }
  | { type: "ready"; message: string }
  | { type: "saving"; message: string }
  | { type: "success"; message: string }
  | { type: "error"; message: string };

type ProfileRow = {
  user_id: string;
  username: string | null;
  display_name: string | null;
};

type PrivateProfileRow = {
  user_id: string;
  full_name: string | null;
};

type UsernameOwnerRow = {
  user_id: string;
  username: string | null;
};

export default function MyProfilePage() {
  const router = useRouter();
  const {t}=useUiLanguage();
  const { studioEnabled, loading: experienceLoading } = useParariExperience();
  const supabase = useMemo(() => sharedSupabase, []);

  const [returnTo, setReturnTo] = useState("/my/settings");
  const [siteOrigin, setSiteOrigin] = useState("");
  const activeTab = "basic" as const;

  const [status, setStatus] = useState<LoadStatus>({
    type: "loading",
    message: "プロフィールを読み込んでいます...",
  });

  const [userId, setUserId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [hasSavedUsername, setHasSavedUsername] = useState(false);

    const [displayName, setDisplayName] = useState("");
    const [username, setUsername] = useState("");
    const [fullName, setFullName] = useState("");
    const [usernameTouched, setUsernameTouched] = useState(false);

  const normalizedUsername = normalizeUsername(username);
  const usernameError = usernameTouched
    ? getUsernameError(normalizedUsername)
    : "";

  const publicWorksUrl = normalizedUsername
    ? buildFullUrl(siteOrigin, `/${normalizedUsername}/works`)
    : buildFullUrl(siteOrigin, "/your-name/works");

  useEffect(() => {
    if (typeof window === "undefined") {
      return;
    }

    setSiteOrigin(window.location.origin);

      const params = new URLSearchParams(window.location.search);

      const nextReturnTo = params.get("returnTo");

    if (
      nextReturnTo &&
      nextReturnTo.startsWith("/") &&
      !nextReturnTo.startsWith("//")
    ) {
      setReturnTo(nextReturnTo);
    }
  }, []);

  const loadProfile = useCallback(async () => {
    if (!supabase) {
      setStatus({
        type: "error",
        message: "Supabase環境変数がありません。",
      });
      return;
    }

    setStatus({
      type: "loading",
      message: "プロフィールを読み込んでいます...",
    });

    const {
      data: { user },
      error: userError,
    } = await supabase.auth.getUser();

    if (userError || !user) {
      setStatus({
        type: "error",
        message: "プロフィール設定にはログインが必要です。",
      });
      return;
    }

    setUserId(user.id);
    setEmail(user.email ?? "");

    const { data, error } = await supabase
      .from("profiles")
      .select(
        "user_id, username, display_name",
      )
      .eq("user_id", user.id)
      .maybeSingle<ProfileRow>();

    if (error) {
      setStatus({
        type: "error",
        message: `プロフィール取得に失敗しました: ${error.message}`,
      });
      return;
    }

    setUsername(data?.username ?? "");
    setHasSavedUsername(Boolean(data?.username));
    setDisplayName(data?.display_name ?? "");
      
      const { data: privateProfile, error: privateProfileError } = await supabase
        .from("user_private_profiles")
        .select("user_id, full_name")
        .eq("user_id", user.id)
        .maybeSingle<PrivateProfileRow>();

      if (privateProfileError) {
        setStatus({
          type: "error",
          message: t(`登録情報の取得に失敗しました: ${privateProfileError.message}`,`Unable to load account information: ${privateProfileError.message}`),
        });
        return;
      }

      setFullName(privateProfile?.full_name ?? "");

    setStatus({
      type: "ready",
      message: "プロフィールを読み込みました。",
    });
  }, [supabase]);

  useEffect(() => {
    void loadProfile();
  }, [loadProfile]);

  const handleSave = useCallback(async () => {
    if (!supabase) {
      setStatus({
        type: "error",
        message: "Supabase環境変数がありません。",
      });
      return;
    }

    if (!userId) {
      setStatus({
        type: "error",
        message: "ログインユーザーを確認できませんでした。",
      });
      return;
    }

    // A reader can save account settings without choosing an author URL.
    if (studioEnabled) {
      setUsernameTouched(true);
      const validationError = getUsernameError(normalizedUsername);
      if (validationError) {
        setStatus({ type: "error", message: validationError });
        return;
      }
    }

    setStatus({
      type: "saving",
      message: "保存中です...",
    });

    if (studioEnabled) {
      const { data: usernameOwner, error: usernameOwnerError } = await supabase
        .from("profiles")
        .select("user_id, username")
        .eq("username", normalizedUsername)
        .maybeSingle<UsernameOwnerRow>();

      if (usernameOwnerError) {
        setStatus({
          type: "error",
          message: `ユーザーネーム確認に失敗しました: ${usernameOwnerError.message}`,
        });
        return;
      }

      if (usernameOwner?.user_id && usernameOwner.user_id !== userId) {
        setStatus({
          type: "error",
          message: "このユーザーネームはすでに使われています。",
        });
        return;
      }
    }

    const payload = {
      user_id: userId,
      display_name: displayName.trim() || null,
    };

    const { data: updatedRows, error: updateError } = await supabase
      .from("profiles")
      .update({
        ...(studioEnabled ? { username: normalizedUsername } : {}),
        display_name: payload.display_name,
        ...(studioEnabled && !hasSavedUsername ? { homepage_mode: "tag", homepage_tag_key: "works" } : {}),
      })
      .eq("user_id", userId)
      .select("user_id");

    if (updateError) {
      setStatus({
        type: "error",
        message: normalizeSupabaseSaveError(updateError.message),
      });
      return;
    }

    if (!updatedRows || updatedRows.length === 0) {
      const { error: insertError } = await supabase.from("profiles").insert({
        user_id: payload.user_id,
        username: studioEnabled ? normalizedUsername : null,
        display_name: payload.display_name,
        ...(studioEnabled ? { homepage_mode: "tag", homepage_tag_key: "works" } : {}),
      });

      if (insertError) {
        setStatus({
          type: "error",
          message: normalizeSupabaseSaveError(insertError.message),
        });
        return;
      }
    }

      const { error: privateProfileSaveError } = await supabase
        .from("user_private_profiles")
        .upsert(
          {
            user_id: userId,
            full_name: fullName.trim() || null,
          },
          {
            onConflict: "user_id",
          },
        );

      if (privateProfileSaveError) {
        setStatus({
          type: "error",
          message: `登録情報の保存に失敗しました: ${privateProfileSaveError.message}`,
        });
        return;
      }
      
    if (studioEnabled) setHasSavedUsername(true);
    setStatus({
      type: "success",
      message: "プロフィールを保存しました。",
    });

    router.push(returnTo);
    router.refresh();
  }, [
    displayName,
    fullName,
    hasSavedUsername,
    normalizedUsername,
    studioEnabled,
    returnTo,
    router,
    supabase,
    userId,
  ]);

  const isBusy = experienceLoading || status.type === "loading" || status.type === "saving";

    return (
      <main className="min-h-screen bg-neutral-50">
        <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6 sm:py-8">
          {/* HEADER */}
          {returnTo==="/my/video-mixer/settings"?<VideoHeader title={t("基本設定","Basic settings")} settings/>:<MyAreaHeader title={t("基本設定","Basic settings")} area="settings" />}

          {/* Common account settings are not a STUDIO workspace. */}
          <div className="mx-auto mt-4 max-w-3xl">
            {!experienceLoading && studioEnabled && returnTo!=="/my/video-mixer/settings" ? <SettingsTabs active={activeTab} /> : null}

            {activeTab === "basic" ? (
              <div className="mt-3 flex justify-end">
                <StatusBadge status={status} />
              </div>
            ) : null}

        {activeTab === "basic" ? (
          <div className="mt-5">
            {status.type === "loading" ? (
          <div className="rounded-3xl border border-neutral-200 bg-white p-5 text-sm text-neutral-500">
            {status.message}
          </div>
        ) : null}

        {status.type !== "loading" ? (
          <div className="space-y-5">
                                      <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm">
                                        <div>
                                          <div className="text-sm font-bold text-neutral-900">
                                            {t("登録情報","Account information")}
                                          </div>

                                          <p className="mt-1 text-xs leading-5 text-neutral-500">
                                            {t("Membershipへの参加や申込みなど、本人確認や連絡が必要なサービスで使用します。通常のプロフィールには表示されません。","Used for services requiring identification or contact, such as memberships and applications. Not displayed on your public profile.")}
                                          </p>
                                        </div>

                                        <div className="mt-5 space-y-5">
                                          <div className="space-y-2">
                                            <label className="block text-sm font-semibold text-neutral-900">
                                              {t("氏名（本名）","Full legal name")}
                                            </label>

                                            <input
                                              value={fullName}
                                              onChange={(event) => setFullName(event.target.value)}
                                              className="w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-neutral-600"
                                              placeholder={t("例）青山 太郎","e.g. Jane Smith")}
                                              autoComplete="name"
                                            />

                                            <p className="text-xs leading-5 text-neutral-500">
                                              {t("Membershipや申込みで相手があなたを確認するために使用します。これらのサービスを利用する場合は、実際のお名前を登録してください。","Use your real name so organizers can identify you when you join or apply.")}
                                            </p>
                                          </div>

                                          <div className="space-y-2">
                                            <div className="text-sm font-semibold text-neutral-900">
                                              {t("メールアドレス","Email address")}
                                            </div>

                                            <div className="rounded-2xl bg-neutral-50 px-4 py-3 text-sm text-neutral-800">
                                              {email || t("未取得","Unavailable")}
                                            </div>

                                            <p className="text-xs leading-5 text-neutral-500">
                                              {t("PARARIへのログインに使用しているメールアドレスです。Membershipや申込みの連絡先にも使用します。","Your PARARI login email, also used to contact you about memberships and applications.")}
                                            </p>
                                          </div>
                                        </div>
                                      </section>

            <section className="rounded-3xl border border-neutral-200 bg-white p-5 shadow-sm">
              <div>
                                      <div className="text-sm font-bold text-neutral-900">
                                        {t("プロフィールに表示する名前","Public profile name")}
                                      </div>
                                      <p className="mt-1 text-xs leading-5 text-neutral-500">
                                        {t("ほかの人に見える名前を設定します。本名でなくてもかまいません。","Choose a name visible to others. It does not need to be your legal name.")}
                                      </p>
              </div>

              <div className="mt-5 space-y-5">
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-neutral-900">
                    {t("表示名（ほかの人に見える名前）","Display name")}
                  </label>

                  <input
                    value={displayName}
                    onChange={(event) => setDisplayName(event.target.value)}
                    className="w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-neutral-600"
                    placeholder={t("例）青山太郎","e.g. Jane")}
                  />

                  <p className="text-xs leading-5 text-neutral-400">
                   {t("作品や作者のページなどで表示する名前です。日本語も使えます。","The name shown on your works and author page. Japanese characters are supported.")}
                  </p>
                </div>

                {!experienceLoading && studioEnabled ? (
                <div className="space-y-2">
                  <label className="block text-sm font-semibold text-neutral-900">
                    {t("ユーザーネーム（あなたのURLに使うID）","Username (your URL identifier)")}
                  </label>

                  <input
                    value={username}
                    onChange={(event) =>
                      setUsername(normalizeUsername(event.target.value))
                    }
                    onBlur={() => setUsernameTouched(true)}
                    className="w-full rounded-2xl border border-neutral-300 bg-white px-4 py-3 text-sm outline-none transition focus:border-neutral-600"
                    placeholder={t("例）taro-aoyama","e.g. jane-smith")}
                    autoCapitalize="none"
                    autoCorrect="off"
                    spellCheck={false}
                  />

                  <p className="text-xs leading-5 text-neutral-400">
                    {t("表示名とは別に、専用URLに使う文字列です（例：parari.app/taro-aoyama）。英小文字・数字・ハイフンで5〜32文字。","Your unique URL identifier, separate from your display name (e.g. parari.app/taro-aoyama). Use 5–32 lowercase letters, digits or hyphens.")}
                  </p>

                  {usernameError ? (
                    <div className="rounded-2xl border border-rose-200 bg-rose-50 px-3 py-2 text-xs leading-5 text-rose-700">
                      {usernameError}
                    </div>
                  ) : null}
                </div>
                ) : null}

                {!experienceLoading && studioEnabled ? (
                <div className="rounded-2xl border border-neutral-200 bg-neutral-50 p-4">
                  <div className="text-xs font-bold text-neutral-500">
                    {t("公開作品リストURL","Public works URL")}
                  </div>

                  <div className="mt-2 break-all rounded-xl bg-white px-3 py-2 font-mono text-xs text-neutral-700 ring-1 ring-neutral-200">
                    {publicWorksUrl}
                  </div>

                  <p className="mt-2 text-xs leading-5 text-neutral-400">
                    {t("`/my/works` で「作品リストに掲載」にした公開作品が、このURLに表示されます。","This URL lists public works you choose to include in My WORKS.")}
                  </p>
                </div>
                ) : null}

                {status.type === "error" ? (
                  <div className="rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm leading-6 text-rose-700">
                    {status.message}
                  </div>
                ) : null}

                {status.type === "success" ? (
                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm leading-6 text-emerald-700">
                    {status.message}
                  </div>
                ) : null}

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={handleSave}
                    disabled={isBusy}
                    className="rounded-full bg-neutral-900 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-neutral-700 disabled:cursor-not-allowed disabled:bg-neutral-300"
                  >
                    {status.type === "saving" ? t("保存中...","Saving...") : t("保存","Save")}
                  </button>

                  <a
                    href={returnTo}
                    className="rounded-full bg-white px-5 py-2.5 text-sm font-semibold text-neutral-700 ring-1 ring-neutral-200 transition hover:bg-neutral-50"
                  >
                    {returnTo.startsWith("/my/settings") ? t("設定に戻る","Back to settings") : t("戻る","Back")}
                  </a>
                </div>
              </div>
            </section>
          </div>
        ) : null}
          </div>
        ) : null}

            </div>
          </div>
        </main>
      );

      }

      function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

function getUsernameError(username: string): string {
  if (!username) {
    return "ユーザーネームを入力してください。";
  }

  if (RESERVED_USERNAMES.has(username)) {
    return "このユーザーネームは予約語のため使えません。";
  }

  if (!USERNAME_RE.test(username)) {
    return "英小文字・数字・ハイフンのみ、5〜32文字で入力してください。";
  }

  return "";
}

function normalizeSupabaseSaveError(message: string): string {
  const lower = String(message || "").toLowerCase();

  if (lower.includes("duplicate")) {
    return "このユーザーネームはすでに使われています。";
  }

  return `保存に失敗しました: ${message}`;
}

function buildFullUrl(origin: string, path: string): string {
  if (!origin) {
    return path;
  }

  return `${origin}${path}`;
}

function StatusBadge({ status }: { status: LoadStatus }) {
  const className =
    status.type === "error"
      ? "bg-rose-50 text-rose-700 ring-rose-100"
      : status.type === "saving"
        ? "bg-amber-50 text-amber-700 ring-amber-100"
        : status.type === "success"
          ? "bg-emerald-50 text-emerald-700 ring-emerald-100"
          : status.type === "loading"
            ? "bg-amber-50 text-amber-700 ring-amber-100"
            : "bg-neutral-100 text-neutral-600 ring-neutral-200";

  return (
    <span
      className={`rounded-full px-3 py-1.5 text-xs font-semibold ring-1 ${className}`}
    >
      {status.message}
    </span>
  );
}
