// Shared VIDEO entitlement. Account creation is a trusted Auth timestamp;
// user-editable metadata is never used to authorize paid features.
import {getEffectivePlan,type BillingLike} from "./plan";
export const VIDEO_TRIAL_MS=30*86400000;
export type VideoAccess={kind:"paid"|"monitor"|"trial"|"free";expiresAt:number|null;allowed:boolean};
export function getVideoAccess(billing:BillingLike|null|undefined,isMonitor:boolean,createdAt:string|null|undefined,now=Date.now()):VideoAccess{
 if(isMonitor)return {kind:"monitor",expiresAt:null,allowed:true};
 if(getEffectivePlan(billing)!=="free")return {kind:"paid",expiresAt:null,allowed:true};
 // An ended or delinquent paid contract must not create a new trial.
 if(billing?.plan&&billing.plan!=="free"||["past_due","unpaid","canceled","incomplete","paused"].includes(String(billing?.billing_status)))return {kind:"free",expiresAt:null,allowed:false};
 const registered=Date.parse(createdAt??"");
 const expires=registered+VIDEO_TRIAL_MS;
 if(Number.isFinite(registered)&&registered<=now&&expires>now)return {kind:"trial",expiresAt:expires,allowed:true};
 return {kind:"free",expiresAt:null,allowed:false};
}
export function videoOfflineExpiry(access:VideoAccess,now=Date.now()){
 return access.allowed?Math.min(now+VIDEO_TRIAL_MS,access.expiresAt??Infinity):0;
}
