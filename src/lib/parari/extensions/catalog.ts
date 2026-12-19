import {UI_LOCALES} from "../i18n/locale";
// Public product catalog. UI extension installation is independent from this list.
// Add a tool only when its landing page and membership entry are implemented.
export const extensionCatalog = [
 { id:"video-mixer", name:"VIDEO MIXER", path:"/video-mixer", ogp:"/ogp/video-mixer-ogp.jpg", alt:"VIDEO MIXER by PARARI — two videos, one rhythm", descriptionKey:"extensions.videoMixer.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"lecture", name:"LECTURE", path:"/lecture", ogp:"/lecture/opengraph-image", alt:"LECTURE by PARARI — slides, audio and notes", descriptionKey:"extensions.lecture.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"calendar-panel", name:"CALENDAR PANEL", path:"/calendar-panel", ogp:"/calendar-panel/opengraph-image", alt:"CALENDAR PANEL by PARARI — Every day, a new page", descriptionKey:"diary.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"collaboration", name:"COLLABORATION", path:"/collaboration", ogp:"/collaboration/opengraph-image", alt:"COLLABORATION by PARARI — Write together", descriptionKey:"extensions.collaboration.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"exchange-diary", name:"EXCHANGE DIARY", path:"/exchange-diary", ogp:"/exchange-diary/opengraph-image", alt:"EXCHANGE DIARY by PARARI — Your pages, one shared book", descriptionKey:"diary.exchangeDescription", languages:UI_LOCALES.map(x=>x.code) },
 { id:"game", name:"GAME PANEL", path:"/game", ogp:"/game/opengraph-image", alt:"GAME PANEL by PARARI — Nine classic games", descriptionKey:"extensions.game.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"fortune", name:"FORTUNE PANEL", path:"/fortune", ogp:"/fortune/opengraph-image", alt:"FORTUNE PANEL by PARARI — Nine interactive fortunes", descriptionKey:"extensions.fortune.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"multilingual", name:"MULTILINGUAL", path:"/multilingual", ogp:"/multilingual/opengraph-image", alt:"MULTILINGUAL by PARARI — One PAGE, ten languages", descriptionKey:"extensions.multilingual.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"english-teacher", name:"ENGLISH TEACHER", path:"/english-teacher", ogp:"/english-teacher/opengraph-image", alt:"ENGLISH TEACHER by PARARI — lessons, homework and progress", descriptionKey:"extensions.englishTeacher.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"stepbook", name:"STEPBOOK", path:"/stepbook", ogp:"/stepbook/opengraph-image", alt:"STEPBOOK by PARARI — Step-by-step learning", descriptionKey:"extensions.stepbook.description", languages:UI_LOCALES.map(x=>x.code) },
 { id:"newsletter", name:"NEWSLETTER", path:"/newsletter", ogp:"/newsletter/opengraph-image", alt:"NEWSLETTER by PARARI — Publish issues for subscribers", descriptionKey:"extensions.newsletter.description", languages:UI_LOCALES.map(x=>x.code) },
] as const;
