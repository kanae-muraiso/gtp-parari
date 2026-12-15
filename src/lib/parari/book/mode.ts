// Only the first BOOK header declares the purpose. Never infer from PAGE text.
export type BookPurpose =
  | { mode: "book" | "unknown" }
  | { mode: "diary"; diaryMode: "personal" | "exchange" | null }
  | { mode: "newsletter"; newsletterMode: "general" | "customer" | "" };

export function readBookPurpose(source?: string | null): BookPurpose {
  const [tag, ...lines] = (source ?? "").trimStart().split(/\r?\n/);
  if (!/^\[(?:BOOK|BOOKINFO)(?=[:\s\]])[^\]]*\]/i.test(tag))
    return { mode: "unknown" };
  const meta = new Map<string, string>();
  for (const line of lines) {
    const match = line.match(/^\s*([a-z][\w.-]*)\s*:(.*)$/i);
    if (!match) break;
    const key = match[1].toLowerCase();
    if (
      meta.has(key) &&
      [
        "mode",
        "newsletter",
        "newslettermode",
        "audience",
        "diarymode",
      ].includes(key)
    )
      return { mode: "unknown" };
    meta.set(key, match[2].trim().toLowerCase());
  }
  const declared = meta.get("mode"),
    diary = meta.get("diarymode");
  const subtype = diary === "personal" || diary === "exchange" ? diary : null;
  if (declared === "diary" || (declared === undefined && subtype))
    return { mode: "diary", diaryMode: subtype };
  const legacy = declared === undefined && meta.get("newsletter") === "true";
  if (declared === "newsletter" || legacy) {
    // The original manual publisher without audience only supported general.
    const value = legacy
      ? (meta.get("audience") ?? "general")
      : meta.get("newslettermode");
    return {
      mode: "newsletter",
      newsletterMode: value === "customer" || value === "general" ? value : "",
    };
  }
  return { mode: !declared || declared === "book" ? "book" : "unknown" };
}
