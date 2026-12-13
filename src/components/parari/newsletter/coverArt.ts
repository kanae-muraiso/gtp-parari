import { lake, retro } from "@/lib/parari/newsletter/edition";
const posters = [
  "海辺の読書",
  "春のローカル線",
  "南の島の朝",
  "夕暮れの港町",
  "森の中の小さな書斎",
  "パリの街角のカフェ",
  "雪山と暖炉のある山荘",
  "ニューヨークの朝",
];

const subjects = [
  "空飛ぶ紙飛行機",
  "顕微鏡の中の地球",
  "本から伸びる階段",
  "重なる言葉",
  "葉の上の街",
  "みんなでつくるパズル",
  "砂時計のハンモック",
  "レコードの上で踊る",
];
// 企業・店舗・教室・団体・個人・専門誌・イベント・シンプル
const byIndustry = [0, 4, 2, 5, 6, 1, 7, 3];
export const galleries = [
  { name: "レトロポスター", src: retro, titles: posters },
  {
    name: "青い線画",
    src: lake,
    titles: Array.from({ length: 8 }, (_, i) => "線画 " + (i + 1)),
  },
  {
    name: "エディトリアル",
    src: (i: number) => "/newsletter/editorial/" + i + ".webp",
    titles: subjects,
    byIndustry,
  },
  {
    name: "フラット＆ポップ",
    src: (i: number) => "/newsletter/pop/" + i + ".webp",
    titles: subjects,
    byIndustry,
  },
];
export function galleryOf(cover: string) {
  return Math.max(
    0,
    galleries.findIndex((g) => g.titles.some((_, i) => g.src(i) === cover)),
  );
}
export function sampleCover(style: number, industry: number) {
  const g = galleries[style] ?? galleries[0];
  return g.src(g.byIndustry?.[industry] ?? industry);
}
