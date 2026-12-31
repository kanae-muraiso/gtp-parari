// src/app/travel/guide/page.tsx
// 2027-01-01 JST — PART: Read-only campaign operation guide for the existing photo diary workflow.
import type { ReactNode } from "react";
import Link from "next/link";
import { CampaignLayout, StartLink, travelPath, travelMetadata, guideTopics, fileLimit } from "../shared";

export const metadata = travelMetadata(true);

function Topic({id,title,children}:{id:string,title:string,children:ReactNode}) {
  return <section id={id} className="scroll-mt-6 border-b border-[#244b38]/15 pb-9"><h2 className="text-xl font-bold leading-snug sm:text-2xl">{title}</h2><div className="mt-4 space-y-4 text-base leading-8 text-[#405849]">{children}</div></section>;
}
const steps = [
 {title:"旅行記の作成画面を開く", text:"「旅行記を作ってみる」から進みます。初めて利用する方はメールアドレスで登録・ログインし、STUDIOの利用開始を確認してください。登録後も旅行記の入口に戻ります。"},
 {title:"「写真を選ぶ」を押す", text:"スマートフォンの写真一覧から、まずは同じ日の写真を6〜10枚選んでみましょう。"},
 {title:"保存先・日付・地名を確認する", text:"保存先は「新しい旅行記を作成」。作品タイトルと地名は任意です。撮影日時が不明の場合は手入力できます。日付ごとに並んだ写真を確認しましょう。"},
 {title:"「PAGEを作成」または「BOOKを作成」を押す", text:"1つの日付グループならPAGE、複数の日付グループならBOOKを作成します。「すべて1つのPAGEにまとめる」も選択できます。保存が終わるまで画面を閉じないでください。"},
 {title:"作品を開いて、言葉を添える", text:"「作品を開く」から通常の編集画面へ。写真に添えて訪れた場所で知ったこと、考えたこと、感じたことを書き足します。編集した内容は既存エディタで保存してください。"}
];
const faqs = [
 ["スマートフォンでも使えますか？","スマートフォンやパソコンのブラウザから利用できます。端末によっては一部の写真が読み込めない場合があるため、まず少ない枚数でお試しください。"],
 ["どんな写真を選べますか？",fileLimit+" 写真旅行記には通常画像とは別の保存容量上限があります。作品数・BOOK内PAGE数にも利用プランに応じた上限があります。上限を超える場合は写真の枚数や保存済みの旅行記をご確認ください。"],
 ["撮影日が分からない写真は？","日付不明として表示されます。撮影日時の入力欄から日付を設定できます。ファイルの更新日を撮影日として自動的には補いません。"],
 ["GPSは公開されますか？","元の写真のGPSやEXIFはアップロードしません。地名候補は端末内で検索します。実際の場所と異なる場合があるため、確認・修正してください。キャプションに使用する地名や日時は選択した場合に保存され、公開時には読者から見えることがあります。"],
 ["保存に失敗したら？","同じ画面で「保存を再試行」を押してください。保存中の画面を閉じると再開できない場合があります。画面を閉じる前に本当に保存できたか確認してください。"],
 ["写真を追加できるのは？","写真から作った対応する非公開の旅行記に追記できます。すでに公開・限定公開した作品や通常の別作品が追記先に表示されない場合があります。通常のエディタでは既存の作品を編集できます。"],
 ["利用料金は？","無料で始められます。作品数や画像保存容量、電子書籍出力などの利用条件は現行プランに従います。"]
];

