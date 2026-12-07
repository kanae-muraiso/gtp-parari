import type {Metadata} from "next";
import VideoMembership from "@/components/parari/billing/VideoMembership";
import {videoSalesAvailability,videoPriceAmount,videoCurrencyForLanguage} from "@/lib/billing/videoMixerPricing";
export const dynamic="force-dynamic";
export async function generateMetadata():Promise<Metadata>{
 const live=videoSalesAvailability(process.env).mode==="live";
 const title="VIDEO MIXER by PARARI";
 const description="Sync two videos with one master audio track. Create side-by-side or stacked practice videos for dance, coaching and instruction. Start for free.";
 const url="https://www.parari.app/video-mixer";
 const image="https://www.parari.app/ogp/video-mixer-ogp.jpg";
 return {title,description,robots:{index:live,follow:live},
  openGraph:{title,description,url,siteName:"PARARI",type:"website",locale:"en_US",images:[{url:image,width:1200,height:630,type:"image/jpeg",alt:"VIDEO MIXER by PARARI — Sync two videos with one master audio track."}]},
  twitter:{card:"summary_large_image",title,description,images:[image]}
 };
}
const layoutCards=[
 {name:"Side by side",ja:"左右分割",w:160,h:90,rects:[[0,0,80,90],[80,0,80,90]]},
 {name:"Stack without crop",ja:"上下配置・切り抜きなし",w:80,h:90,rects:[[0,0,80,45],[0,45,80,45]]},
 {name:"Phone layout",ja:"スマートフォン縦画面",w:51,h:90,rects:[[0,8,51,29],[0,53,51,29]]}
];
function LayoutDiagram({item}:{item:typeof layoutCards[number]}){
 return <svg viewBox="0 0 180 110" className="h-24 w-full" aria-hidden="true"><g transform={"translate("+((180-item.w)/2)+","+((110-item.h)/2)+")"}><rect width={item.w} height={item.h} rx="2" fill="#182c25"/>{item.rects.map(([x,y,w,h],i)=><g key={i}><rect x={x} y={y} width={w} height={h} rx="1" stroke="#182c25" fill={i?"#b5c7ef":"#8ed3b7"}/><text x={x+w/2} y={y+h/2} dominantBaseline="central" textAnchor="middle" fontSize="14" fontWeight="bold" fill="#173a30">{i?"B":"A"}</text></g>)}</g></svg>;
}
export default async function VideoMixerLanding({searchParams}:{searchParams:Promise<{lang?:string}>}){
 const p=await searchParams,ja=p.lang==="ja",language=ja?"ja":"en";
 const availability=videoSalesAvailability(process.env);
 const currency=videoCurrencyForLanguage(language);
 const features=ja?[
 ["音楽を基準に同期","2本の映像と任意の音源を、マスター音声の時間軸に合わせて同期。"],
 ["見ながらレイアウトを選択","左右・上下・縦画面など8種類の配置。A・Bそれぞれを鏡像反転。"],
 ["軽量なMP4出力","対応端末で高速なH.264/AAC出力。処理時間とファイル容量を確認できます。"],
 ["素材は自分の端末に","動画・音源は端末に保存。作品バックアップを自分のクラウドフォルダへ移動できます。"]
 ]:[
 ["Sync to the music","Align two clips and optional audio on a single master-audio timeline."],
 ["Choose the layout visually","Eight layouts, instant preview and independent mirror controls for A and B."],
 ["Export a compact MP4","Fast H.264/AAC encoding on compatible devices, with measured export time and file size."],
 ["Keep your media local","Store source media on your device and move project backups through your own cloud folder."]
 ];
 const steps=ja?[["01","動画を選ぶ"],["02","音声を同期する"],["03","配置・鏡像を選ぶ"],["04","MP4を書き出す"]]:[["01","Choose your clips"],["02","Sync the audio"],["03","Choose layout & mirror"],["04","Export MP4"]];
 return <main lang={language} className="min-h-screen bg-[#f5f7f4] text-[#18332b]">
 <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8">
 <header className="flex flex-wrap items-center justify-between gap-3"><a href="/" className="font-bold tracking-[.18em]">PARARI</a><div className="flex items-center gap-4 text-sm"><a href={"/extension?lang="+language} className="underline underline-offset-4">EXTENSIONS</a><a href={ja?"/video-mixer":"/video-mixer?lang=ja"} className="underline underline-offset-4">{ja?"English":"日本語"}</a><a href={"/my/video-mixer?lang="+language} className="rounded-full border border-emerald-900/30 px-4 py-2 font-semibold">My Videos</a></div></header>
 <section className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_1fr]">
 <div><p className="text-xs font-bold tracking-[.2em] text-emerald-800">PARARI · VIDEO MIXER</p><h1 className="mt-5 text-4xl font-bold leading-tight tracking-tight sm:text-6xl">{ja?"2つの映像を、ひとつに。":"Two videos. One rhythm."}</h1><p className="mt-6 max-w-xl text-lg leading-8 text-neutral-600">{ja?"ダンスの練習、レッスン、振り付けの比較に。音楽に合わせて映像を重ね、見たい形に整えるシンプルな動画合成アプリ。":"A simple video mixer for dance practice, lessons and choreography comparison. Sync your clips, choose your view, and export a video you can take anywhere."}</p><a href="#membership" className="mt-8 inline-flex rounded-full bg-emerald-900 px-7 py-4 font-bold text-white">{ja?"VIDEO MIXERを始める":"Get started"}</a></div>
 <div className="rounded-3xl bg-[#18332b] p-5 text-white shadow-sm sm:p-7"><div className="flex items-center justify-between text-xs tracking-widest text-emerald-100"><span>VIDEO COMPOSITION</span><span>PREVIEW</span></div><div className="mt-5 grid aspect-video grid-cols-2 gap-1 overflow-hidden rounded-xl"><div className="grid place-items-center bg-[#8ed3b7] text-3xl font-bold text-emerald-950">A</div><div className="grid place-items-center bg-[#b5c7ef] text-3xl font-bold text-emerald-950">B</div></div><div className="mt-4 flex items-center justify-between gap-2"><span className="rounded-full border border-white/30 px-3 py-1 text-xs">Mirror A</span><span className="rounded-full bg-white px-4 py-2 text-sm font-bold text-emerald-950">▶</span><span className="rounded-full border border-white/30 px-3 py-1 text-xs">Mirror B</span></div><div className="mt-6 grid grid-cols-3 gap-2">{layoutCards.map(item=><div className="rounded-xl bg-white/10 p-2 text-center" key={item.name}><LayoutDiagram item={item}/><p className="text-[10px]">{ja?item.ja:item.name}</p></div>)}</div><p className="mt-3 text-center text-xs text-emerald-100/80">{ja?"レイアウトの構成イメージ":"Illustrative layout diagrams"}</p></div>
 </section>
 <section className="grid gap-3 sm:grid-cols-4">{steps.map(([n,label])=><div key={n} className="rounded-2xl border border-emerald-900/10 bg-white p-5"><p className="text-xs font-bold text-emerald-800">{n}</p><p className="mt-2 font-semibold">{label}</p></div>)}</section>
 <section className="mt-14 grid gap-5 sm:grid-cols-2">{features.map(([name,body])=><article key={name} className="rounded-2xl bg-white p-6"><h2 className="text-lg font-bold">{name}</h2><p className="mt-3 text-sm leading-7 text-neutral-600">{body}</p></article>)}</section>
 <section id="membership" className="mt-14 grid gap-8 rounded-3xl border border-emerald-900/10 bg-white p-6 sm:p-10 lg:grid-cols-2"><div><p className="text-xs font-bold tracking-[.18em] text-emerald-800">ONE MEMBERSHIP</p><h2 className="mt-3 text-3xl font-bold">PARARI FREE / PLUS</h2><div className="mt-5 rounded-2xl bg-emerald-50 p-4"><p className="font-bold text-emerald-900">{ja?"FREE · 月額0円・利用期限なし":"FREE · $0, no time limit"}</p><p className="mt-2 text-sm leading-6 text-neutral-700">{ja?"VIDEO MIXER 1作品。通常のPARARI無料会員としてPAGE・WEB合計10作品、BOOK3冊、WEBサイト1つ、公開作品3つまで利用できます。STUDIOは希望に応じて有効にできます。":"One VIDEO MIXER work, included in FREE: up to 10 standalone PAGE/WEB works, 3 BOOKs, 1 website, and 3 public works. Enable STUDIO whenever you want."}</p></div><p className="mt-5 text-sm font-bold">PLUS</p><p className="mt-2 text-sm text-neutral-500">WRITERS B · VIDEO MIXER</p><p className="mt-5 text-4xl font-bold">{ja?videoPriceAmount(currency)+"円":"$"+videoPriceAmount(currency)/100} <span className="text-base font-normal text-neutral-500">/ {ja?"月":"month"}</span></p><p className="mt-5 text-sm leading-7 text-neutral-600">{ja?"既存のPLUS・WRITERS B契約で利用可能。VIDEO MIXER専用の追加料金はありません。既存プランの作品数上限が適用されます。CLASSなどの別契約は含みません。":"Included in the existing PLUS / WRITERS B membership. No separate VIDEO MIXER charge. Existing plan work limits apply. Separate CLASS subscriptions are not included."}</p></div><div><VideoMembership availability={availability} language={language}/></div></section>
 <section className="mt-8 rounded-2xl border border-emerald-900/10 bg-white/80 p-6 text-sm leading-7 text-neutral-600"><h2 className="font-bold text-[#18332b]">{ja?"対応環境・素材の管理":"Compatibility & your media"}</h2><p className="mt-2">{ja?"MacのChromeで基本動作を確認しています。iPhoneでの総合検証は進行中です。出力速度は端末・素材・コーデックに依存します。ブラウザの保存容量はOSの空き容量とは異なり、ブラウザデータの削除などで失われる場合があります。重要な素材は別途バックアップしてください。":"Basic operation has been tested on Chrome for Mac. Full iPhone testing is still pending. Export speed depends on your device, footage and codec support. Browser storage may be cleared by the browser or OS; keep an independent backup of important media."}</p><p className="mt-2">{ja?"編集・共有にはご自身が利用できる権利を持つ素材をお使いください。":"Only edit and share material you have permission to use."}</p></section>
 <footer className="py-10 text-center text-xs text-neutral-500">© PARARI · <a className="underline" href={"/privacy?lang="+language}>{ja?"プライバシー":"Privacy"}</a> · <a className="underline" href={"/tokusho?lang="+language}>{ja?"販売条件":"Sales terms"}</a></footer>
 </div></main>;
}
