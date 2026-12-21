// 2026-12-22 JST — readable, static accordion colors for EPUB. No collapsed body, script, or fixed width.
const colors={
 primary:["#eff6ff","#1e3a8a"],secondary:["#f5f5f5","#404040"],
 success:["#f0fdf4","#14532d"],danger:["#fef2f2","#7f1d1d"],
 warning:["#fefce8","#713f12"],info:["#ecfeff","#164e63"],
 light:["#ffffff","#333333"],dark:["#e4e4e7","#18181b"],
} as const;
export function accordionEpubColorClass(value:unknown):string{
 return typeof value==="string"&&Object.hasOwn(colors,value)?"accordion-color-"+value:"";
}
export function accordionEpubCss():string{
 return [
  ".accordion-heading { padding: 0.35em; }",
  ".accordion-body { padding: 0.35em; }",
  ...Object.entries(colors).map(([key,[bg,fg]])=>`.accordion-color-${key} { background-color: ${bg}; color: ${fg}; }`),
  "@media (monochrome) {",
  ...Object.keys(colors).map(key=>`  .accordion-color-${key} { background-color: #f4f4f4; color: #222; }`),
  "}",
 ].join("\n");
}
