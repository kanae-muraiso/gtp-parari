import {translate,type MessageKey} from "../i18n/messages";
import type {UiLocale} from "../i18n/locale";
import type {ParariTemplate} from "./defaultTemplates";
const titles:Record<string,MessageKey>={"page-basic":"create.newPage","book-basic":"create.newBook","web-basic":"create.newWeb","video-composition":"create.newVideo",lecture:"create.newLecture","collaboration-book":"create.newCollaboration"};
export function localizeTemplate(template:ParariTemplate,locale:UiLocale):ParariTemplate{
 const key=titles[template.id];if(!key)return template;
 const initialTitle=translate(locale,key);
 const ssot=template.ssot.replace(/^(\s*title:\s*)[^\r\n]*/m,(_match,prefix)=>prefix+initialTitle)
  .replace(/本文を書いてください。/g,()=>translate(locale,"create.bodyPrompt"))
  .replace(/ホームページの内容を書いてください。/g,()=>translate(locale,"create.webBodyPrompt"));
 return {...template,initialTitle,ssot};
}
export function createErrorKey(code:unknown,status?:number):MessageKey{
 if(code==="COLLABORATION_REQUIRES_PLUS")return "diary.plusRequired";
 if(code==="VIDEO_LIMIT_REACHED")return "create.freeLimit";
 if(code==="USERNAME_REQUIRED_FOR_WEB")return "create.usernameRequired";
 if(code==="INVALID_WEB_SLUG"||code==="WEB_SLUG_ALREADY_USED")return "create.webUnavailable";
 if(typeof code==="string"&&code.endsWith("_LIMIT_REACHED"))return "create.limitReached";
 if(status===401)return "library.loginNeeded";
 return "create.createFailed";
}
