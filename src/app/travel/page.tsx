// src/app/travel/page.tsx
// 2027-01-01 JST — PART: Public travel campaign. No work or database mutations.
import Link from "next/link";
import Image from "next/image";
import { CampaignLayout, StartLink, secondaryButton, travelGuidePath, travelMetadata, guideTopics } from "./shared";

export const metadata = travelMetadata();

export default function TravelPage() {
  return <CampaignLayout><main>
    <section className="mx-auto grid max-w-6xl items-center gap-9 px-5 pb-14 pt-10 sm:px-10 sm:py-16 lg:grid-cols-[1.16fr_.84fr] lg:gap-16 lg:py-20">
      <div>
        <p className="text-xs font-bold tracking-[.22em] text-[#667d64]">PARARI 2027</p>
        <h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight sm:text-6xl lg:text-[4.1rem]">旅を<br className="hidden lg:block"/>記録しよう！</h1>
        <p className="mt-6 text-xl font-semibold leading-relaxed sm:text-2xl">写真だけでは残せない、旅の記憶がある。</p>
        <p className="mt-4 max-w-lg text-base leading-8 text-[#4c6053]">スマートフォンにある写真から、旅の一日一日を記録。見た景色、出会った人、感じたことをあなたの言葉で残し、自分だけの一冊に。</p>
        <div className="mt-8 flex flex-wrap items-center gap-3"><StartLink/><Link href={travelGuidePath} className={secondaryButton}>作り方を見る</Link></div>
        <p className="mt-4 text-sm text-[#52695c]">無料で始められます。作成する旅行記は最初は非公開です。</p>
      </div>
      <figure className="mx-auto w-full max-w-[450px]">
        <Image src="/travel/waikiki-campaign.webp" width={864} height={1080} alt="旅を記録しよう。夕暮れのワイキキとダイヤモンドヘッドを描いたキャンペーンイラスト" priority className="h-auto w-full rounded-[1.8rem] shadow-[0_14px_45px_rgba(39,59,41,0.15)]"/>
      </figure>
    </section>
    <section className="border-y border-[#284c3c]/10 bg-white/75">
      <div className="mx-auto max-w-6xl px-5 py-14 sm:px-10 sm:py-20">
        <h2 className="text-2xl font-bold sm:text-3xl">写真から始める、3つのステップ</h2>
        <ol className="mt-8 grid gap-3 md:grid-cols-3">
          {[
            ["01", "写真を選ぶ", "まずは旅の写真を6〜10枚。複数枚まとめて選べます。", "#first"],
            ["02", "旅行記を作る", "撮影日時を確認して日付ごとに整理。1日分ならPAGE、複数日ならBOOKに。", "#first"],
            ["03", "言葉を添える", "通常の編集画面で、思い出や感想を追加。あとから写真を追記することもできます。", "#daily"]
          ].map(([n,title,body,anchor])=><li key={n} className="rounded-2xl border border-[#214e3b]/10 bg-[#faf8f2] p-6"><span className="text-sm font-bold tracking-widest text-[#657e66]">{n}</span><h3 className="mt-3 text-xl font-bold">{title}</h3><p className="mt-3 text-sm leading-7 text-[#4c6053]">{body}</p><Link href={travelGuidePath+anchor} className="mt-5 inline-block text-sm font-bold text-[#245d4b] underline underline-offset-4">詳しく見る →</Link></li>)}
        </ol>
      </div>
    </section>
    <section className="mx-auto grid max-w-6xl items-center gap-8 px-5 py-14 sm:px-10 sm:py-20 md:grid-cols-[.8fr_1fr] md:gap-14">
      <figure className="mx-auto max-w-[340px]"><Image src="/travel/book-campaign.webp" width={672} height={840} alt="旅行の思い出が詰まった本の完成イメージのイラスト" className="h-auto w-full rounded-2xl shadow-sm"/><figcaption className="mt-2 text-xs text-[#52695c]">旅行記の完成イメージ（イラスト）</figcaption></figure>
      <div><h2 className="text-2xl font-bold leading-snug sm:text-3xl">旅の思い出を、一冊に。</h2><p className="mt-4 text-base leading-8 text-[#4c6053]">旅の途中で少しずつ書く。帰ってからまとめる。以前の旅を、もう一度振り返る。写真と文章のページを重ねていくと、自分だけの旅の本になります。</p>
        <ul className="mt-5 space-y-3 text-sm leading-6"><li>・自分だけの非公開記録として残す</li><li>・公開範囲を決めて、家族や友人に共有する</li><li>・利用プランに応じて、PDFやEPUB3で出力する</li></ul>
        <Link href={travelGuidePath+"#book"} className="mt-6 inline-block font-bold text-[#245d4b] underline underline-offset-4">BOOKの作り方を見る →</Link>
      </div>
    </section>
    <section className="bg-[#edf0e7]"><div className="mx-auto max-w-6xl px-5 py-14 sm:px-10 sm:py-16">
      <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 className="text-2xl font-bold sm:text-3xl">目的別の操作ガイド</h2><p className="mt-2 text-sm text-[#4c6053]">知りたいことから始められます。</p></div><Link href={travelGuidePath} className="font-bold underline underline-offset-4">ガイド一覧 →</Link></div>
      <div className="mt-7 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{guideTopics.map(topic=><Link key={topic.id} href={travelGuidePath+"#"+topic.id} className="group flex min-h-24 flex-col justify-center rounded-xl border border-[#214e3b]/10 bg-[#faf8f2] p-4 hover:border-[#245d4b]"><span className="font-bold">{topic.title} <span aria-hidden="true" className="text-[#65856b]">→</span></span><span className="mt-1 text-sm leading-6 text-[#4c6053]">{topic.description}</span></Link>)}</div>
      <div className="mt-7"><Link href={travelGuidePath+"#faq"} className="text-sm font-bold underline underline-offset-4">よくある質問</Link></div>
    </div></section>
    <section className="mx-auto max-w-4xl px-5 py-16 text-center sm:px-10 sm:py-20"><h2 className="text-2xl font-bold sm:text-3xl">まずは、旅の一日から。</h2><p className="mt-3 text-[#4c6053]">旅先でも、帰ってからでも。あなたの写真から始めましょう。</p><div className="mt-7 flex justify-center"><StartLink/></div></section>
  </main></CampaignLayout>;
}
