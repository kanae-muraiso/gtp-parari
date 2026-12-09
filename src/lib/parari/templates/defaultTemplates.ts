// src/lib/parari/templates/defaultTemplates.ts
// PART: PARARI default templates
// コメント:
// - 新規作成はテンプレートを作品としてインストールする
// - MVPでは Page基本 / Book基本 / テンプレート入口 の土台を提供する

import {createLecturePage} from "../lecture/lectureSsot";
import {createVideoCompositionSsot} from "../video-mixer/videoMixerSsot";

export type ParariTemplateKind = "page" | "book" | "web";

export type ParariTemplate = {
  id: string;
  kind: ParariTemplateKind;
  title: string;
  description: string;
  initialTitle: string;
  ssot: string;
};

export const defaultParariTemplates: ParariTemplate[] = [
  {id:"collaboration-book",kind:"book",title:"COLLABORATION",description:"Write and edit the same manuscript together.",initialTitle:"COLLABORATION",ssot:"[BOOK]\ntitle: COLLABORATION\nsubtitle:\nauthor:\ncover: false\ntitlePage: false\ntoc: true\nvisibility: private\nworkType: book\n\n[PAGE]\ntitle:\n\n[T]\n\u200b\n"},
  {id:"lecture",kind:"page",title:"LECTURE",description:"講義のスライドと音声を抽出し、自分用の非公開PAGEに保存します。",initialTitle:"Lecture",ssot:createLecturePage()},
  {id:"video-composition",kind:"page",title:"VIDEO COMPOSITION",description:"VIDEO MIXERパネルを備えた非公開PAGE（PLUS）。",initialTitle:"Untitled video",ssot:createVideoCompositionSsot("Untitled video")},
  {
    id: "page-basic",
    kind: "page",
    title: "Page作品を作る",
    description: "1枚のPAGE作品を作ります。",
    initialTitle: "新しいPAGE",
    ssot: `[PAGE]
title: 新しいPAGE
workPalette: modern
mainImage:

[T]
本文を書いてください。
`,
  },
  {
    id: "book-basic",
    kind: "book",
    title: "Book作品を作る",
    description: "既存のPAGEを選んで並べ、1冊のBOOKにまとめます。",
    initialTitle: "新しいBOOK",
    ssot: `[BOOK]
title: 新しいBOOK
workPalette: modern
subtitle:
author:
coverImage:
cover: true
titlePage: true
toc: true
workType: book
renderMode: page
defaultReadingMode: paged
physicalPagination: true

`,
  },
  
  {
    id: "web-basic",
    kind: "web",
    title: "Web作品を作る",
    description: "複数のWEBPAGEを持つホームページを作ります。",
    initialTitle: "新しいWEB",
    ssot: `[WEB]
  title: 新しいWEB
  workPalette: modern
  workType: web
  visibility: unlisted
  homePageSlug: home
  headerTopLayout: one-line
  headerTagline:
  headerAuxLinks:
  headerCtaLabel:
  headerCtaHref:
  headerImageLayout: none
  headerImageUrl:
  headerImageTitleMode: page
  headerMenu: main
  brandMode: logo
  brandSize: medium
  brandAlign: center
  footer: 1

  [WEBPAGE] HOME
  pageType: top
  title: HOME
  slug: home
  isHome: true
  menuLabel: HOME
  showInMenu: true
  menuOrder: 0

  [T]
  ホームページの内容を書いてください。
  [/WEBPAGE]
  `,
  },
  
  {
    id: "blank-basic",
    kind: "page",
    title: "白紙から作る",
    description:
      "テキストパネルだけの作品から自由に組み立てます。上級者向けです。",
    initialTitle: "無題の作品",
    ssot: `[T]
  テキストパネルだけの作品です
  `,
  },
  
];
