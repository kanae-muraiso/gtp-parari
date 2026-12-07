// Stripe is the authority for scheduled billing changes. No local billing flag or cron.
import type Stripe from "stripe";
import type {PlusInterval} from "./videoMixerPricing";
const priceId=(value:string|{id:string})=>typeof value==="string"?value:value.id;
export function readScheduledChange(schedule:Stripe.SubscriptionSchedule,now:number){
 if(schedule.status!=="active"||schedule.metadata?.parari_purpose!=="plus_interval_change")return null;
 const at=Number(schedule.metadata.parari_effective_at),amount=Number(schedule.metadata.parari_target_amount),interval=schedule.metadata.parari_target_interval;
 if(!Number.isSafeInteger(at)||at<=now||!Number.isSafeInteger(amount)||amount<=0||(interval!=="month"&&interval!=="year")||!schedule.phases.some(p=>p.start_date===at))return null;
 return {at,amount,interval};
}
export function scheduleChangePhases(schedule:Stripe.SubscriptionSchedule,currentPrice:string,targetPrice:string,end:number,target:PlusInterval,now:number):Stripe.SubscriptionScheduleUpdateParams.Phase[]{
 const phase=schedule.phases.find(p=>p.start_date===schedule.current_phase?.start_date);
 if(schedule.status!=="active"||!phase||phase.start_date>now||end<=now||phase.end_date!==end||schedule.phases.some(p=>p.start_date>=end)||phase.items.length!==1||priceId(phase.items[0].price)!==currentPrice||phase.items[0].quantity!==1)throw Error("Current phase changed; reload the contract.");
 if(phase.discounts?.length||phase.items[0].discounts?.length||phase.items[0].tax_rates?.length||phase.default_tax_rates?.length||phase.add_invoice_items?.length||phase.automatic_tax?.enabled||phase.transfer_data||phase.application_fee_percent||phase.trial_end&&phase.trial_end>now)throw Error("This contract requires manual billing review.");
 const payment=phase.default_payment_method;
 const preserve={...(payment?{default_payment_method:priceId(payment)}:{}),...(phase.collection_method?{collection_method:phase.collection_method}:{}),...(phase.metadata?{metadata:phase.metadata}:{}),proration_behavior:"none" as const};
 return [
  {...preserve,start_date:phase.start_date,end_date:end,items:[{price:currentPrice,quantity:1}]},
  {...preserve,start_date:end,duration:{interval:target,interval_count:1},billing_cycle_anchor:"phase_start",items:[{price:targetPrice,quantity:1}]}
 ];
}
