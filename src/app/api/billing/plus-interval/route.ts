import {NextRequest,NextResponse} from "next/server";
import type Stripe from "stripe";
import {stripe,stripeConfigured} from "@/lib/billing/stripe";
import {supabaseAdmin} from "@/lib/billing/supabaseAdmin";
import {getUserBillingByUserId,getPlanFromPriceId} from "@/lib/billing/supabaseBilling";
import {videoCheckoutPrice,videoPriceAmount,type PlusInterval,type VideoCurrency} from "@/lib/billing/videoMixerPricing";
import {scheduleChangePhases,readScheduledChange} from "@/lib/billing/plusIntervalSchedule";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
const reply=(body:object,status=200)=>NextResponse.json(body,{status,headers});
const id=(x:string|{id:string}|null|undefined)=>typeof x==="string"?x:x?.id??null;
const own=(s:Stripe.SubscriptionSchedule)=>s.metadata?.parari_purpose==="plus_interval_change";
const now=()=>Math.floor(Date.now()/1000);
async function handle(request:NextRequest,mutate:boolean){
 try{
  const token=request.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token)return reply({error:"UNAUTHORIZED"},401);
  const {data:{user},error}=await supabaseAdmin.auth.getUser(token);
  if(error||!user)return reply({error:"UNAUTHORIZED"},401);
  const billing=await getUserBillingByUserId(user.id);
  if(!stripeConfigured||!billing?.stripe_customer_id||!billing.stripe_subscription_id||billing.plan!=="plus")return reply({eligible:false});
  const sub=await stripe.subscriptions.retrieve(billing.stripe_subscription_id);
  const item=sub.items.data[0],price=item?.price;
  if(id(sub.customer)!==billing.stripe_customer_id||!price||sub.items.has_more||sub.items.data.length!==1||getPlanFromPriceId(price.id)!=="plus")return reply({eligible:false});
  const currency=price.currency as VideoCurrency,interval=price.recurring?.interval as PlusInterval;
  if(!["jpy","usd"].includes(currency)||!["month","year"].includes(interval)||price.recurring?.interval_count!==1)return reply({eligible:false});
  const end=item.current_period_end;
  if(!Number.isSafeInteger(end)||end<=now())return reply({eligible:false});
  const target:PlusInterval=interval==="month"?"year":"month";
  const targetId=videoCheckoutPrice(currency,process.env,target);
  const scheduleId=id(sub.schedule);
  let schedule=scheduleId?await stripe.subscriptionSchedules.retrieve(scheduleId):null;
  if(schedule&&(id(schedule.customer)!==billing.stripe_customer_id||id(schedule.subscription)!==sub.id))return reply({error:"SCHEDULE_MISMATCH"},409);
  const pending=schedule&&own(schedule)?readScheduledChange(schedule,now()):null;
  const simple=sub.status==="active"&&!sub.cancel_at_period_end&&!sub.cancel_at&&!sub.pause_collection&&!sub.pending_update&&sub.collection_method==="charge_automatically"&&item.quantity===1&&!sub.discounts?.length&&!item.discounts?.length&&!sub.default_tax_rates?.length&&!item.tax_rates?.length&&!sub.automatic_tax?.enabled&&!sub.transfer_data&&!sub.application_fee_percent&&!sub.trial_end;
  // Historical ended trials are safe; reject only an ongoing trial, not the historical timestamp.
  const allowed=(simple||sub.status==="active"&&Boolean(sub.trial_end&&sub.trial_end<=now())&&!sub.cancel_at_period_end&&!sub.cancel_at&&!sub.pause_collection&&!sub.pending_update&&sub.collection_method==="charge_automatically"&&item.quantity===1&&!sub.discounts?.length&&!item.discounts?.length&&!sub.default_tax_rates?.length&&!item.tax_rates?.length&&!sub.automatic_tax?.enabled&&!sub.transfer_data&&!sub.application_fee_percent);
  const canChange=Boolean(allowed&&targetId&&(!schedule||own(schedule)&&schedule.status==="active"&&!pending));
  const state={eligible:true,interval,currency,amount:price.unit_amount,periodEnd:end,target,targetAmount:videoPriceAmount(currency,target),canChange,pending:pending?{interval:pending.interval,at:pending.at,amount:pending.amount}:null,canCancel:!!pending&&pending.at>now()};
  if(!mutate)return reply(state);
  const body=await request.json().catch(()=>null);
  if(!body||body.expectedEnd!==end)return reply({error:"STALE_CONTRACT"},409);
  if(body.action==="cancel"){
   if(!schedule||!own(schedule)||!pending||pending.at<=now()||body.expectedAt!==pending.at)return reply({error:"NO_PENDING_CHANGE"},409);
   // Release, never cancel: releasing leaves the existing subscription intact.
   await stripe.subscriptionSchedules.release(schedule.id,{preserve_cancel_date:true});
   return reply({ok:true});
  }
  if(body.action!=="schedule"||body.interval!==target||body.amount!==state.targetAmount||!canChange||!targetId)return reply({error:"CHANGE_UNAVAILABLE"},409);
  const next=await stripe.prices.retrieve(targetId);
  if(!next.active||next.livemode!==price.livemode||next.currency!==currency||id(next.product)!==id(price.product)||next.type!=="recurring"||next.recurring?.interval!==target||next.recurring.interval_count!==1||next.unit_amount!==state.targetAmount)return reply({error:"PRICE_MISMATCH"},409);
  let created=false;
  if(!schedule){
   // Only from_subscription is supplied on migration; phase update is a second operation.
   schedule=await stripe.subscriptionSchedules.create({from_subscription:sub.id});
   created=true;
  }
  try{
   const phases=scheduleChangePhases(schedule,price.id,next.id,end,target,now());
   await stripe.subscriptionSchedules.update(schedule.id,{end_behavior:"release",proration_behavior:"none",metadata:{parari_purpose:"plus_interval_change",parari_target_interval:target,parari_target_amount:String(state.targetAmount),parari_effective_at:String(end)},phases});
   return reply({ok:true,interval:target,at:end,amount:state.targetAmount});
  }catch(error){
   if(created){
    // A lost response may mean the update succeeded. Inspect before releasing.
    try{const actual=await stripe.subscriptionSchedules.retrieve(schedule.id);if(!own(actual)&&actual.status==="active"&&id(actual.subscription)===sub.id)await stripe.subscriptionSchedules.release(actual.id,{preserve_cancel_date:true});}catch{/* Do not guess or cancel on an ambiguous response. */}
   }
   throw error;
  }
 }catch(error){console.error("[plus interval] failed",error instanceof Error?error.message:"unknown");return reply({error:"CHANGE_FAILED"},503);}
}
export async function GET(request:NextRequest){return handle(request,false);}
export async function POST(request:NextRequest){return handle(request,true);}
