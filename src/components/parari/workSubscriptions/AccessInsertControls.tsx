// 2026-12-29 JST — One authoring entrance; the existing BUTTON and SUBSCRIBE
// serializers and enrollment gates retain their distinct responsibilities.
"use client";
import {useEffect,useState} from "react";
import type {UiLocale} from "@/lib/parari/i18n/locale";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import {newsletterUuid} from "@/lib/parari/newsletter/subscribeSsot";
import {workSubscriptionCopy} from "@/lib/parari/workSubscriptions/copy";
import {accessButtonCopy} from "@/lib/parari/workAccess/buttonCopy";
import {useSubscriptionSession} from "./useSubscriptionSession";
import {AccessLinkControls} from "./RegistrationLinkControls";

type BookChoice={id:string;title:string;kind:"book"|"newsletter"|"stepbook";free:boolean;paid:boolean};
export type BookSubscribeChoice=(bookId:string|null,label:string)=>void;

// Ordinary / BOOK enrollment / contextual explanation / course / monthly / both.
const labels:Record<UiLocale,readonly [string,string,string,string,string,string]>={
 ja:["通常のPAGE・BOOK","NEWSLETTER・STEPBOOK・参照型BOOK","この作品は閲覧中の参照型BOOKを対象にします。","受講を開始する","月額購読する","無料・有料購読"],
 en:["Ordinary PAGE / BOOK","NEWSLETTER / STEPBOOK / reference BOOK","This work targets the reference BOOK being read.","Start learning","Subscribe monthly","Free / paid subscription"],
 ko:["일반 PAGE / BOOK","NEWSLETTER / STEPBOOK / 참조형 BOOK","이 작품은 읽고 있는 참조형 BOOK을 대상으로 합니다.","수강 시작","월간 구독","무료 / 유료 구독"],
 "zh-CN":["普通 PAGE / BOOK","NEWSLETTER / STEPBOOK / 引用型 BOOK","本作品以正在阅读的引用型 BOOK 为目标。","开始学习","按月订阅","免费／付费订阅"],
 "zh-TW":["一般 PAGE / BOOK","NEWSLETTER / STEPBOOK / 參照型 BOOK","本作品以正在閱讀的參照型 BOOK 為對象。","開始學習","按月訂閱","免費／付費訂閱"],
 es:["PAGE / BOOK normales","NEWSLETTER / STEPBOOK / BOOK de referencia","Esta obra se refiere al BOOK de referencia que se está leyendo.","Empezar el curso","Suscripción mensual","Suscripción gratuita / de pago"],
 "pt-BR":["PAGE / BOOK comuns","NEWSLETTER / STEPBOOK / BOOK de referência","Esta obra usa o BOOK de referência em leitura.","Começar o curso","Assinar mensalmente","Assinatura gratuita / paga"],
 de:["Normale PAGE / BOOK","NEWSLETTER / STEPBOOK / Referenz-BOOK","Dieses Werk bezieht sich auf das gerade gelesene Referenz-BOOK.","Kurs beginnen","Monatlich abonnieren","Kostenloses / bezahltes Abo"],
 fr:["PAGE / BOOK ordinaires","NEWSLETTER / STEPBOOK / BOOK de référence","Cette œuvre cible le BOOK de référence en cours de lecture.","Commencer le cours","S’abonner au mois","Abonnement gratuit / payant"],
 it:["PAGE / BOOK normali","NEWSLETTER / STEPBOOK / BOOK di riferimento","Quest’opera riguarda il BOOK di riferimento in lettura.","Inizia il corso","Abbonati mensilmente","Iscrizione gratuita / a pagamento"],
};
const style="block w-full rounded-md border border-neutral-300 px-2 py-1.5 text-left text-xs font-medium hover:bg-neutral-50";

