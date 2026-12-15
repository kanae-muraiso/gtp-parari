// 2026-12-15 JST — NEWSLETTER article operations on the original flat SSOT.
import {articleHeader,parseArticleSections,type ArticleInfo,type ArticleSection} from "./articleSsot";
import type {SsotBlock} from "../ssot-v2/panelTypes";

export function editorArticles(source:string):ArticleSection[] {
  return parseArticleSections(source).filter((s):s is ArticleSection => s.kind==="article");
}
export function isArticleEnd(block:SsotBlock):boolean {
  return block.kind==="panel"&&block.tag==="/ARTICLE";
}
export function isArticleStart(block:SsotBlock):boolean {
  return block.kind==="panel"&&block.tag==="ARTICLE";
}
export function articleForBlock(articles:ArticleSection[],block:SsotBlock):ArticleSection|undefined {
  return articles.find(article=>block.start>=article.start.start&&block.start<=article.end.start);
}
export function canInsertArticleAfter(articles:ArticleSection[],block:SsotBlock):boolean {
  return !articleForBlock(articles,block)||isArticleEnd(block);
}
function articleAt(source:string,start:number):ArticleSection {
  const article=editorArticles(source).find(a=>a.start.start===start);
  if(!article)throw new Error("ARTICLE not found");
  return article;
}
export function newArticleSource(title:string):string {
  return [articleHeader({title,access:"member",includeInToc:true}),"[T]\n\u200B","[/ARTICLE]"].join("\n\n");
}
export function updateArticleInfo(source:string,start:number,info:ArticleInfo):string {
  const article=articleAt(source,start);
  const newline=article.start.raw.match(/\r?\n$/)?.[0]??"";
  const next=source.slice(0,article.start.start)+articleHeader(info)+newline+source.slice(article.start.end);
  parseArticleSections(next);
  return next;
}
export function removeArticle(source:string,start:number):string {
  const article=articleAt(source,start);
  const next=[source.slice(0,article.start.start).trimEnd(),source.slice(article.end.end).trimStart()].filter(Boolean).join("\n\n");
  parseArticleSections(next);
  return next;
}
/** Ordinary panel edits must not add, remove, or rewrite article delimiters. */
export function assertOrdinaryArticleEdit(previous:string,next:string):void {
  const signature=(source:string)=>editorArticles(source).map(a=>[a.title,a.access,a.includeInToc]);
  if(JSON.stringify(signature(previous))!==JSON.stringify(signature(next)))throw new Error("ARTICLE boundaries or settings cannot be changed by an ordinary panel edit");
}
