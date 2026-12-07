// Display labels only. SSOT tags and stored content must never use translations.
import {translate,type MessageKey} from "./messages";
import type {UiLocale} from "./locale";
const panelLabels:Record<string,MessageKey>={
  "文章": "panel.text",
  "画像": "panel.image",
  "音声": "panel.audio",
  "お知らせ": "panel.notice",
  "リスト": "panel.list",
  "表": "panel.table",
  "コード挿入": "panel.code",
  "ボタン": "panel.button",
  "開閉": "panel.accordion",
  "リンク": "panel.links",
  "カルーセル": "panel.carousel",
  "章": "panel.chapter",
  "節（PAGE）": "panel.page",
  "白紙PAGE": "panel.blankPage",
  "PAGE分割": "panel.splitPage",
  "章扉を挿入": "panel.insertChapter",
  "PAGEを分けて章扉を挿入": "panel.splitChapter",
  "動画": "panel.video",
  "派生PAGE": "panel.derivedPage"
};
export function translatePanelLabel(locale:UiLocale,label:string):string{const key=Object.prototype.hasOwnProperty.call(panelLabels,label)?panelLabels[label]:undefined;return key?translate(locale,key):label;}
