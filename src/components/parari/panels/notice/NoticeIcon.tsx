// 2026-12-22 JST — fixed decorative notice icons, never author-supplied SVG.
import { normalizeNoticeIcon, type NoticeIconName } from "./noticeDesign";

const paths: Record<NoticeIconName, string> = {
  info: "M12 10v7m0-10h.01M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Z",
  tip: "M9 18h6M10 21h4M9 15c0-3-4-4-4-8a7 7 0 1 1 14 0c0 4-4 5-4 8v1H9Z",
  warning: "M12 3 2 21h20L12 3ZM12 9v5m0 3h.01",
  important: "M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20ZM12 7v6m0 4h.01",
  reference: "M12 5v15M12 7c-3-2-6-3-10-2v14c4-1 7 0 10 1 3-1 6-2 10-1V5c-4-1-7 0-10 2Z",
  check: "M4 12l5 5L20 6",
};
export function NoticeIcon({ name }: { name: unknown }) {
  const icon = normalizeNoticeIcon(name);
  if (!icon) return null;
  return <svg data-notice-icon={icon} aria-hidden="true" focusable="false" width="1em" height="1em" viewBox="0 0 24 24"
    fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className="inline-block shrink-0 align-[-0.12em]">
    <path d={paths[icon]}/>
  </svg>;
}
