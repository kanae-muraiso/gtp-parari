// UI preferences only. Entitlements and ownership remain server enforced.
export const extensionSetup={
 "video-mixer":{key:"parari_extension_video_mixer",path:"/video-mixer",name:"VIDEO MIXER",paid:false},
 lecture:{key:"parari_extension_lecture",path:"/lecture",name:"LECTURE",paid:false},
 "calendar-panel":{key:"parari_extension_calendar_page",path:"/calendar-panel",name:"CALENDAR PANEL",paid:false},
 collaboration:{key:"parari_extension_collaboration",path:"/collaboration",name:"COLLABORATION",paid:true},
 "exchange-diary":{key:"parari_extension_exchange_diary",path:"/exchange-diary",name:"EXCHANGE DIARY",paid:true},
 multilingual:{key:"parari_extension_multilingual",path:"/multilingual",name:"MULTILINGUAL",paid:false},
 game:{key:"parari_extension_game",path:"/game",name:"GAME PANEL",paid:false},
 fortune:{key:"parari_extension_fortune",path:"/fortune",name:"FORTUNE PANEL",paid:false},
 stepbook:{key:"parari_extension_stepbook",path:"/stepbook",name:"STEPBOOK",paid:false},
 newsletter:{key:"parari_extension_newsletter",path:"/newsletter",name:"NEWSLETTER",paid:false},
} as const;
export type ExtensionId=keyof typeof extensionSetup;
export function isExtensionId(v:unknown):v is ExtensionId{return typeof v==="string"&&Object.prototype.hasOwnProperty.call(extensionSetup,v);}
export function extensionStartHref(id:ExtensionId,lang:string){return "/extension/start?extension="+encodeURIComponent(id)+"&lang="+encodeURIComponent(lang);}
export function extensionUpgradeHref(id:ExtensionId,lang:string){return "/extension/upgrade?extension="+encodeURIComponent(id)+"&lang="+encodeURIComponent(lang);}
export function extensionCreationHref(id:ExtensionId,local=false){return (local?"/my/video-mixer/new":"/editor/new")+"?extension="+encodeURIComponent(id)+"#extensions";}
export function extensionCheckoutReturn(origin:string,id:ExtensionId,lang:string){const root=origin+extensionStartHref(id,lang);return {success:root+"&checkout=success&session_id={CHECKOUT_SESSION_ID}",cancel:origin+extensionUpgradeHref(id,lang)+"&checkout=cancel"};}
