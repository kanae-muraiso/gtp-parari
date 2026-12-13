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
  const theme = looks[d.theme];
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
