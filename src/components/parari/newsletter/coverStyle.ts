import { looks } from "./paper";
import type {
  CoverDesign,
  CoverKey,
  LetterStyle,
} from "@/lib/parari/newsletter/edition";
export const issueLabel = (number: number, published?: string) =>
  (published ? "" : "発行日見本　") +
  new Intl.DateTimeFormat("ja-JP", {
    dateStyle: "long",
    timeZone: "Asia/Tokyo",
  }).format(published ? new Date(published) : new Date()) +
  "　 第" +
  number +
  "号";
export function fontFor(d: CoverDesign, k: CoverKey): LetterStyle {
  const onPhoto = ["top", "middle", "bottom"].includes(d[k]);
  const large = k === "title" || k === "feature";
  const theme = looks[d.coverTheme ?? d.theme];
  if (d.preset && !d.lettering?.[k]) {
    const id = d.preset;
    const left = ["03", "04", "07", "09"].includes(id);
    const align: LetterStyle["align"] =
      k === "publisher"
        ? id === "05"
          ? "center"
          : id === "07"
            ? "left"
            : "right"
        : k === "issue"
          ? ["05", "07"].includes(id)
            ? "right"
            : "left"
          : id === "07" && k === "feature"
            ? "right"
            : left || (id === "05" && k === "title")
              ? "left"
              : "center";
    return {
      align,
      size:
        k === "title"
          ? id === "05"
            ? 28
            : 42
          : k === "feature"
            ? id === "05"
              ? 40
              : 27
            : 15,
      serif: large && (theme?.[3] ?? true),
      bold: large,
      shadow: onPhoto,
      ink: onPhoto ? "#ffffff" : (theme?.[1] ?? "#15353a"),
      paper: "#000000",
      opacity: 0,
    };
  }
  if (theme && !d.lettering?.[k])
    return {
      align: "center",
      size: k === "title" ? 26 : k === "feature" ? 22 : 12,
      serif: large && theme[3],
      bold: large,
      shadow: false,
      ink: theme[1],
      paper: theme[2],
      opacity: onPhoto ? 87 : 0,
    };
  return (
    d.lettering?.[k] ?? {
      align: "center",
      size: k === "title" ? 30 : k === "feature" ? 24 : 14,
      serif: large,
      bold: large,
      shadow: false,
      ink: onPhoto ? "#ffffff" : "#152539",
      paper: onPhoto ? "#000000" : "#ffffff",
      opacity: 0,
    }
  );
}

// Measurements use a 480-unit sheet in both CSS and exported images.
export function frameOf(d: CoverDesign) {
  const id = d.preset;
  const width =
    d.frame === "square"
      ? 240
      : d.frame === "arch"
        ? 268
        : d.frame === "inset"
          ? 422
          : 480;
  const height =
    d.frame === "square"
      ? 240
      : d.frame === "arch"
        ? 250
        : ({
            "01": 318,
            "02": 302,
            "03": 442,
            "04": 240,
            "05": 288,
            "06": 230,
            "07": 380,
            "09": 210,
            "10": 240,
            "12": 250,
          }[id] ?? 240);
  return {
    width,
    height,
    focus: width < 300 ? 0.78 : 0.5,
    arch: d.frame === "arch",
  };
}
export function rowsOf(
  d: CoverDesign,
  values: Record<CoverKey, string>,
  zone: string,
) {
  const keys = (
    d.order ?? (["title", "issue", "feature", "publisher"] as CoverKey[])
  ).filter((k) => d[k] === zone && values[k]);
  const rows: CoverKey[][] = [];
  const meta = (k: CoverKey) => k === "issue" || k === "publisher";
  for (const k of keys) {
    const last = rows[rows.length - 1];
    if (
      last?.length === 1 &&
      ((meta(last[0]) && meta(k)) ||
        (d.preset === "05" && last[0] === "title" && k === "issue"))
    )
      last.push(k);
    else rows.push([k]);
  }
  return rows;
}
