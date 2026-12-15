// Bundled PARARI artwork, restored byte-for-byte from the archived gallery.
// Keep the original public URLs so saved works can continue to reference them.
// No author data, upload, storage bucket, or newsletter code is needed.
export type StockImage = Readonly<{ src: string; title: string }>;
export type StockImageCategory = Readonly<{ name: string; images: readonly StockImage[] }>;

const posters = ["海辺の読書","春のローカル線","南の島の朝","夕暮れの港町","森の中の小さな書斎","パリの街角のカフェ","雪山と暖炉のある山荘","ニューヨークの朝"];
const subjects = ["空飛ぶ紙飛行機","顕微鏡の中の地球","本から伸びる階段","重なる言葉","葉の上の街","みんなでつくるパズル","砂時計のハンモック","レコードの上で踊る"];
const lakes = ["湖畔の読書","木陰の手紙","旅の記憶","カメラと湖","水辺のスケッチ","小さな工房","朝の計画","紙の舟"];
const travel = ["京都","台北","シンガポール","シドニー","ロンドン","リスボン","ベネチア","プラハ","イスタンブール","ジャイプール","マラケシュ","ケープタウン","サンフランシスコ","シカゴ","ニューオーリンズ","ホノルル","メキシコシティ","ハバナ","リオデジャネイロ","ブエノスアイレス"];

const images = (folder: string, titles: readonly string[]): StockImage[] =>
  titles.map((title, index) => ({ title, src: "/newsletter/" + folder + "/" + index + ".webp" }));

export const PARARI_STOCK_GALLERY: readonly StockImageCategory[] = [
  { name: "レトロポスター", images: [...images("retro",posters),...images("classic",subjects)] },
  { name: "青い線画", images: [...images("lake",lakes),...images("sketch",subjects)] },
  { name: "エディトリアル", images: images("editorial",subjects) },
  { name: "フラット＆ポップ", images: images("pop",subjects) },
  { name: "世界の旅", images: images("travel",travel) },
];
