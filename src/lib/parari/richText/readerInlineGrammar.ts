// Shared grammar for ViewerTextBlock and PAGE translation.
// Capture groups are part of the renderer contract. Append the dictionary
// word alternative only for rendering, not for translation segmentation.
import { UNDERLINE_TOKEN_SOURCE, STYLED_TEXT_TOKEN_SOURCE } from "./textDecorations";

export function readerInlinePattern(dictionaryWords=false):RegExp {
  const grammar=/\[\[([^\]]+)\]\]\(([^)]+)\)|\[\[([^\]]+)\]\]\{([^}]+)\}|\[\[([^\]|]+)\|([^\]]+)\]\]|!!([^!]+)!!|\*\*(\*[^*]+\*|[^*]+)\*\*|\*([^*]+)\*/;
  return new RegExp(grammar.source+"|("+UNDERLINE_TOKEN_SOURCE+")|("+STYLED_TEXT_TOKEN_SOURCE+")"+(dictionaryWords?"|\\b[A-Za-z][A-Za-z'’-]*\\b":""),"g");
}

export function looksLikeReaderInlineUrl(value:string):boolean {
  const text=String(value??"").trim();
  return /^https?:\/\//i.test(text)||text.startsWith("/")||/^[a-z0-9.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(text);
}
