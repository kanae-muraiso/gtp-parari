import {
  standard,
  type CoverDesign,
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
export const covers: CoverDesign[] = [
  {
    ...standard,
    title: "top",
    issue: "middle",
    feature: "bottom",
    publisher: "bottom",
  },
  {
    ...standard,
    title: "middle",
    issue: "below",
    publisher: "below",
    feature: "below",
    order: ["title", "publisher", "feature", "issue"],
  },
  { ...standard, title: "middle", issue: "above", feature: "bottom" },
  { ...standard, title: "above", issue: "above" },
  {
    ...standard,
    title: "above",
    publisher: "above",
    issue: "below",
    feature: "middle",
  },
];
export const designFor = (shape = 1, theme = 1): CoverDesign => ({
  ...covers[shape],
  theme,
});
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
    design: designFor(
      example < 0 ? 1 : [1, 3, 4][shape],
      example < 0 ? 1 : kind,
    ),
  };
}
