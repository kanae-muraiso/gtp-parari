// 2026-12-28 JST | PART: links to the existing customer MESSAGE inbox.
export const CUSTOMER_CONTEXTS=["work_subscription","newsletter_subscription","work_purchase"] as const;
export type CustomerContext=typeof CUSTOMER_CONTEXTS[number];
export const isCustomerContext=(v:unknown):v is CustomerContext=>typeof v==="string"&&(CUSTOMER_CONTEXTS as readonly string[]).includes(v);
export const MESSAGE_UUID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export function customerMessageHref(kind:CustomerContext,id:string,readerId?:string|null){
 const p=new URLSearchParams({contextType:kind,contextId:id});
 if(readerId)p.set("readerId",readerId);
 return "/my/messages?"+p.toString();
}
