export function parseOriginPageId(
  ssot: string | null | undefined,
): string | null {
  const match = String(ssot ?? "").match(
    /^\s*originPageId\s*:\s*(.+?)\s*$/im,
  );

  const id = String(match?.[1] ?? "").trim();

  return id || null;
}

export function isDerivedPageSsot(
  ssot: string | null | undefined,
): boolean {
  return Boolean(parseOriginPageId(ssot));
}


export function parseOriginBookId(
  ssot: string | null | undefined,
): string | null {
  const match = String(ssot ?? "").match(
    /^\s*originBookId\s*:\s*(.+?)\s*$/im,
  );

  const id = String(match?.[1] ?? "").trim();

  return id || null;
}

// A former BOOK copy routine appended lineage after the PAGE header's blank
// separator. Only recognize the exact machine-generated UUID fields at the
// beginning of the body; never scan TEXT/ARTICLE content or omit ordinary prose.
const MISPLACED_LINEAGE = /^\s*origin(?:Page|Book)Id\s*:\s*[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\s*$/i;

export function splitMisplacedPageLineage(lines: string[]): { lineage: string[]; bodyLines: string[] } {
  const lineage: string[] = [];
  let index = 0;
  while (index < lines.length) {
    const line = lines[index];
    if (MISPLACED_LINEAGE.test(line)) lineage.push(line);
    else if (line.trim()) break;
    index += 1;
  }
  return { lineage, bodyLines: lineage.length ? lines.slice(index) : lines };
}

/** New derived PAGE copies keep the existing originPageId field in PAGE metadata. */
export function withDerivedPageOrigin(source: string, originPageId: string): string | null {
  const lines = String(source ?? "").replace(/\r\n/g, "\n").split("\n");
  const pageIndex = lines.findIndex(line => /^\s*\[(PAGE|PAGEINFO)\b/i.test(line));
  if (pageIndex < 0) return null;

  let headerEnd = pageIndex + 1;
  while (headerEnd < lines.length && /^\s*[A-Za-z][A-Za-z0-9_-]*\s*[:=]/.test(lines[headerEnd])) {
    headerEnd += 1;
  }
  const { lineage, bodyLines } = splitMisplacedPageLineage(lines.slice(headerEnd));
  const header = [...lines.slice(pageIndex + 1, headerEnd), ...lineage]
    .filter(line => !/^\s*originPageId\s*:/i.test(line));
  const origin = String(originPageId ?? "").replace(/[\r\n]+/g, " ").trim();
  return [
    ...lines.slice(0, pageIndex + 1),
    ...header,
    `originPageId: ${origin}`,
    ...(lineage.length && bodyLines.length ? [""] : []),
    ...bodyLines,
  ].join("\n");
}
