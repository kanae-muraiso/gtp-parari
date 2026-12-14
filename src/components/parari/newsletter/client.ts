import { supabase } from "@/lib/supabaseClient";
import type { Draft, ReaderBlock } from "@/lib/parari/newsletter/edition";
export type Book = {
  id: string;
  title: string;
  publisher: string;
  intro: string;
  design: number;
  open_latest: boolean;
  last_number: number;
  customer?: boolean;
  org_id?: string;
};
export type Issue = { id: string; number: number; title: string; date: string };
export type TestItem = {
  id: string;
  book: string;
  title: string;
  headline: string;
  confirmed: boolean;
};
export function proofUrl(book: string, id: string) {
  return "/letters/" + book + "/test/" + id;
}
export type Studio = {
  entitlements?: import("@/lib/billing/plan").PlanEntitlements;
  owner?: string;
  previousDesign?: Draft["design"];
  schedule?: {
    due: string;
    destination: "general" | "customer" | "both";
    failed: boolean;
  };
  emails?: string[];
  test?: {
    id: string;
    title: string;
    ack: boolean;
    confirmed: number;
    created: string;
  };
  organizations: { id: string; name: string; parent: string | null }[];
  partner?: Studio;
  invites: { email: string; active: boolean }[];
  book: null | (Book & { draft: Draft | null; revision: number });
  subscribers: number;
  issues: (Issue & {
    total: number;
    opened: number;
    confirmed: number;
    ack: boolean;
  })[];
};
export type Reading = {
  book: Book;
  issue: null | {
    id: string;
    title: string;
    number: number;
    requires_ack: boolean;
    published_at: string;
  };
  member: boolean;
  owner: boolean;
  confirmed: boolean;
  allowed: boolean;
  offer?: boolean;
  upgrade?: "paid" | "pending";
  firstPaid?: number;
  issues: Issue[];
  toc: import("@/lib/parari/newsletter/edition").TocEntry[];
  body?: string;
  blocks?: ReaderBlock[];
  design?: Draft["design"];
  author?: string;
};
export type Receipt = {
  email: string;
  first: string | null;
  last: string | null;
  opens: number;
  confirmed: string | null;
  targeted: boolean;
};
export type ShelfItem = Book & {
  issue_id: string | null;
  number: number | null;
  fresh: boolean;
  headline: string | null;
};
const messages: Record<string, string> = {
  past: "日本時間で未来の日時を指定してください。",
  issue_limit:
    "FREEでは1誌10号まで発行できます。下書きは引き続き保存できます。",
  reserved: "予約中です。発行管理で予約を解除してから編集してください。",
  stale: "別の画面で更新されました。再読み込みしてご確認ください。",
  panel_plan:
    "この記事には現在のプランで発行できないパネルがあります。フォーム、カレンダー、メンバーシップの利用条件をご確認ください。",
  plan: "無料プランは1誌までです。2誌目にはPLUS以上が必要です。",
  invitation:
    "招待されたメールアドレスで本人確認を済ませてから購読してください。",
  full: "現在、購読受付は満員です。",
  missing: "この号は見つかりません。",
  unopened: "本文を開いてからもう一度お試しください。",
  invalid:
    "入力内容を確認してください。本文へのパネル記法の貼り付けには対応していません。",
};
export async function call<T>(action: string, params: object = {}): Promise<T> {
  const session = (await supabase?.auth.getSession())?.data.session;
  const r = await fetch("/api/newsletters", {
    method: "POST",
    cache: "no-store",
    headers: {
      "Content-Type": "application/json",
      ...(session ? { Authorization: "Bearer " + session.access_token } : {}),
    },
    body: JSON.stringify({ ...params, action }),
  });
  const value = await r.json();
  if (!r.ok)
    throw Error(
      value.error === "login"
        ? "login"
        : messages[value.error] || "通信できませんでした。再度お試しください。",
    );
  return value as T;
}
export const url = (book: string, issue?: string) =>
  "/letters/" + book + (issue ? "?issue=" + issue : "");
export const login = (next: string) =>
  "/login?next=" + encodeURIComponent(next);
export const date = (s: string) =>
  new Date(s).toLocaleDateString("ja-JP", { timeZone: "Asia/Tokyo" });
export const primary =
  "rounded-xl bg-[#154879] px-4 py-2.5 text-sm font-bold text-white hover:bg-blue-950 disabled:opacity-50";
export const secondary =
  "rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50";
