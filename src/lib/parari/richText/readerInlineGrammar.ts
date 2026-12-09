// Shared grammar for ViewerTextBlock and PAGE translation.
// Capture groups are part of the renderer contract. Append the dictionary
// word alternative only for rendering, not for translation segmentation.
export function readerInlinePattern(dictionaryWords=false):RegExp {
  const grammar=/\[\[([^\]]+)\]\]\(([^)]+)\)|\[\[([^\]]+)\]\]\{([^}]+)\}|\[\[([^\]|]+)\|([^\]]+)\]\]|!!([^!]+)!!|\*\*([^*]+)\*\*|\*([^*]+)\*/;
  return new RegExp(grammar.source+(dictionaryWords?"|\\b[A-Za-z][A-Za-z'’-]*\\b":""),"g");
}

export function looksLikeReaderInlineUrl(value:string):boolean {
  const text=String(value??"").trim();
  return /^https?:\/\//i.test(text)||text.startsWith("/")||/^[a-z0-9.-]+\.[a-z]{2,}([/:?#].*)?$/i.test(text);
}
