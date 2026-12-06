import type { PanelBlock } from "@/lib/parari/ssot-v2/panelTypes";

export type ClassCommunicationData = {
  panelId: string;
  schoolId: string;
  mode: "approval" | "choice";
  prompt: string;
  requestLabel: string;
  pendingText: string;
  approvedText: string;
  deniedText: string;
  afterSsot: string;
  choices: { id: string; label: string; bodySsot: string }[];
};

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

export function parseClassCommunicationPanel(raw: string, block?: PanelBlock): ClassCommunicationData {
  const source = String(raw ?? "").replace(/\r\n?/g, "\n");
  const panelId = source.match(new RegExp(`^\\[CLASSCOMM\\s+id\\s*:\\s*(${UUID})\\]`, "im"))?.[1]
    ?? block?.attrs?.match(new RegExp(`id\\s*:\\s*(${UUID})`, "i"))?.[1]
    ?? "";
  const section = (name: string, fallback = "") => extractSection(source, name) || fallback;
  return {
    panelId,
    schoolId: source.match(/^schoolId:\s*([0-9a-f-]{36})\s*$/im)?.[1] ?? "",
    mode: source.match(/^mode:\s*(approval|choice)\s*$/im)?.[1] === "choice" ? "choice" : "approval",
    prompt: section("REQUEST", "この条件で許可を申請します。"),
    requestLabel: source.match(/^requestLabel:\s*(.*)$/im)?.[1]?.trim() || "以上の条件で許可を求める",
    pendingText: source.match(/^pendingText:\s*(.*)$/im)?.[1]?.trim() || "主催者からの回答をお待ちください。",
    approvedText: source.match(/^approvedText:\s*(.*)$/im)?.[1]?.trim() || "許可されました。次の手続きに進んでください。",
    deniedText: source.match(/^deniedText:\s*(.*)$/im)?.[1]?.trim() || "今回は許可されませんでした。",
    afterSsot: section("AFTER"),
    choices: parseChoices(section("OPTIONS")),
  };
}

function parseChoices(source: string): ClassCommunicationData["choices"] {
  const lines = String(source ?? "").split("\n");
  const choices: ClassCommunicationData["choices"] = [];
  const opening = /^\s*\[OPTION\s+id\s*:\s*([0-9a-f-]{8,80})\]\s*$/i;
  for (let start = 0; start < lines.length; start += 1) {
    const matched = lines[start].match(opening);
    if (!matched) continue;
    let depth = 0;
    for (let end = start; end < lines.length; end += 1) {
      if (opening.test(lines[end])) depth += 1;
      else if (/^\s*\[\/OPTION\]\s*$/i.test(lines[end])) {
        depth -= 1;
        if (depth === 0) {
          const raw = lines.slice(start + 1, end).join("\n");
          choices.push({
            id: matched[1],
            label: raw.match(/^label:\s*(.*)$/im)?.[1]?.trim() || "選択肢",
            bodySsot: extractSection(raw, "RESULT"),
          });
          start = end;
          break;
        }
      }
    }
  }
  return choices;
}

function extractSection(source: string, name: string): string {
  const lines = source.split("\n");
  const openPattern = new RegExp(`^\\s*\\[${name}\\]\\s*$`, "i");
  const closePattern = new RegExp(`^\\s*\\[\\/${name}\\]\\s*$`, "i");
  let start = -1;
  let depth = 0;
  for (let index = 0; index < lines.length; index += 1) {
    if (openPattern.test(lines[index])) {
      if (start < 0) start = index + 1;
      depth += 1;
    } else if (start >= 0 && closePattern.test(lines[index])) {
      depth -= 1;
      if (depth === 0) return lines.slice(start, index).join("\n").trim();
    }
  }
  return "";
}

export function serializeClassCommunicationPanel(data: ClassCommunicationData): string {
  const id = String(data.panelId ?? "").trim();
  const content = String(data.afterSsot ?? "").trim();
  return [
    `[CLASSCOMM${id ? ` id: ${id}` : ""}]`,
    `schoolId: ${String(data.schoolId ?? "").trim()}`,
    `mode: ${data.mode === "choice" ? "choice" : "approval"}`,
    `requestLabel: ${oneLine(data.requestLabel)}`,
    `pendingText: ${oneLine(data.pendingText)}`,
    `approvedText: ${oneLine(data.approvedText)}`,
    `deniedText: ${oneLine(data.deniedText)}`,
    "",
    "[REQUEST]",
    String(data.prompt ?? "").trim(),
    "[/REQUEST]",
    "",
    "[AFTER]",
    content,
    "[/AFTER]",
    "",
    "[OPTIONS]",
    (data.choices ?? []).map(choice => [
      `[OPTION id: ${oneLine(choice.id)}]`,
      `label: ${oneLine(choice.label)}`,
      "[RESULT]",
      String(choice.bodySsot ?? "").trim(),
      "[/RESULT]",
      "[/OPTION]",
    ].join("\n")).join("\n\n"),
    "[/OPTIONS]",
    "[/CLASSCOMM]",
  ].join("\n");
}

/** Public readers receive the panel shell, but never the gated nested body. */
export function stripClassCommunicationAfterContent(ssot: string): string {
  const lines = String(ssot ?? "").replace(/\r\n?/g, "\n").split("\n");
  const output: string[] = [];
  let afterDepth = 0;
  let optionsDepth = 0;
  for (const line of lines) {
    if (optionsDepth > 0) {
      if (/^\s*\[OPTIONS\]\s*$/i.test(line)) {
        optionsDepth += 1;
      } else if (/^\s*\[\/OPTIONS\]\s*$/i.test(line)) {
        optionsDepth -= 1;
        if (optionsDepth === 0 && afterDepth === 0) output.push(line);
      }
      continue;
    }
    if (afterDepth > 0) {
      if (/^\s*\[OPTIONS\]\s*$/i.test(line)) {
        optionsDepth = 1;
      } else if (/^\s*\[AFTER\]\s*$/i.test(line)) {
        afterDepth += 1;
      } else if (/^\s*\[\/AFTER\]\s*$/i.test(line)) {
        afterDepth -= 1;
        if (afterDepth === 0) output.push(line);
      }
      continue;
    }
    if (/^\s*\[OPTIONS\]\s*$/i.test(line)) {
      optionsDepth = 1;
      output.push(line);
      continue;
    }
    if (/^\s*\[AFTER\]\s*$/i.test(line)) {
      afterDepth = 1;
      output.push(line);
      continue;
    }
    output.push(line);
  }
  return output.join("\n");
}

function oneLine(value: string): string {
  return String(value ?? "").replace(/[\r\n]+/g, " ").trim();
}
