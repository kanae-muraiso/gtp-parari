// Extract author-facing language from already parsed, authorized PAGE data.
// Never export SSOT, arbitrary metadata, media URLs or panel configuration.
// Snapshot-local IDs must only be used with the matching source revision.
import type { CompiledReaderView, SafeReaderBlock } from "../reader/compileReaderView";
import type { RichDocument } from "../richText/types";
import { isCompletePageEdition, type PageTextField, type PageTranslationManifest } from "./pageContentLocale";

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

function traversePageFields(reader: CompiledReaderView, replacements?: Readonly<Record<string,string>>): PageFieldExtraction | null {
  if (reader.document.format !== "page" || reader.document.book.sheets.length !== 1) return null;
  const sheet = reader.document.book.sheets[0];
  const blocks = reader.blocksBySheetId[sheet.id];
  if (!Array.isArray(blocks)) return null;
  const fields: PageTextField[] = [];
  const deferred: DeferredPageField[] = [];
  const hold = (id: string, reason: DeferredPageField["reason"]) => deferred.push({id,reason});
  function add<T>(id: string, value: T): T {
    if (typeof value !== "string" || !value.trim()) return value;
    // Numeric values and punctuation alone are shared, not language.
    if (!/\p{L}/u.test(value)) return value;
    // Never offer a string containing a protected address or syntax in this
    // phase, even if it comes from an otherwise eligible display field.
    if (syntax.test(value)) { hold(id,"inline-grammar"); return value; }
    fields.push({id,text:value});
    if (!replacements) return value;
    return replacements[id] as T;
  }
  function textLines(id: string, text: string) {
    return text.split(/(\r\n|\r|\n)/).map((line,i) => {
      if(i%2) return line;
      const key = id+".line."+(i/2);
      const heading = line.match(/^(\s*#{2,3}\s+)(.+)$/);
      if (heading) return heading[1]+add(key,heading[2]);
      return add(key,line);
    }).join("");
  }
  function rich(id: string, doc: RichDocument) {
    doc.blocks.forEach((block,i) => {
      const key = id+".block."+i;
      if (block.type === "panel") { hold(key,"special-panel"); return; }
      block.inlines.forEach((inline,j) => {
        if (typeof inline.text === "string") { const next=add(key+".inline."+j,inline.text); if(replacements) inline.text=next; }
        else hold(key+".inline."+j,"inline-grammar");
      });
    });
  }
  function walk(items: SafeReaderBlock[], prefix: string) {
    items.forEach((block,i) => {
      const id = prefix+"."+i;
      switch(block.kind) {
        case "text": {const next=textLines(id+".text",block.text); if(replacements) block.text=next; break;}
        case "pageInfo": {const title=add(id+".title",block.data.title), subtitle=add(id+".subtitle",block.data.subtitle); if(replacements){block.data.title=title;block.data.subtitle=subtitle;} break;}
        case "image": {const next=add(id+".caption",block.caption); if(replacements) block.caption=next; break;}
        case "button": {const next=add(id+".label",block.label); if(replacements) block.label=next; break;}
        case "table":
          {const next=add(id+".caption",block.caption); if(replacements) block.caption=next;}
          block.rows.forEach((row,r)=>row.forEach((cell,c)=>{const next=add(id+".row."+r+".cell."+c,cell); if(replacements) row[c]=next;}));
          break;
        case "legacyUi":
          block.blocks.forEach((item,j)=>{
            const key=id+".ui."+j;
            if(item.kind==="links") item.items.forEach((link,k)=>{const next=add(key+".link."+k+".label",link.label); if(replacements) link.label=next;});
            else {
              if(item.kind==="card"||item.kind==="accordion") {const next=add(key+".title",item.title); if(replacements) item.title=next;}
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
              {const title=add(id+".title",block.data.title), caption=add(id+".caption",block.data.caption); if(replacements){block.data.title=title;block.data.caption=caption;}}
              if(block.tag==="AUDIO") {const next=add(id+".transcript",block.data.transcript); if(replacements) block.data.transcript=next;}
              break;
            case "FORTUNE": {const next=add(id+".title",block.data.title); if(replacements) block.data.title=next; break;}
            case "MENU":
              if(Array.isArray(block.data.items)) block.data.items.forEach((item,j)=>{
                if(item && typeof item==="object") {const next=add(id+".item."+j+".label",item.label); if(replacements) item.label=next;}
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


export function collectPageTranslationFields(reader: CompiledReaderView): PageFieldExtraction | null {
  return traversePageFields(reader);
}

// The same conservative field grammar is used for import and rendering.
// Preserve line breaks and leading/trailing whitespace (including gaps
// between separately styled inline runs), and disallow new syntax.
function whitespaceEdges(text:string):[string,string] {
  return [text.match(/^\s*/)?.[0]??"",text.match(/\s*$/)?.[0]??""];
}
export function validatePageTranslatedText(source:string,value:string):boolean {
  if(!value.trim()||syntax.test(value)||/[⟦⟧｜\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/.test(value)) return false;
  const breaks=(text:string)=>text.match(/\r\n|\r|\n/g)??[];
  if(JSON.stringify(breaks(source))!==JSON.stringify(breaks(value))) return false;
  return true;
}

// Only use with a server-generated manifest and reader compiled from that
// same authorized saved snapshot. No raw SSOT reconstruction or parsing of
// translated text as a new panel. Unsupported fields fail closed.
export function applyPageTranslation(reader:CompiledReaderView,manifest:PageTranslationManifest,candidate:unknown):CompiledReaderView|null {
  if(!isCompletePageEdition(manifest,candidate)||reader.document.book.storageId!==manifest.pageId) return null;
  const extracted=collectPageTranslationFields(reader);
  if(!extracted||extracted.deferred.length||JSON.stringify(extracted.fields)!==JSON.stringify(manifest.fields)) return null;
  const replacements:Record<string,string>=Object.create(null);
  for(const field of manifest.fields) {
    const value=candidate.values[field.id];
    if(!validatePageTranslatedText(field.text,value)) return null;
    const [before,after]=whitespaceEdges(field.text);
    // A multiline source field needs exact existing line breaks. Do not
    // strip them when normalizing boundary whitespace.
    replacements[field.id]=/[\r\n]/.test(field.text)?value:before+value.trim()+after;
  }
  const translated=structuredClone(reader);
  traversePageFields(translated,replacements);
  const book=translated.document.book;
  const sheet=book.sheets[0];
  const header=translated.blocksBySheetId[sheet.id].find(block=>block.kind==="pageInfo");
  if(header?.kind==="pageInfo" && header.data.title.trim()) {
    book.title=header.data.title;
    for(const s of [...book.sheets,...book.pageSheets]) if(s.id===sheet.id) s.title=header.data.title;
  }
  return translated;
}
