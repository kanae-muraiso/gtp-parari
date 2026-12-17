import type {UiLocale} from "../i18n/locale";
import type {ParariTemplate} from "./defaultTemplates";
import {newsletterCopy,newsletterBookCopy} from "../extensions/newsletterCopy";
import {newsletterBookHeader} from "../newsletter/issues";

// The existing HTML-email PAGE template is intentionally unchanged.
export function makeNewsletterTemplate(locale:UiLocale):ParariTemplate {
 const c=newsletterCopy[locale];
 return {id:"newsletter",kind:"page",title:"NEWSLETTER",description:c[0],initialTitle:c[2],ssot:["[PAGE]","title: "+c[2],"subtitle:","author:","visibility: private","sourceLocale: "+locale,"authoringSet: newsletter","workPalette: modern","","[IMAGE]","url:","imageWidth: 100","","[T]",c[3],"","[LIST] "+c[4],"- "+c[5],"","[BUTTON] "+c[6]+" |","","[T]",""].join("\n")};
}

// A normal, empty reference BOOK. The existing BOOK editor creates the first
// issue as a private PAGE using its usual “＋ 新しい号” action.
export function makeNewsletterBookTemplate(locale:UiLocale):ParariTemplate {
 const title=newsletterCopy[locale][2];
 const source=["[BOOK]","title: "+title,"workPalette: modern","subtitle:","author:","publisher:","latestCover: true","newsletterMode: general","subscription: free","subscriptionAccess: everyone","archiveAccess: all","notification: all","readConfirmation: open","reminder: manual","frequency: weekly","publishDay: sunday","publishTime: 08:00","timezone: Asia/Tokyo","coverImage:","cover: false","titlePage: false","toc: true","workType: book","visibility: private","sourceLocale: "+locale,"renderMode: page","defaultReadingMode: paged","physicalPagination: false","",""].join("\n");
 return {id:"newsletter-book",kind:"book",title:"NEWSLETTER",description:newsletterBookCopy[locale][0],initialTitle:title,ssot:newsletterBookHeader(source)};
}
