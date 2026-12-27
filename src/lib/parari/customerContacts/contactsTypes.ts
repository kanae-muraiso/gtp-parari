// src/lib/parari/customerContacts/contactsTypes.ts
// 2026-12-27 JST — PART: derived CONTACT presentation only.
export const CONTACT_KINDS=["work","newsletter","application","purchase","contract"] as const;
export type ContactKind=typeof CONTACT_KINDS[number];
export type ContactFilter="all"|"marketing"|"guest"|ContactKind;
export const CONTACT_FILTERS=["all","marketing","guest",...CONTACT_KINDS] as const;
export const CONTACT_PAGE_SIZE=25;
// Operational scan safety only, NOT pricing, enrollment or customer quotas.
export const CONTACT_SCAN_LIMIT=1000;
export const CONTACT_SOURCE_LIMIT=250;
export type ContactFact={kind:ContactKind;sourceId:string;title:string;registeredAt:string;status:string;recordRef?:string;entitlementActive?:boolean;paymentStatus?:string;confirmedAt?:string|null;messageHref?:string};
export type ContactRow={key:string;guest:boolean;email:string|null;marketing:boolean;firstAt:string;latestAt:string;relations:ContactFact[]};
export type ContactSummary={registeredCustomers:number;guestRecords:number;marketingCustomers:number;byKind:Record<ContactKind,number>};
export type ContactList={summary:ContactSummary;rows:ContactRow[];total:number;offset:number;pageSize:number};
export type ReaderNewsletterPreference={bookId:string;authorId:string|null;subscribed:boolean;title:string|null;authorName:string|null;registeredAt:string;shareValid:boolean;paid:boolean};
