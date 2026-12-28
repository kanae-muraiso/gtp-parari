// A derived eligibility predicate, not a new policy store. The existing
// parari_books visibility and parari_work_subscription_policies are authoritative.
type Visibility = {visibility?:string|null;is_public?:boolean|null};
export function isPrivateSubscriptionWork(work:Visibility) {
 return work.visibility==="private"&&work.is_public===false;
}
export function acceptsNewWorkSubscription(work:Visibility,policy:{mode:string;enabled:boolean}) {
 return policy.enabled&&policy.mode==="subscriber_only"&&isPrivateSubscriptionWork(work);
}
// Historical public subscriptions may be managed, never newly enrolled.
export function isLegacyPublicSubscription(work:Visibility,policy:{mode:string;enabled:boolean}) {
 return policy.enabled&&policy.mode==="public_opt_in"&&["public","unlisted"].includes(work.visibility??"");
}
