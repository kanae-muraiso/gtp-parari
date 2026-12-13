import {
  standard,
  type CoverDesign,
  type CoverId,
  type Frame,
  type CoverKey,
  type Panel,
  type Article,
  retro,
  empty,
  type Draft,
} from "@/lib/parari/newsletter/edition";
export const looks = [
  ["BASIC", "#1e3449", "#ffffff", false],
  ["CLASSIC", "#193d61", "#ffffff", true],
  ["NATURAL", "#345940", "#faf9ef", true],
  ["PROFESSIONAL", "#173f68", "#f3f7fc", false],
  ["ELEGANT", "#6d4258", "#fff8fa", true],
  ["FRIENDLY", "#98462b", "#fff9ef", false],
  ["MODERN", "#4b478a", "#f8f8ff", false],
  ["BOLD", "#202122", "#fff9de", false],
] as const;
export const shapes = ["SIMPLE", "STANDARD", "MAGAZINE"];
// The pre-launch public image still uses its original cover.
export const designFor = (_shape = 3, theme = 1): CoverDesign => ({
  ...standard,
  title: "above",
  issue: "above",
  theme,
});
type Arrangement = { name: string; frame: Frame; order: CoverKey[] } & Pick<
  CoverDesign,
  CoverKey
>;
export const arrangements: Record<CoverId, Arrangement> = {
  "01": {
    name: "誌名を中央に",
    frame: "wide",
    title: "middle",
    feature: "below",
    issue: "below",
    publisher: "below",
    order: ["title", "feature", "issue", "publisher"],
  },
  "02": {
    name: "誌名を上に",
    frame: "wide",
    title: "above",
    feature: "bottom",
    issue: "above",
    publisher: "above",
    order: ["issue", "publisher", "title", "feature"],
  },
  "03": {
    name: "すべて絵の中に",
    frame: "wide",
    title: "top",
    feature: "bottom",
    issue: "bottom",
    publisher: "bottom",
    order: ["title", "feature", "issue", "publisher"],
  },
  "04": {
    name: "絵から始まる一枚",
    frame: "wide",
    title: "below",
    feature: "below",
    issue: "below",
    publisher: "below",
    order: ["issue", "publisher", "title", "feature"],
  },
  "05": {
    name: "特集を主役に",
    frame: "wide",
    title: "above",
    feature: "middle",
    issue: "above",
    publisher: "below",
    order: ["title", "issue", "feature", "publisher"],
  },
  "06": {
    name: "上下に分ける",
    frame: "wide",
    title: "above",
    feature: "below",
    issue: "below",
    publisher: "below",
    order: ["title", "feature", "issue", "publisher"],
  },
  "07": {
    name: "左上と右下",
    frame: "wide",
    title: "top",
    feature: "bottom",
    issue: "below",
    publisher: "below",
    order: ["title", "feature", "publisher", "issue"],
  },
  "09": {
    name: "余白で囲む",
    frame: "inset",
    title: "above",
    feature: "below",
    issue: "above",
    publisher: "below",
    order: ["issue", "title", "feature", "publisher"],
  },
  "10": {
    name: "正方形の窓",
    frame: "square",
    title: "above",
    feature: "below",
    issue: "below",
    publisher: "below",
    order: ["title", "feature", "issue", "publisher"],
  },
  "12": {
    name: "アーチの小窓",
    frame: "arch",
    title: "below",
    feature: "below",
    issue: "below",
    publisher: "below",
    order: ["title", "feature", "issue", "publisher"],
  },
};
export function applyCover(current: CoverDesign, preset: CoverId): CoverDesign {
  const { name, ...layout } = arrangements[preset];
  const { lettering, ...rest } = current;
  return { ...rest, ...layout, preset };
}
export function article(title = "", text = "", toc = true): Article {
  return {
    kind: "article",
    title,
    category: "",
    lead: "",
    subtitle: "",
    author: "",
    target: "common",
    visible: true,
    toc,
    children: [{ kind: "text", text }],
  };
}
export const examples = [
  ["企業", "仕事の裏側", "新しい仲間の紹介", "開発室からの報告"],
  ["店舗", "季節のおすすめ", "お店の一日", "週末の催し"],
  ["教室", "今月の学び", "レッスンの復習", "春の体験レッスン"],
  ["団体", "活動の記録", "地域の仲間たち", "次の集まり"],
  ["個人", "窓辺からの手紙", "旅の途中で", "最近読んだ本"],
  ["専門誌", "今週の研究", "調査結果を読む", "専門家に聞く"],
  ["イベント", "開催のお知らせ", "当日の楽しみ方", "参加者の声"],
  ["シンプル", "今週のお便り", "ひとつのお知らせ", "近況と予定"],
];
export function skeleton(shape: number, example = -1): Draft {
  const kind = example < 0 ? 0 : Math.floor(example / 3);
  const feature = example < 0 ? "" : examples[kind][(example % 3) + 1];
  const labels =
    example < 0
      ? ["", "", "", "", ""]
      : [feature, "今月のひとこま", "次回のご案内", "お知らせ", "編集後記"];
  const panels: Panel[] = labels
    .slice(0, [1, 3, 5][shape])
    .map((t) => article(t, "", shape !== 0));
  if (shape === 2) panels.unshift(article("巻頭言", "", false));
  return {
    ...empty(kind),
    cover: retro(kind),
    title: feature,
    panels,
    design: applyCover({ ...standard, theme: example < 0 ? 1 : kind }, "01"),
  };
}
