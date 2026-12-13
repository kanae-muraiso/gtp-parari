"use client";
import { useState } from "react";
import { Launch } from "@/components/parari/newsletter/Launch";
import { photo } from "@/components/parari/newsletter/photo";
export default function Trial() {
  const [message, set] = useState(""),
    [busy, wait] = useState(false);
  return (
    <main className="min-h-screen bg-[#f5f6f7] text-slate-900">
      <div className="text-center text-xs p-2" role="status">
        {message ||
          (busy ? "画像を準備中…" : "試用版　このブラウザにのみ保存・発行なし")}
      </div>
      <div
        inert={busy}
        style={
          { "--letter-height": "calc(100dvh - 32px)" } as React.CSSProperties
        }
      >
        <Launch
          owner="trial"
          data={{
            invites: [],
            organizations: [],
            book: null,
            issues: [],
            subscribers: 0,
          }}
          photo={async (file, done, cover) => {
            wait(true);
            set("");
            try {
              done(await photo(file, cover));
            } catch (e) {
              set(e.message);
            } finally {
              wait(false);
            }
          }}
        />
      </div>
    </main>
  );
}
