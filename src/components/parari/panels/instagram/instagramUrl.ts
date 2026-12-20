// Validate a public Instagram post/reel permalink and strip tracking parameters.
export function normalizeInstagramUrl(value: string): string {
  try {
    const url = new URL(value.trim());
    if (!["https:", "http:"].includes(url.protocol) || url.username || url.password || url.port) return "";
    const hostname = url.hostname.toLowerCase();
    if (hostname !== "instagram.com" && !hostname.endsWith(".instagram.com")) return "";
    const [rawKind, shortcode, ...rest] = url.pathname.split("/").filter(Boolean);
    const kind = rawKind?.toLowerCase();
    if (!kind || !["p", "reel", "tv"].includes(kind) || !/^[A-Za-z0-9_-]+$/.test(shortcode ?? "")) return "";
    if (rest.length && !(rest.length === 1 && rest[0] === "embed")) return "";
    return `https://www.instagram.com/${kind}/${shortcode}/`;
  } catch {
    return "";
  }
}
