// 2026-12-27 JST — PART: read-only derived relationship DTOs.
// The underlying feature records remain the only source of truth.
export const CONTACT_RELATION_PAGE_SIZE=25;
export const RELATION_KINDS=["newsletter","application","purchase","contract"] as const;
export type RelationKind=typeof RELATION_KINDS[number];
export type NewsletterContact={kind:"newsletter";readerId:string;email:string;registeredAt:string;tier:"free"|"paid";marketing:"allowed"|"not_allowed"};
export type ApplicationContact={kind:"application";recordId:string;readerId:string|null;status:string;paymentStatus:string;registeredAt:string;contactPurpose:"application_only"};
export type CommerceContact={kind:"purchase"|"contract";recordId:string;readerId:string;status:string;registeredAt:string;confirmedAt:string|null;entitlementActive:boolean;contactPurpose:"transaction_only"};
export type ContactRelationship=NewsletterContact|ApplicationContact|CommerceContact;
export type RelationshipPage={kind:RelationKind;source:{id:string;title:string};offset:number;pageSize:number;
 // Newsletter total is the candidate receipt count, not the number of currently
 // valid/shareable people. Other kinds count the scoped source records.
 candidateTotal:number;rows:ContactRelationship[]};
