import {multilingualCopy} from "../extensions/multilingualCopy";
import {fortuneDescriptions} from "./fortuneDescriptions";
import type {UiLocale} from "./locale";
import en from "./messages/en";
import ja from "./messages/ja";
import ko from "./messages/ko";
import zhCN from "./messages/zh-CN";
import zhTW from "./messages/zh-TW";
import es from "./messages/es";
import ptBR from "./messages/pt-BR";
import de from "./messages/de";
import fr from "./messages/fr";
import it from "./messages/it";
export type MessageKey=keyof typeof en | 'extensions.fortune.description' | 'extensions.multilingual.description';
export const dictionaries:Record<UiLocale,Partial<Record<MessageKey,string>>>={en,ja,ko,"zh-CN":zhCN,"zh-TW":zhTW,es,"pt-BR":ptBR,de,fr,it};
for(const code of Object.keys(fortuneDescriptions) as UiLocale[]) dictionaries[code]={...dictionaries[code], 'extensions.fortune.description':fortuneDescriptions[code]};
for(const code of Object.keys(multilingualCopy) as UiLocale[]) dictionaries[code]={...dictionaries[code], 'extensions.multilingual.description':multilingualCopy[code][0]};
export function translate(locale:UiLocale,key:MessageKey):string{return dictionaries[locale][key]??dictionaries.en[key]??"";}
