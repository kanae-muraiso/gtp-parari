"use client";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import ManagementTabs from "@/components/parari/navigation/ManagementTabs";
import {
  Entry,
  Fields,
  Organization,
  sections,
  kinds,
  resolveFields,
} from "@/lib/parari/organizations";

const table = "parari_organizations";
const button =
  "rounded-lg border bg-white px-3 py-2 text-sm font-semibold hover:bg-neutral-100 disabled:opacity-50";
const primary =
  "rounded-lg bg-neutral-900 px-4 py-2 text-sm font-bold text-white disabled:opacity-50";
const input =
  "min-w-0 w-full rounded-lg border border-neutral-300 px-3 py-2 text-base bg-white";
const fresh = (parent_id: string | null = null): Organization => ({
  id: "",
  name: "",
  parent_id,
  kind: parent_id ? "business" : "person",
  fields: {},
  archived: false,
  revision: 0,
});
const isFile = (key: string) => key === "logo" || key === "file";
const picture = /^data:image\/(png|jpeg|webp);base64,/;
const many = [
  "address",
  "map",
  "phone",
  "email",
  "web",
  "social",
  "staff",
  "file",
  "custom",
  "signature",
  "greeting",
  "notice",
];
const blank = () => ({ label: "", value: "" });

export default function Organizations() {
  const [user, setUser] = useState<string>();
  useEffect(() => {
    if (!supabase) {
      setUser("");
      return;
    }
    const { data } = supabase.auth.onAuthStateChange((_, session) =>
      setUser(session?.user.id || ""),
    );
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <main className="min-h-screen bg-neutral-50 p-3 text-neutral-900 sm:p-6">
      <div className="mx-auto max-w-5xl">
        <MyAreaHeader
          title="MY ORGANIZATIONS"
          area="studio"
          navigation={<ManagementTabs active="organizations" embedded />}
        />
        {user ? (
          <Directory key={user} user={user} />
        ) : (
          <p className="py-8">
            {user === undefined ? (
              "読み込み中…"
            ) : (
              <a className="underline" href="/login?next=/my/organizations">
                ログインして事業・団体を管理
              </a>
            )}
          </p>
        )}
      </div>
    </main>
  );
}
type Summary = Omit<Organization, "fields">;
function Directory({ user }: { user: string }) {
  const [rows, setRows] = useState<Summary[]>([]);
  const [item, setItem] = useState<Organization>();
  const [parent, setParent] = useState<Organization>();
  const [editing, edit] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const [archive, setArchive] = useState(false);
  const roots = rows.filter((r) => !r.parent_id);
  const children = (id: string) => rows.filter((r) => r.parent_id === id);
  async function run(work: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError("");
    setNote("");
    try {
      await work();
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "処理できませんでした。通信状態を確認して再度お試しください。",
      );
    } finally {
      setBusy(false);
    }
  }
  async function refresh() {
    const { data, error } = await supabase
      .from(table)
      .select("id,parent_id,name,kind,archived,revision")
      .eq("owner_id", user)
      .order("created_at");
    if (error) throw Error("一覧を読み込めませんでした。");
    setRows(data);
  }
  useEffect(() => {
    void run(refresh);
  }, []);
  async function get(id: string): Promise<Organization> {
    const { data, error } = await supabase
      .from(table)
      .select("*")
      .eq("owner_id", user)
      .eq("id", id)
      .single();
    if (error)
      throw Error("登録内容を読み込めませんでした。一覧を更新してください。");
    return data;
  }
  function open(row: Organization, mode: boolean) {
    setItem(row);
    edit(mode);
    setError("");
    setNote("");
    window.scrollTo(0, 0);
  }
  function select(row: Summary) {
    void run(async () => {
      const full = await get(row.id);
      setParent(full.parent_id ? await get(full.parent_id) : undefined);
      open(full, false);
    });
  }
  function patch(key: string, value: Entry[] | null | undefined) {
    setItem((old) => ({ ...old, fields: { ...old.fields, [key]: value } }));
  }
  async function copy(value: string) {
    try {
      await navigator.clipboard.writeText(value);
      setNote("コピーしました");
      setError("");
    } catch {
      setError("コピーできません。文字列を選択してコピーしてください。");
    }
  }
  function save() {
    void run(async () => {
      const fields: Fields = {};
      for (const [key, values] of Object.entries(item.fields)) {
        if (values === undefined) continue;
        if (values === null) {
          fields[key] = null;
          continue;
        }
        if (values.some((v) => v.label.trim() && !v.value.trim()))
          throw Error(
            "用途だけが入力された項目があります。内容も入力してください。",
          );
        const clean = values
          .filter((v) => v.value.trim())
          .map((v) => ({ label: v.label.trim(), value: v.value.trim() }));
        if (clean.length || item.parent_id) fields[key] = clean;
      }
      if (!item.name.trim()) throw Error("名称を入力してください。");
      const payload = {
        name: item.name.trim(),
        kind: item.kind,
        parent_id: item.parent_id,
        fields,
      };
      if (new Blob([JSON.stringify(fields)]).size > 12000000)
        throw Error("登録情報が大きすぎます。資料を減らしてください。");
      const result = item.id
        ? await supabase
            .from(table)
            .update({ ...payload, revision: item.revision + 1 })
            .eq("owner_id", user)
            .eq("id", item.id)
            .eq("revision", item.revision)
            .select("id")
            .single()
        : await supabase.from(table).insert(payload).select("id").single();
      if (result.error)
        throw Error(
          result.error.code === "PGRST116"
            ? "別の画面で変更されています。再読み込みしてください。"
            : "保存できませんでした。親の状態と入力内容を確認してください。",
        );
      const saved = {
        ...item,
        ...payload,
        id: result.data.id,
        revision: item.revision + 1,
      };
      open(saved, false);
      setNote("保存しました");
      await refresh();
    });
  }
  function change(action: "delete" | "archive" | "restore") {
    const removing = action === "delete";
    if (
      !confirm(
        item.name +
          " を" +
          (removing
            ? "完全に削除します。元に戻せません。"
            : action === "archive"
              ? "アーカイブしますか？"
              : "復元しますか？"),
      )
    )
      return;
    void run(async () => {
      const query = removing
        ? supabase.from(table).delete()
        : supabase
            .from(table)
            .update({
              archived: action === "archive",
              revision: item.revision + 1,
            });
      const result = await query
        .eq("owner_id", user)
        .eq("id", item.id)
        .eq("revision", item.revision)
        .select("id")
        .single();
      if (result.error)
        throw Error(
          "変更できませんでした。親子関係と最新の登録状況を確認してください。",
        );
      setItem(undefined);
      await refresh();
    });
  }
  const shown = item ? resolveFields(item, parent) : {};
  function field(key: string, title: string) {
    const own = item.fields[key],
      mode =
        own === null
          ? "off"
          : item.parent_id && own === undefined
            ? "inherit"
            : "own";
    const values = shown[key] || [];
    if (!editing && !values.length) return null;
    const list = own?.length ? own : [blank()];
    const inherited = mode === "inherit";
    return (
      <div key={key} className="space-y-2 border-t py-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="font-semibold">{title}</span>
          {editing && item.parent_id ? (
            <select
              aria-label={title + "の設定"}
              value={mode}
              className="rounded-lg border p-2 text-sm"
              onChange={(e) =>
                patch(
                  key,
                  e.target.value === "off"
                    ? null
                    : e.target.value === "inherit"
                      ? undefined
                      : values.length
                        ? values
                        : [blank()],
                )
              }
            >
              <option value="inherit">親から継承</option>
              <option value="own">独自に設定</option>
              <option value="off">使用しない</option>
            </select>
          ) : inherited ? (
            <small className="text-teal-700">親から継承</small>
          ) : null}
        </div>
        {editing && mode === "own" ? (
          <>
            {list.map((entry, i) => {
              const update = (next: Entry) =>
                patch(
                  key,
                  list.map((v, j) => (i === j ? next : v)),
                );
              return (
                <div key={i} className="space-y-2">
                  {many.includes(key) && (
                    <input
                      aria-label={title + "の用途"}
                      className={input}
                      placeholder={
                        key === "custom"
                          ? "項目名"
                          : "用途・名称（例：教室、予約専用）"
                      }
                      value={entry.label}
                      onChange={(e) =>
                        update({ ...entry, label: e.target.value })
                      }
                    />
                  )}
                  {isFile(key) ? (
                    <>
                      {picture.test(entry.value) && (
                        <img
                          alt={title}
                          src={entry.value}
                          className="max-h-28"
                        />
                      )}
                      <input
                        type="file"
                        aria-label={title}
                        className="block w-full text-sm"
                        accept={
                          "image/png,image/jpeg,image/webp" +
                          (key === "file" ? ",application/pdf" : "")
                        }
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (!file) return;
                          e.target.value = "";
                          void run(async () => {
                            if (
                              ![
                                "image/jpeg",
                                "image/webp",
                                "image/png",
                                ...(key === "file" ? ["application/pdf"] : []),
                              ].includes(file.type) ||
                              file.size > 4000000
                            )
                              throw Error(
                                "PNG・JPEG・WebP、資料はPDFも可。1ファイル4MB以内です。",
                              );
                            const value = await new Promise<string>(
                              (ok, fail) => {
                                const reader = new FileReader();
                                reader.onload = () => ok(String(reader.result));
                                reader.onerror = () =>
                                  fail(Error("読み込みに失敗しました"));
                                reader.readAsDataURL(file);
                              },
                            );
                            update({ value, label: entry.label || file.name });
                          });
                        }}
                      />
                    </>
                  ) : [
                      "detail",
                      "summary",
                      "about",
                      "signature",
                      "greeting",
                      "notice",
                      "custom",
                      "address",
                    ].includes(key) ? (
                    <textarea
                      className={input}
                      rows={3}
                      aria-label={title}
                      value={entry.value}
                      onChange={(e) =>
                        update({ ...entry, value: e.target.value })
                      }
                    />
                  ) : (
                    <input
                      className={input}
                      type={
                        key === "email"
                          ? "email"
                          : key === "phone"
                            ? "tel"
                            : "text"
                      }
                      aria-label={title}
                      value={entry.value}
                      onChange={(e) =>
                        update({ ...entry, value: e.target.value })
                      }
                    />
                  )}
                  {(list.length > 1 || (isFile(key) && entry.value)) && (
                    <button
                      type="button"
                      className={button}
                      onClick={() =>
                        patch(
                          key,
                          list.filter((_, j) => i !== j),
                        )
                      }
                    >
                      取り除く
                    </button>
                  )}
                </div>
              );
            })}
            {many.includes(key) && (
              <button
                type="button"
                className={button}
                onClick={() => patch(key, [...list, blank()])}
              >
                ＋ {title}を追加
              </button>
            )}
          </>
        ) : (
          <>
            {inherited && !values.length && <small>親に登録がありません</small>}
            {values.map((v, i) => (
              <div key={i} className="flex items-center justify-between gap-3">
                <div className="min-w-0 whitespace-pre-wrap break-words">
                  {v.label && (
                    <div className="text-xs text-neutral-500">{v.label}</div>
                  )}
                  {isFile(key)
                    ? picture.test(v.value) && (
                        <img alt={title} src={v.value} className="max-h-28" />
                      )
                    : v.value}
                </div>
                {isFile(key) ? (
                  (picture.test(v.value) ||
                    v.value.startsWith("data:application/pdf;base64,")) && (
                    <a
                      className={button}
                      href={v.value}
                      download={v.label || title}
                    >
                      保存
                    </a>
                  )
                ) : (
                  <button
                    type="button"
                    className={button + " shrink-0"}
                    onClick={() => copy(v.value)}
                  >
                    コピー
                  </button>
                )}
              </div>
            ))}
          </>
        )}
      </div>
    );
  }
  function row(r: Summary) {
    return (
      <div
        key={r.id}
        className={
          "flex items-center gap-3 border-b py-3 " + (r.parent_id ? "pl-5" : "")
        }
      >
        <button
          className="min-w-0 flex-1 break-words text-left"
          onClick={() => select(r)}
        >
          <small className="block text-neutral-500">
            {r.parent_id
              ? rows.find((p) => p.id === r.parent_id)?.name + " / "
              : ""}
            {kinds[r.kind]}
          </small>
          <strong>{r.name}</strong>
        </button>
        {!r.archived && !r.parent_id && (
          <button
            className={button}
            onClick={() =>
              run(async () => {
                setParent(await get(r.id));
                open(fresh(r.id), true);
              })
            }
          >
            ＋ 子事業
          </button>
        )}
      </div>
    );
  }
  return (
    <fieldset disabled={busy} className="mt-5 min-w-0 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-bold">事業・団体</h1>
        <small>MY ORGANIZATIONS　／　本人のみ</small>
      </div>
      {busy && <p role="status">処理中…</p>}
      {(error || note) && (
        <p
          role="status"
          className={
            "sticky top-1 z-10 rounded-xl p-3 " +
            (error ? "bg-red-100 text-red-900" : "bg-teal-100 text-teal-950")
          }
        >
          {error || note}
        </p>
      )}
      {!item ? (
        <div className="rounded-2xl border bg-white p-5">
          <div className="mb-5 flex flex-wrap gap-2">
            <button
              className={primary}
              onClick={() => {
                setParent(undefined);
                open(fresh(), true);
              }}
            >
              ＋ 事業主体を登録
            </button>
            <button className={button} onClick={() => setArchive(!archive)}>
              {archive ? "利用中に戻る" : "アーカイブ"}
            </button>
            <button className={button} onClick={() => run(refresh)}>
              更新
            </button>
          </div>
          {!busy && !rows.some((r) => r.archived === archive) && (
            <p className="text-neutral-500">
              {archive
                ? "アーカイブはありません。"
                : "名称だけで登録できます。連絡先やロゴは後から追加できます。"}
            </p>
          )}
          {archive
            ? rows.filter((r) => r.archived).map(row)
            : roots
                .filter((r) => !r.archived)
                .map((r) => (
                  <div key={r.id}>
                    {row(r)}
                    {children(r.id)
                      .filter((c) => !c.archived)
                      .map(row)}
                  </div>
                ))}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (editing) save();
          }}
          className="space-y-4"
        >
          <button
            type="button"
            className={button}
            onClick={() => {
              if (editing && !confirm("編集を破棄して一覧に戻りますか？"))
                return;
              setItem(undefined);
              setNote("");
              setError("");
            }}
          >
            ← 一覧に戻る
          </button>
          <section className="space-y-4 rounded-2xl border bg-white p-5">
            {editing ? (
              <>
                {item.parent_id ? (
                  <label className="block">
                    親の事業主体
                    <select
                      className={input}
                      value={item.parent_id}
                      onChange={(e) => {
                        const id = e.target.value;
                        void run(async () => {
                          setParent(await get(id));
                          setItem({ ...item, parent_id: id });
                        });
                      }}
                    >
                      {roots
                        .filter((r) => !r.archived)
                        .map((r) => (
                          <option key={r.id} value={r.id}>
                            {r.name}
                          </option>
                        ))}
                    </select>
                    <small>親を変更すると継承中の項目が切り替わります。</small>
                  </label>
                ) : (
                  <label className="block">
                    種類
                    <select
                      value={item.kind}
                      className={input}
                      onChange={(e) =>
                        setItem({ ...item, kind: e.target.value })
                      }
                    >
                      {Object.entries(kinds)
                        .filter(([k]) => k !== "business")
                        .map(([k, v]) => (
                          <option key={k} value={k}>
                            {v}
                          </option>
                        ))}
                    </select>
                  </label>
                )}
                <label className="block">
                  名称（必須）
                  <input
                    required
                    maxLength={160}
                    className={input}
                    value={item.name}
                    onChange={(e) => setItem({ ...item, name: e.target.value })}
                  />
                </label>
                {field("logo", "ロゴ")}
              </>
            ) : (
              <>
                <small>
                  {parent?.name} {kinds[item.kind]}
                </small>
                <h2 className="break-words text-xl font-bold">{item.name}</h2>
                <div className="flex flex-wrap gap-2">
                  {!item.archived && (
                    <>
                      <button
                        type="button"
                        className={primary}
                        onClick={() => open(item, true)}
                      >
                        編集
                      </button>
                      <button
                        type="button"
                        className={button}
                        onClick={() => copy(item.name)}
                      >
                        名称をコピー
                      </button>
                      <button
                        type="button"
                        className={button}
                        onClick={() =>
                          open(
                            {
                              ...item,
                              id: "",
                              revision: 0,
                              name: item.name + " のコピー",
                            },
                            true,
                          )
                        }
                      >
                        複製
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    className={button}
                    disabled={
                      item.archived
                        ? parent?.archived
                        : children(item.id).some((r) => !r.archived)
                    }
                    onClick={() =>
                      change(item.archived ? "restore" : "archive")
                    }
                  >
                    {item.archived ? "復元" : "アーカイブ"}
                  </button>
                  {item.archived && (
                    <button
                      type="button"
                      disabled={children(item.id).length > 0}
                      className={button}
                      onClick={() => change("delete")}
                    >
                      完全削除
                    </button>
                  )}
                </div>
                {parent?.archived && <small>先に親を復元してください。</small>}
                {children(item.id).length > 0 && (
                  <small>
                    親のアーカイブ・削除は子事業を先に整理してください。
                  </small>
                )}
              </>
            )}
          </section>
          {Object.entries(sections).map(([title, group]) => {
            const controls = Object.entries(group)
              .filter(([key]) =>
                editing ? key !== "logo" : shown[key]?.length,
              )
              .map(([key, label]) => field(key, label));
            return controls.length ? (
              <details
                key={title}
                open={!editing || undefined}
                className="rounded-2xl border bg-white p-5"
              >
                <summary className="cursor-pointer font-bold">{title}</summary>
                {controls}
              </details>
            ) : null;
          })}
          {editing && (
            <div className="sticky bottom-2 flex gap-2 rounded-xl border bg-white p-3">
              <button className={primary} type="submit">
                保存する
              </button>
              <button
                type="button"
                className={button}
                onClick={() => {
                  if (item.id) select(item);
                  else setItem(undefined);
                }}
              >
                キャンセル
              </button>
            </div>
          )}
        </form>
      )}
    </fieldset>
  );
}
