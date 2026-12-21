import type { PanelStyleColor, PanelVisualStyle } from "@/lib/parari/ssot-v2/panelStyle";

// Presets are editing shortcuts for the existing pstyle settings, not new SSOT fields.
export const NOTICE_PRESETS = ["standard", "info", "tip", "warning", "important", "reference"] as const;
export type NoticePreset = (typeof NOTICE_PRESETS)[number];
export const NOTICE_PRESET_COLORS: Record<NoticePreset, PanelStyleColor> = {
  standard: "gray",
  info: "blue",
  tip: "green",
  warning: "yellow",
  important: "red",
  reference: "purple",
};

export function applyNoticePreset(style: PanelVisualStyle, preset: NoticePreset): PanelVisualStyle {
  if (!NOTICE_PRESETS.includes(preset)) return style;
  const color = NOTICE_PRESET_COLORS[preset];
  return { ...style, border: "thin", borderColor: color, backgroundColor: color, radius: "l", padding: "m" };
}

export function matchingNoticePreset(style: PanelVisualStyle): NoticePreset | undefined {
  if (style.border !== "thin" || style.radius !== "l" || style.padding !== "m") return undefined;
  return NOTICE_PRESETS.find(preset => {
    const color = NOTICE_PRESET_COLORS[preset];
    return style.borderColor === color && style.backgroundColor === color;
  });
}
