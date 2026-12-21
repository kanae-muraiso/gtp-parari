"use client";

import Link from "next/link";
import {useUiLanguage} from "./UiLanguage";
import { EnglishAuthoringProvider, useEnglishAuthoring } from "@/components/parari/english/EnglishAuthoringProvider";

export default function EnglishAuthoringSettings() {
  return <EnglishAuthoringProvider><Settings /></EnglishAuthoringProvider>;
}

function Settings() {
  const support = useEnglishAuthoring()!;
  const {t}=useUiLanguage();
  return (
    <section id="english-authoring" className="mt-3 scroll-mt-24 border-t border-neutral-100 pt-3">
      <div className="flex items-center justify-between gap-4">
        <h2 className="text-sm font-bold text-neutral-950">ENGLISH TEACHER</h2>
        <button type="button" role="switch" aria-label="ENGLISH TEACHER" aria-checked={support.optedIn}
          disabled={support.loading || support.saving}
          onClick={() => void support.setEnabled(!support.optedIn)}
          className="rounded-full border border-neutral-300 px-3 py-1 text-xs font-semibold disabled:opacity-40">
          {support.saving ? t("保存中…","Saving…") : support.optedIn ? "ON" : "OFF"}
        </button>
      </div>
      {support.optedIn && <><p className="mt-2 text-xs leading-6 text-neutral-500">{t("読書時の英語辞書・ETTEXTを表示します。TEXT編集中の英語教材支援はPlus以上で利用できます。OFFにしても既存作品は変わりません。","Shows the reader dictionary and ETTEXT. English teaching-material tools in TEXT editing require Plus or above. Turning this off leaves existing works unchanged.")}</p>
      {!support.loading && !support.allowed && !support.error ? <Link href="/billing" className="mt-2 inline-block text-xs text-blue-700 underline">{t("Plus以上のプランを確認","View Plus plans")}</Link> : null}</>}
      {support.error ? <p role="alert" className="mt-2 text-xs text-red-700">{support.error}</p> : null}
    </section>
  );
}
