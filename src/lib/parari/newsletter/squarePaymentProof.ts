// 2026-12-17 JST — Validate payment evidence, not subscription ACTIVE alone.
import type {SquareSubscriptionInvoice} from "@/lib/square/api";

export function fullyPaidNewsletterInvoice(invoice:SquareSubscriptionInvoice, subscriptionId:string,customerId:string,amountMinor:number,currency:string):boolean{
  if(invoice.subscription_id!==subscriptionId||invoice.primary_recipient?.customer_id!==customerId||invoice.status!=="PAID"||!Number.isSafeInteger(amountMinor)||amountMinor<=0||!Number.isFinite(Date.parse(invoice.updated_at??"")))return false;
  const requests=invoice.payment_requests??[];
  if(!requests.length)return false;
  let expected=0,received=0;
  for(const request of requests){
    const a=request.computed_amount_money,b=request.total_completed_amount_money;
    if(a?.currency!==currency||b?.currency!==currency||!Number.isSafeInteger(a?.amount)||!Number.isSafeInteger(b?.amount)||(a.amount??-1)<0||(b.amount??-1)<(a.amount??0))return false;
    expected+=a.amount!;received+=b.amount!;
  }
  return expected===amountMinor&&received===amountMinor;
}

// Square charged_through_date is the last invoiced calendar day, not proof
// of payment. The current latest invoice must independently be fully paid.
export function newsletterPaidExpiry(through:string|null,timezone:string|null):string|null{
  if(!through||!timezone||!/^\d{4}-\d{2}-\d{2}$/.test(through))return null;
  const start=Date.parse(through+"T00:00:00Z");
  if(!Number.isFinite(start)||new Date(start).toISOString().slice(0,10)!==through)return null;
  const target=start+86400000;
  try{
    const formatter=new Intl.DateTimeFormat("en-GB",{timeZone:timezone,year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",hourCycle:"h23"});
    let result=target;
    const localTime=(value:number)=>{
      const p=Object.fromEntries(formatter.formatToParts(new Date(value)).map(part=>[part.type,part.value]));
      return Date.UTC(+p.year,+p.month-1,+p.day,+p.hour,+p.minute,+p.second);
    };
    for(let i=0;i<4;i++)result+=target-localTime(result);
    if(localTime(result)!==target)return null;
    return new Date(result).toISOString();
  }catch{return null;}
}
