import VideoMembership from "@/components/parari/billing/VideoMembership";
import {videoCurrencyForLanguage,videoPriceAmount} from "@/lib/billing/videoMixerPricing";
const RETURN="/lecture";
export default function LectureMembership({availability,language}:{availability:{mode:string;jpy:boolean;usd:boolean};language:"ja"|"en"}){
 const ja=language==="ja",currency=videoCurrencyForLanguage(language);
 return <main lang={language} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
  <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
   <header className="flex flex-wrap items-center justify-between gap-3"><a href="/" className="font-bold tracking-[.18em]">PARARI</a><div className="flex items-center gap-4 text-sm"><a href={"/extension?lang="+language} className="underline underline-offset-4">EXTENSIONS</a><a href={RETURN+"?lang="+(ja?"en":"ja")} className="underline underline-offset-4">{ja?"English":"日本語"}</a><a href={"/my/video-mixer?lang="+language} className="rounded-full border border-emerald-900/30 px-4 py-2 font-semibold">My LOCAL</a></div></header>
   <section className="grid items-center gap-8 py-14 lg:grid-cols-2">
    <div><p className="text-xs font-bold tracking-[.2em] text-emerald-800">PARARI · LECTURE</p><h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight sm:text-5xl">{ja?"講義動画を、もっと見やすく。":"Your lecture. At your own pace."}</h1><p className="mt-5 text-lg leading-8 text-neutral-600">{ja?"録画した講義からスライドと音声を抽出。スライド単位で移動し、メモを残しながら自分のペースで復習できます。":"Extract slides and audio from recorded lectures. Jump between slides, add notes and review at your own pace."}</p><a href="#membership" className="mt-7 inline-flex rounded-full bg-emerald-900 px-7 py-4 font-bold text-white">{ja?"LECTUREを始める":"Get started"}</a></div>
    <img src="/lecture/opengraph-image" alt="LECTURE by PARARI — slides, audio and notes" width={1200} height={630} className="w-full rounded-2xl"/>
   </section>
   <section id="membership" className="grid gap-8 rounded-3xl border border-emerald-900/10 bg-white p-6 sm:p-10 lg:grid-cols-2">
    <div><p className="text-xs font-bold tracking-[.18em] text-emerald-800">ONE MEMBERSHIP</p><h2 className="mt-3 text-3xl font-bold">PARARI FREE / PLUS</h2><div className="mt-5 rounded-2xl bg-emerald-50 p-4"><p className="font-bold text-emerald-900">{ja?"FREE · 月額0円":"FREE · $0"}</p><p className="mt-2 text-sm text-neutral-700">{ja?"この端末に講義1作品を保存できます。":"Save one lecture on this device."}</p></div><p className="mt-5 text-sm font-bold">PLUS</p><p className="mt-3 text-4xl font-bold">{ja?videoPriceAmount(currency)+"円":"$"+videoPriceAmount(currency)/100} <span className="text-base font-normal text-neutral-500">/ {ja?"月":"month"}</span></p><p className="mt-5 text-sm leading-7 text-neutral-600">{ja?"LECTUREの端末内保存数の制限を解除します。既存のPLUS会員は追加料金なし。PARARI共通の作品数・端末の保存容量による制限は適用されます。":"Remove the LECTURE-specific local saving limit. Included in existing PLUS membership at no extra charge. General work limits and device storage capacity still apply."}</p></div>
    <VideoMembership availability={availability} language={language} source="lecture-extractor"/>
   </section>
   <section className="mt-8 rounded-2xl border border-emerald-900/10 bg-white p-6 text-sm leading-7 text-neutral-600"><h2 className="font-bold text-[#18332b]">{ja?"端末内保存":"Local storage"}</h2><p className="mt-2">{ja?"講義の画像・音声・メモは端末内に保存され、公開されません。ブラウザのデータを消去すると失われる場合があります。重要な資料はバックアップしてください。":"Slides, audio and notes remain on your device and are not published. Browser data can be cleared; back up important material."}</p></section>
   <footer className="py-10 text-center text-xs text-neutral-500">© PARARI · <a className="underline" href={"/privacy?lang="+language}>{ja?"プライバシー":"Privacy"}</a> · <a className="underline" href={"/tokusho?lang="+language}>{ja?"販売条件":"Sales terms"}</a></footer>
  </div>
 </main>;
}
