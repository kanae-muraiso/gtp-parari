import type {SubscriberRow} from "./managementServer";
// Quote every cell, escape quotes, and neutralize spreadsheet formula prefixes.
// A verified email can legally begin with +, -, = etc.; retain it as text.
export function safeCsvCell(value:string):string{
 const clean=value.replace(/[\r\n\u0000]/g," ");
 const safe=/^[\s\uFEFF]*[=+\-@\t＝＋－＠]/u.test(clean)||/^[\t\r\n]/.test(value)?"'"+clean:clean;
 return '"'+safe.replace(/"/g,'""')+'"';
}
export function marketingSubscriberCsv(rows:SubscriberRow[]):string{
 const header=["email","registered_at","marketing_consented_at"];
 const records=rows.filter(row=>row.marketing==="allowed"&&row.email&&row.marketingConsentedAt)
   .map(row=>[row.email!,row.registeredAt,row.marketingConsentedAt!]);
 return "\uFEFF"+[header,...records].map(row=>row.map(safeCsvCell).join(",")).join("\r\n")+"\r\n";
}
