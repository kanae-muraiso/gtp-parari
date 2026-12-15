import { split } from "./manual";
export function structuredIssue(source: string) {
  return (
    source.includes("newsletterPanels:") &&
    split(source).tag === "PAGE" &&
    /^newsletterPanels: (headlines|text)$/m.test(
      source.split(/\r?\n\[T\]\r?\n/, 1)[0],
    )
  );
}