function BookEnrollmentChoices({locale,onChoose}:{locale:UiLocale;onChoose:BookSubscribeChoice}){
 const c=subscribeCopy(locale),copy=workSubscriptionCopy(locale),access=accessButtonCopy[locale];
 const [, ,context,course,monthly,both]=labels[locale];
 const {token,isCurrent}=useSubscriptionSession();
 const [revision,refresh]=useState(0);
 const [result,setResult]=useState<{token:string;revision:number;books:BookChoice[]|null}|null>(null);
 useEffect(()=>{
  if(!token)return;
  let active=true;const controller=new AbortController();
  void (async()=>{
   try{
    const response=await fetch("/api/newsletter/subscriptions?author=1",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal});
    const data=await response.json();
    if(!response.ok||!Array.isArray(data.books))throw Error();
    const books:BookChoice[]=data.books.flatMap((b:unknown)=>{
     if(!b||typeof b!=="object")return [];
     const row=b as Record<string,unknown>;
     if(typeof row.id!=="string"||!newsletterUuid.test(row.id)||typeof row.title!=="string")return [];
     return [{id:row.id,title:row.title,kind:row.kind==="newsletter"||row.kind==="stepbook"?row.kind:"book",free:row.free!==false,paid:row.paid===true}];
    });
    if(active&&isCurrent(token))setResult({token,revision,books});
   }catch{if(active&&isCurrent(token))setResult({token,revision,books:null});}
  })();
  return()=>{active=false;controller.abort();};
 },[token,revision]);
 const current=result&&result.token===token&&result.revision===revision?result:null;
 const select=(book:BookChoice|null)=>{
  if(!token||!isCurrent(token))return;
  if(book&&!current?.books?.includes(book))return;
  onChoose(book?.id??null,book?.kind==="stepbook"?course:book?.paid&&!book.free?monthly:c.subscribe);
 };
 return <section className="space-y-2 text-xs" aria-label={c.choose}>
  {token!==undefined&&!token?<p role="alert">{copy.failed}</p>:<>
   <button type="button" disabled={!token} className={style} onClick={()=>select(null)}>{c.thisBook}</button>
   <p className="text-neutral-600">{context}</p>
   {!current?<p role="status">{copy.loading}</p>:current.books===null?<p role="alert">{copy.failed}</p>:current.books.map(book=><button type="button" key={book.id} className={style} onClick={()=>select(book)}>
    {book.title} · {book.kind==="stepbook"?"STEPBOOK":book.kind==="newsletter"?"NEWSLETTER":"BOOK"}
    {book.kind==="stepbook"?" · "+course:book.paid?" · "+(book.free?both:monthly):book.free?" · "+c.subscribe:""}
   </button>)}
   <button type="button" className={style} disabled={!token} onClick={()=>refresh(v=>v+1)}>{access.refresh}</button>
  </>}
 </section>;
}

export function AccessInsertControls({locale,onChoose,onBookChoose}:{locale:UiLocale;onChoose?:(url:string,label:string)=>void;onBookChoose?:BookSubscribeChoice}){
 const [kind,setKind]=useState<"ordinary"|"book"|null>(null);
 const [ordinary,book]=labels[locale];
 // Nested panels and non-newsletter panel sets retain the ordinary selector.
 if(!onBookChoose)return onChoose?<AccessLinkControls locale={locale} onChoose={onChoose}/>:null;
 if(!onChoose)return <BookEnrollmentChoices locale={locale} onChoose={onBookChoose}/>;
 return <div className="space-y-2">
  <button type="button" className={style} aria-expanded={kind==="ordinary"} onClick={()=>setKind(k=>k==="ordinary"?null:"ordinary")}>{ordinary}</button>
  {kind==="ordinary"&&<AccessLinkControls locale={locale} onChoose={onChoose}/>}
  <button type="button" className={style} aria-expanded={kind==="book"} onClick={()=>setKind(k=>k==="book"?null:"book")}>{book}</button>
  {kind==="book"&&<BookEnrollmentChoices locale={locale} onChoose={onBookChoose}/>}
 </div>;
}
