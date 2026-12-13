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
  {
    name: "レトロポスター",
    src: (i: number) =>
      i < 8 ? retro(i) : "/newsletter/classic/" + (i - 8) + ".webp",
    titles: [...posters, ...subjects],
  },
  {
    name: "青い線画",
    src: (i: number) =>
      i < 8 ? lake(i) : "/newsletter/sketch/" + (i - 8) + ".webp",
    titles: [
      ..."湖畔の読書 木陰の手紙 旅の記憶 カメラと湖 水辺のスケッチ 小さな工房 朝の計画 紙の舟".split(
        " ",
      ),
      ...subjects,
    ],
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
  {
    name: "世界の旅",
    src: (i: number) => "/newsletter/travel/" + i + ".webp",
    titles:
      "京都 台北 シンガポール シドニー ロンドン リスボン ベネチア プラハ イスタンブール ジャイプール マラケシュ ケープタウン サンフランシスコ シカゴ ニューオーリンズ ホノルル メキシコシティ ハバナ リオデジャネイロ ブエノスアイレス".split(
        " ",
      ),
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
