// Extract author-facing language from already parsed, authorized PAGE data.
// Never export SSOT, arbitrary metadata, media URLs or panel configuration.
// Snapshot-local IDs must only be used with the matching source revision.
import type { CompiledReaderView, SafeReaderBlock } from "../reader/compileReaderView";
import type { RichDocument } from "../richText/types";
import type { PageTextField } from "./pageContentLocale";

export const PAGE_TRANSLATION_PANEL_POLICY = {
  PAGE:"fields", T:"fields", TOC:"derived",
  NOTICE:"fields", LIST:"fields", ACCORDION:"fields", LINKS:"fields",
  BUTTON:"fields", MENU:"fields", TABLE:"fields", IMAGE:"fields",
  VIDEO:"fields", AUDIO:"fields", YOUTUBE:"fields", INSTAGRAM:"fields",
  FORTUNE:"fields", CAROUSEL:"nested",
  QA:"special", MARKDOWN:"special", ETTEXT:"special",
  FORM:"reference", APPLICATION:"reference", CALENDAR:"reference", MEMBERSHIP:"reference",
  VIDEO_MIXER:"local", LECTURE:"local",
  BOOK:"container", CHAPTER:"container", WEB:"container",
} as const;

export type DeferredPageField = Readonly<{ id: string; reason: "inline-grammar" | "special-panel" | "external-reference" | "unknown-panel" | "local-tool" }>;
export type PageFieldExtraction = Readonly<{
  fields: readonly PageTextField[];
  deferred: readonly DeferredPageField[];
}>;

// Ordinary TEXT is still a string consumed by an inline parser, unlike the
// structured legacy cards. Only plain lines / simple heading text are exposed
// in this first pass. Rich links, ruby, notes, colors and code need a shared
// syntax-aware tokenizer before they can be translated and reassembled.
// Also hold back embedded literal URLs and email addresses.
const syntax = /[\[\]{}<>*#|\\\x60]|!!|！！|(?:https?:\/\/|mailto:|tel:|www\.)|(?:[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})|(?:\b[a-z0-9-]+\.(?:com|org|net|jp|app|io|edu|gov)\b)/i;

export function collectPageTranslationFields(reader: CompiledReaderView): PageFieldExtraction | null {
  if (reader.document.format !== "page" || reader.document.book.sheets.length !== 1) return null;
  const sheet = reader.document.book.sheets[0];
  const blocks = reader.blocksBySheetId[sheet.id];
  if (!Array.isArray(blocks)) return null;
  const fields: PageTextField[] = [];
  const deferred: DeferredPageField[] = [];
  const hold = (id: string, reason: DeferredPageField["reason"]) => deferred.push({id,reason});
  function add(id: string, value: unknown) {
    if (typeof value !== "string" || !value.trim()) return;
    // Numeric values and punctuation alone are shared, not language.
    if (!/\p{L}/u.test(value)) return;
    // Never offer a string containing a protected address or syntax in this
    // phase, even if it comes from an otherwise eligible display field.
    if (syntax.test(value)) { hold(id,"inline-grammar"); return; }
    fields.push({id,text:value});
  }
  function textLines(id: string, text: string) {
    text.split(/\r\n|\r|\n/).forEach((line,i) => {
      const key = id+".line."+i;
      const heading = line.match(/^(\s*#{2,3}\s+)(.+)$/);
      if (heading) add(key,heading[2]);
      else add(key,line);
    });
  }
  function rich(id: string, doc: RichDocument) {
    doc.blocks.forEach((block,i) => {
      const key = id+".block."+i;
      if (block.type === "panel") { hold(key,"special-panel"); return; }
      block.inlines.forEach((inline,j) => {
        if (typeof inline.text === "string") add(key+".inline."+j,inline.text);
        else hold(key+".inline."+j,"inline-grammar");
      });
    });
  }
  function walk(items: SafeReaderBlock[], prefix: string) {
    items.forEach((block,i) => {
      const id = prefix+"."+i;
      switch(block.kind) {
        case "text": textLines(id+".text",block.text); break;
        case "pageInfo": add(id+".title",block.data.title); add(id+".subtitle",block.data.subtitle); break;
        case "image": add(id+".caption",block.caption); break;
        case "button": add(id+".label",block.label); break;
        case "table":
          add(id+".caption",block.caption);
          block.rows.forEach((row,r)=>row.forEach((cell,c)=>add(id+".row."+r+".cell."+c,cell)));
          break;
        case "legacyUi":
          block.blocks.forEach((item,j)=>{
            const key=id+".ui."+j;
            if(item.kind==="links") item.items.forEach((link,k)=>add(key+".link."+k+".label",link.label));
            else {
              if(item.kind==="card"||item.kind==="accordion") add(key+".title",item.title);
              rich(key+".document",item.document);
              if(item.kind==="card") item.items.forEach((doc,k)=>rich(key+".item."+k,doc));
            }
          });
          break;
        case "carousel": block.cards.forEach((card,j)=>walk(card.blocks,id+".card."+j)); break;
        // QA correctness may depend on exact option strings. Do not extract
        // until correctness has been normalized to immutable option IDs.
        case "qa": hold(id,"special-panel"); break;
        case "toc": break;
        case "unknown": hold(id,"unknown-panel"); break;
        case "panel":
          switch(block.tag) {
            case "VIDEO": case "AUDIO": case "YOUTUBE": case "INSTAGRAM":
              add(id+".title",block.data.title); add(id+".caption",block.data.caption);
              if(block.tag==="AUDIO") add(id+".transcript",block.data.transcript);
              break;
            case "FORTUNE": add(id+".title",block.data.title); break;
            case "MENU":
              if(Array.isArray(block.data.items)) block.data.items.forEach((item,j)=>{
                if(item && typeof item==="object") add(id+".item."+j+".label",item.label);
              });
              break;
            case "MARKDOWN": case "ETTEXT": hold(id,"special-panel"); break;
            case "APPLICATION": case "CALENDAR": case "MEMBERSHIP": case "FORM": hold(id,"external-reference"); break;
            case "VIDEO_MIXER": case "LECTURE": hold(id,"local-tool"); break;
            default: hold(id,"unknown-panel");
          }
          break;
        default: hold(id,"unknown-panel");
      }
    });
  }
  walk(blocks,"block");
  // The visible PAGE title lives in pageInfo. The reader's duplicate toolbar
  // title will be synchronized when applying the translated projection.
  return {fields,deferred};
}