export default function GuidePage() {
  return <CampaignLayout><main className="mx-auto max-w-6xl px-5 py-10 sm:px-10 sm:py-14">
    <Link href={travelPath} className="text-sm font-semibold text-[#245d4b] underline underline-offset-4">← 旅を記録しよう！</Link>
    <h1 className="mt-6 text-3xl font-bold leading-tight sm:text-5xl">旅行記の作り方</h1><p className="mt-4 max-w-2xl text-base leading-8 text-[#405849]">まずは写真を選ぶところから。初めての方も、過去の旅を本にしたい方も、このガイドを見ながら進めてください。</p>
    <div className="mt-6"><StartLink/></div>
    <div className="mt-10 grid gap-9 lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="lg:sticky lg:top-5 lg:self-start"><nav aria-label="ガイドの目次" className="rounded-2xl border border-[#214e3b]/15 bg-white/70 p-4"><h2 className="text-sm font-bold">目次</h2><ul className="mt-3 grid gap-1 sm:grid-cols-2 lg:grid-cols-1">{guideTopics.map(topic=><li key={topic.id}><a className="block rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-[#edf0e7]" href={"#"+topic.id}>{topic.title}</a></li>)}<li><a className="block rounded-lg px-3 py-2.5 text-sm font-semibold hover:bg-[#edf0e7]" href="#faq">よくある質問</a></li></ul></nav></aside>
      <article className="min-w-0 space-y-10">
        <Topic id="first" title="はじめての旅行記">
          <ol className="space-y-4">{steps.map((step,i)=><li key={step.title} className="rounded-2xl border border-[#214e3b]/10 bg-white p-5 sm:p-6"><div className="flex items-start gap-4"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#e7eee5] font-bold text-[#245d4b]">{i+1}</span><div className="min-w-0"><h3 className="font-bold leading-6 text-[#203d31]">{step.title}</h3><p className="mt-2 text-sm leading-7">{step.text}</p></div></div>
          {i===1&&<figure className="mt-4 rounded-xl border border-[#214e3b]/15 bg-[#f5f7f6] p-3 sm:p-4"><div className="rounded-lg bg-white p-4 sm:p-5"><p className="text-base font-bold text-neutral-900">写真から旅行記を作成</p><div className="mt-3 rounded-xl border-2 border-dashed border-blue-300 bg-blue-50 p-5 text-center text-sm font-bold text-blue-900">写真を選ぶ</div><p className="mt-2 text-xs leading-5 text-neutral-600">{fileLimit}</p></div><figcaption className="mt-2 text-xs">画面イメージ（操作説明用）</figcaption></figure>}
          {i===2&&<figure className="mt-4 rounded-xl border border-[#214e3b]/15 bg-[#f5f7f6] p-3 sm:p-4"><div className="space-y-3 rounded-lg bg-white p-4 sm:p-5 text-sm"><div><p className="font-bold">保存先</p><p className="mt-1 rounded-lg border border-neutral-300 px-3 py-2">新しい旅行記を作成</p></div><div><p className="font-bold">作品タイトル（任意）</p><p className="mt-1 rounded-lg border border-neutral-300 px-3 py-2">ハワイの旅</p></div><div><p className="font-bold">共通地名（任意）</p><p className="mt-1 rounded-lg border border-neutral-300 px-3 py-2">ハワイ</p></div><div className="grid grid-cols-2 gap-3"><div className="min-w-0"><p className="mb-1 font-bold">2026-12-20</p><img src="/travel/waikiki-campaign.webp" alt="写真のサンプル" width={864} height={1080} className="aspect-square w-full rounded-md object-cover"/></div><div className="min-w-0"><p className="mb-1 font-bold">2026-12-21</p><img src="/travel/train-campaign.webp" alt="写真のサンプル" width={576} height={720} className="aspect-square w-full rounded-md object-cover"/></div></div><p className="rounded-full bg-blue-700 px-4 py-2.5 text-center font-bold text-white">BOOKを作成</p></div><figcaption className="mt-2 text-xs">日付別に写真を整理した画面イメージ（操作説明用・未保存）</figcaption></figure>}
          </li>)}</ol>
          <p className="rounded-xl bg-[#edf0e7] p-4 text-sm leading-7">{fileLimit} 保存先の旅行記は最初は非公開です。</p><StartLink label="写真から旅行記を作る"/>
        </Topic>
        <Topic id="daily" title="旅先で記録する">
          <ol className="list-decimal space-y-2 pl-6"><li>写真から旅行記を作成し、非公開の下書きとして保存します。</li><li>次の日の写真を選び、「保存先」で作成済みの非公開旅行記を選びます。</li><li>BOOKの場合は、追加するPAGEを選択するか「新しいPAGEを追加」を選び、「写真を追記する」を押します。</li><li>作品を開いて文章を書き足し、保存します。</li></ol><p className="text-sm">非公開PAGEへの追記はそのPAGE内に追加されます。日付ごとにページを分けたい場合はBOOKで管理しましょう。</p>
        </Topic>
        <Topic id="past" title="過去の旅行をまとめる"><p>以前の旅行の写真を選び、撮影日時を確認してください。日付が読み取れない写真は手入力で補えます。全部まとめて選ぶのではなく、数日分ずつ取り込むと確認しやすくなります。</p><p>地名が必要であれば入力します。GPSから地名候補を取得できる場合もありますが、撮影地と一致するとは限りません。保存前に確認・修正しましょう。</p></Topic>
        <Topic id="book" title="一冊の本にする"><p>PAGEは一つのページ、BOOKは複数のPAGEを束ねた本です。日付が異なる写真を複数選ぶと、日付ごとのPAGEを持つBOOKを作れます。</p><p>すでに単独のPAGEとして保存した旅行記は、STUDIOの既存BOOK作成機能でまとめられます。写真作成画面で単独PAGEからBOOKへ自動変換する機能はありません。</p></Topic>
        <Topic id="share" title="家族や友人と共有する"><p>編集画面の公開設定で、公開または限定公開など希望する公開範囲を選びます。共有用URLを取得し、家族や友人に送ります。公開範囲や利用プランの条件を確認してください。</p><p>共有する前に写真に写っている人、地名、撮影日時、個人情報などをご確認ください。</p></Topic>
        <Topic id="private" title="自分だけの記録にする"><p>作成直後は非公開の下書きです。公開しなくても自分の作品として残せます。STUDIOの作品一覧から開き、必要なときに追記・編集してください。公開済みの作品は公開設定を確認してから変更しましょう。</p></Topic>
        <Topic id="export" title="電子書籍・PDFにする"><p>旅行記の編集・閲覧画面で、利用できる出力機能を確認してください。EPUB3の出力は対応する有料プランが必要です。PDF出力の可否も作品と利用条件によります。出力前に編集内容を保存しましょう。</p><Link className="font-bold text-[#245d4b] underline underline-offset-4" href="/packages">利用プランを確認する →</Link></Topic>
        <Topic id="faq" title="よくある質問"><div className="space-y-2">{faqs.map(([question,answer])=><details key={question} className="rounded-xl border border-[#214e3b]/15 bg-white px-4 py-3"><summary className="cursor-pointer font-semibold leading-6 text-[#203d31]">{question}</summary><p className="mt-3 text-sm leading-7">{answer}</p></details>)}</div></Topic>
        <div className="rounded-2xl bg-[#edf0e7] p-6 sm:p-8"><h2 className="text-xl font-bold">旅の一日を記録してみましょう。</h2><div className="mt-5"><StartLink/></div></div>
      </article>
    </div>
  </main></CampaignLayout>;
}
