import type {UiLocale} from "../i18n/locale";
import type {ParariTemplate} from "./defaultTemplates";
import {newsletterCopy} from "../extensions/newsletterCopy";
export function makeNewsletterTemplate(locale:UiLocale):ParariTemplate {
 const c=newsletterCopy[locale];
 return {id:"newsletter",kind:"page",title:"NEWSLETTER",description:c[0],initialTitle:c[2],ssot:["[PAGE]","title: "+c[2],"subtitle:","author:","visibility: private","sourceLocale: "+locale,"authoringSet: newsletter","workPalette: modern","","[IMAGE]","url:","imageWidth: 100","","[T]",c[3],"","[LIST] "+c[4],"- "+c[5],"","[BUTTON] "+c[6]+" |","","[T]",""].join("\n")};
}
