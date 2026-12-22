import type {UiLocale} from "../i18n/locale";

// Category labels only. Existing preference keys, activation and entitlements are unchanged.
export const extensionGroupLabels: Record<UiLocale,readonly [string,string,string,string,string]> = {
 ja:["映像・講義","日記・共同執筆","エンターテインメント","出版・配信","教育"],
 en:["Video & lectures","Diaries & collaboration","Entertainment","Publishing & distribution","Education"],
 ko:["영상·강의","일기·공동 집필","엔터테인먼트","출판·배포","교육"],
 "zh-CN":["视频与讲座","日记与协作写作","娱乐","出版与发行","教育"],
 "zh-TW":["影片與講座","日記與協作寫作","娛樂","出版與發行","教育"],
 es:["Vídeo y clases","Diarios y colaboración","Entretenimiento","Publicación y distribución","Educación"],
 "pt-BR":["Vídeo e aulas","Diários e colaboração","Entretenimento","Publicação e distribuição","Educação"],
 de:["Video und Vorträge","Tagebücher und Zusammenarbeit","Unterhaltung","Publikation und Verbreitung","Bildung"],
 fr:["Vidéo et cours","Journaux et collaboration","Divertissement","Publication et diffusion","Éducation"],
 it:["Video e lezioni","Diari e collaborazione","Intrattenimento","Pubblicazione e distribuzione","Istruzione"],
};
