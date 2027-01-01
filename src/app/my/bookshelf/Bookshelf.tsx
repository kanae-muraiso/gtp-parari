"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";
import PublicLocaleSelect from "@/components/parari/settings/PublicLocaleSelect";
import { supabase } from "@/lib/supabaseClient";
import MyAreaHeader from "@/components/parari/navigation/MyAreaHeader";
import LibraryV2Menu from "@/components/parari/navigation/LibraryV2Menu";
import useParariExperience from "@/components/parari/hooks/useParariExperience";
import { WORKSPACE_PALETTE } from "@/components/parari/navigation/workspacePalette";
import { parseParari } from "@/lib/parariParse";
import {StepbookShelf} from "@/components/parari/stepbook/StepbookControls";
import {NewsletterReadingDot} from "@/components/parari/newsletter/NewsletterReadingControls";
import {newsletterRequest,type NewsletterCard} from "@/lib/parari/newsletter/subscriptionsClient";
import {newsletterContactHref} from "@/lib/parari/customerContacts/newsletterContactLinks";
import {newsletterContactCopy} from "@/lib/parari/customerContacts/newsletterContactCopy";
import {subscribeCopy} from "@/lib/parari/newsletter/subscribeCopy";
import {useSubscribedWorks} from "@/components/parari/workSubscriptions/useSubscribedWorks";
import {workSubscriberCopy} from "@/lib/parari/workSubscriptions/managementCopy";
import {readerListCopy} from "@/lib/parari/workSubscriptions/readerListCopy";
import {localizedHref} from "@/lib/parari/i18n/locale";
import BookshelfAnnouncements from "@/components/parari/announcements/BookshelfAnnouncements";

type Shelf = {
  follows: {author_user_id:string}[];
  stars: {work_id:string;created_at:string|null}[];
  reading: {work_id:string;state:string;updated_at:string|null}[];
  categories: {id:string;name:string}[];
  categoryItems: {category_id:string;target_kind:string;target_id:string}[];
};
type Work = {id:string;title:string|null;owner:string;content:string|null;cover_image?:string|null};
function coverOf(work:Work):string {
  if (!work.content) return work.cover_image || "";
  try {
    const parsed=parseParari(work.content);
    return parsed.bookCoverImage || parsed.pages?.[0]?.imageUrl || "";
  } catch {return "";}
}
type ShelfActivity = {book_id:string;type:string;created_at:string|null};
type ReadingWork = {work:Work;date:string|null;author:string};
type PersonalShelf = {id:string;name:string;sort_order:number};
type PersonalShelfItem = {shelf_id:string;book_id:string;sort_order:number};

async function loadShelfActivity(userId:string) {
  if (!supabase) return { rows:[] as ShelfActivity[], failed:true };
  const rows:ShelfActivity[] = [];
  const pageSize = 500;
  for (let offset=0; ;offset+=pageSize) {
    const result = await supabase.from("user_bookshelf")
      .select("book_id,type,created_at").eq("user_id",userId)
      .in("type",["shelf","read_later","viewed"])
      .order("created_at",{ascending:false}).order("id")
      .range(offset,offset+pageSize-1);
    if (result.error) return { rows, failed:true };
    const page = (result.data ?? []) as ShelfActivity[];
    rows.push(...page);
    if (page.length<pageSize) return { rows, failed:false };
  }
}

function batches(ids:string[]) {
  const result:string[][] = [];
  for (let start=0;start<ids.length;start+=100) result.push(ids.slice(start,start+100));
  return result;
}

async function loadPersonalShelves(userId:string) {
  if (!supabase) throw new Error("Missing connection");
  const {data, error} = await supabase.from("user_shelves")
    .select("id,name,sort_order").eq("user_id",userId)
    .order("sort_order").order("created_at").order("id");
  if (error) throw error;

  const shelves = (data ?? []) as PersonalShelf[];
  const groups = await Promise.all(batches(shelves.map(shelf=>shelf.id)).map(async ids=>{
    const items:PersonalShelfItem[] = [];
    const pageSize = 500;
    for (let offset=0; ;offset+=pageSize) {
      const result = await supabase!.from("user_shelf_items")
        .select("shelf_id,book_id,sort_order").in("shelf_id",ids)
        .order("sort_order").order("created_at").order("book_id").order("shelf_id")
        .range(offset,offset+pageSize-1);
      if (result.error) throw result.error;
      const page = (result.data ?? []) as PersonalShelfItem[];
      items.push(...page);
      if (page.length<pageSize) return items;
    }
  }));
  return {shelves, items:groups.flat()};
}

function ReadingShelfRow({title, items, emptyMessage, showDate, renderActions,renderBadge}: {
  title:string;
  items:ReadingWork[];
  emptyMessage:string;
  showDate?:boolean;
  renderActions?:(work:Work)=>ReactNode;
  renderBadge?:(work:Work)=>ReactNode;
}) {
  const {t,locale}=usePreferredUiLocale("ja");
  const [expanded,setExpanded] = useState(false);
  const [search,setSearch] = useState("");
  const query = search.trim().toLocaleLowerCase();
  const visible = expanded
    ? items.filter(({work,author}) => `${work.title ?? ""} ${author}`.toLocaleLowerCase().includes(query))
    : items.slice(0,5);

  return <section className="min-w-0 rounded-2xl border border-neutral-200 p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      {items.length>5 && <button type="button" aria-expanded={expanded}
        className="text-sm font-medium text-sky-800 underline underline-offset-4"
        onClick={()=>{setExpanded(!expanded);setSearch("");}}>
        {expanded?t("common.close"):t("shelf.allCount").replace("{count}",String(items.length))}
      </button>}
    </div>
    {expanded && <input type="search" aria-label={t("shelf.filterTitle").replace("{title}",()=>title)} placeholder={t("shelf.search")}
      className="mt-3 w-full rounded-lg border px-3 py-2 text-sm sm:max-w-xs"
      value={search} onChange={e=>setSearch(e.target.value)} />}
    {visible.length===0 ? <p className="mt-3 text-sm text-neutral-500">
      {query?t("shelf.noMatch"):emptyMessage}
    </p> : <ul className={`mt-3 grid gap-3 pb-2 md:grid-cols-5 ${expanded
      ? "grid-cols-2 sm:grid-cols-3"
      : "auto-cols-[42%] grid-flow-col snap-x overflow-x-auto sm:auto-cols-[29%] md:auto-cols-auto md:grid-flow-row"}`}>
      {visible.map(({work,date,author})=>{
        const cover = coverOf(work);
        const title = work.title || t("shelf.untitled");
        return <li key={work.id} className="min-w-0 snap-start">
          <Link href={`/p/${work.id}`} className="block rounded-lg hover:underline">
            <div className="mb-2 flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-sky-50 text-sky-950">
              {cover ? <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover"/> :
                <span aria-hidden="true" className="line-clamp-4 break-all px-3 text-center text-sm font-semibold">{title}</span>}
            </div>
            {renderBadge?<p className="flex items-center gap-2 break-words text-sm font-medium"><span className="min-w-0">{title}</span>{renderBadge(work)}</p>:<p className="break-words text-sm font-medium">{title}</p>}
            {author && <p className="break-words text-xs text-neutral-600">{author}</p>}
            {showDate && date && <time className="text-xs text-neutral-500" dateTime={date}>
              {new Date(date).toLocaleDateString(locale)}
            </time>}
          </Link>
          {renderActions?.(work)}
        </li>;
      })}
    </ul>}
  </section>;
}

type Author = {user_id:string;username:string|null;display_name:string|null};
const tabs = [{id:"mine",name:"shelf.mine"},{id:"authors",name:"shelf.authors"},{id:"history",name:"shelf.history"},{id:"subscriptions",name:"shelf.subscriptions"},{id:"stepbook",name:"STEPBOOK"},{id:"shelves",name:"shelf.shelves"}] as const;
type Tab = typeof tabs[number]["id"];
export default function LibraryV2Page() {
  const {t,locale}=usePreferredUiLocale("ja");
  const newsletter=subscribeCopy(locale),contact=newsletterContactCopy(locale);
  const [testIssues,setTestIssues]=useState<{id:string;title:string;issueTitle:string;sentAt:string}[]>([]);
  const [subscriptions,setSubscriptions]=useState<NewsletterCard[]>([]);
  const [subscriptionMessage,setSubscriptionMessage]=useState("");
  const { studioEnabled, loading: experienceLoading } = useParariExperience();
  const [tab,setTab] = useState<Tab>("authors");
  // The ordinary-work cards are a temporary, session-scoped projection of
  // the existing subscription management API, independent of newsletter status.
  const subscribedWorks=useSubscribedWorks(tab==="subscriptions");
  const subscriptionCopy=workSubscriberCopy(locale),subscriptionLabels=readerListCopy(locale);
  const ordinaryItems:ReadingWork[]=subscribedWorks.rows.flatMap(row=>row.title===null?[]:[{
    work:{id:row.workId,title:row.title,owner:row.authorId,content:null,cover_image:row.cover_image},date:row.registeredAt,author:row.authorName??"",
  }]);
  useEffect(()=>{if(new URLSearchParams(window.location.search).get("tab")==="subscriptions")setTab("subscriptions");},[]);
  const visibleTabs = tabs.filter(item=>item.id!=="mine" || (!experienceLoading && studioEnabled));
  useEffect(()=>{
    if (!experienceLoading && !studioEnabled && tab==="mine") setTab("authors");
  },[experienceLoading,studioEnabled,tab]);
  const [data,setData] = useState<Shelf|null>(null);
  const [works,setWorks] = useState<Work[]>([]);
  const [activity,setActivity] = useState<ShelfActivity[]>([]);
  const [activityError,setActivityError] = useState(false);
  const [workAuthors,setWorkAuthors] = useState<Author[]>([]);
  const [authors,setAuthors] = useState<Author[]>([]);
  const [me,setMe] = useState<string|null>(null);
  const [category,setCategory] = useState("");
  const [showCategoryForm,setShowCategoryForm] = useState(false);
  const [personalShelves,setPersonalShelves] = useState<PersonalShelf[]|null>(null);
  const [personalShelfItems,setPersonalShelfItems] = useState<PersonalShelfItem[]>([]);
  const [shelfName,setShelfName] = useState("");
  const [showShelfForm,setShowShelfForm] = useState(false);
  const [shelfMessage,setShelfMessage] = useState("");
  const [message,setMessage] = useState(t("common.loading"));
  const [busy,setBusy] = useState(false);
  const [categoryFilter,setCategoryFilter] = useState("");
  const requestVersion=useRef(0);
  const loadedUser=useRef<string|null|undefined>(undefined);
  function clearAccount(){
    setMe(null);setData(null);setWorks([]);setActivity([]);setAuthors([]);setWorkAuthors([]);
    setPersonalShelves(null);setPersonalShelfItems([]);setSubscriptions([]);setTestIssues([]);setCategoryFilter("");
  }
  async function load() {
    const version=++requestVersion.current;
    const current=()=>version===requestVersion.current;
    try{
    if (!supabase) {setMessage(t("shelf.missingConnection"));return;}
    const {data:{session}} = await supabase.auth.getSession();
    if(!current())return;
    if (!session) {loadedUser.current=null;clearAccount();setMessage(t("library.loginNeeded"));return;}
    if(loadedUser.current!==session.user.id){clearAccount();loadedUser.current=session.user.id;}
    setMe(session.user.id);
    void newsletterRequest().then(({response,data})=>{if(!current())return;if(response.ok){setSubscriptions(data.books);setSubscriptionMessage("");}else setSubscriptionMessage(newsletter.failure);}).catch(()=>{if(current())setSubscriptionMessage(newsletter.failure);});
    void fetch("/api/newsletter/issues",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"}).then(async res=>{if(res.ok){const data=await res.json();if(current())setTestIssues(data.tests??[]);}}).catch(()=>{if(current())setTestIssues([]);});
    const res = await fetch("/api/library-v2",{headers:{Authorization:"Bearer "+session.access_token}});
    if (!res.ok) {if(current()){setWorks([]);setMessage(t("shelf.loadFailed"));}return;}
    const shelf = await res.json() as Shelf;
    if(!current())return;
    setData(shelf);
    const authorIds = [...new Set(shelf.follows.map(x=>x.author_user_id))];
    const [own, people, {rows,failed}, personal] = await Promise.all([
      supabase.from("parari_books").select("id,title,owner,content").eq("owner",session.user.id).eq("is_deleted",false).order("updated_at",{ascending:false}).limit(200),
      authorIds.length ? supabase.from("profiles").select("user_id,username,display_name").in("user_id",authorIds) : Promise.resolve({data:[],error:null}),
      loadShelfActivity(session.user.id),
      loadPersonalShelves(session.user.id).catch(()=>null),
    ]);
    if(!current())return;
    setActivityError(failed);
    const ids = [...new Set([...shelf.stars.map(x=>x.work_id),...shelf.reading.map(x=>x.work_id),...rows.map(x=>x.book_id),...(personal?.items ?? []).map(x=>x.book_id)])];
    // Only the author's own works use the existing editor-side source path.
    // All saved/read/favorite/personal-shelf cards are a private metadata DTO.
    const saved = await Promise.all(batches(ids).map(async batch=>{
      try{
        const response=await fetch("/api/library-v2/cards",{method:"POST",cache:"no-store",
          headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
          body:JSON.stringify({workIds:batch})});
        const result=await response.json();
        if(!response.ok||!result.ok||!Array.isArray(result.cards))return null;
        return (result.cards as Omit<Work,"content">[]).map(card=>({...card,content:null}));
      }catch{return null;}
    }));
    if(!current())return;
    if (own.error || people.error) {setWorks([]);setMessage(t("shelf.partialFailed"));return;}
    const loadedWorks = [...new Map([...saved.flatMap(result=>result??[]),...(own.data??[])].map(x=>[x.id,x as Work])).values()];
    const workOwnerIds = [...new Set(loadedWorks.map(work=>work.owner))];
    const workPeople = await Promise.all(batches(workOwnerIds).map(batch=>
      supabase!.from("profiles").select("user_id,username,display_name").in("user_id",batch),
    ));
    if(!current())return;
    setWorks(loadedWorks);
    if (personal) {
      setPersonalShelves(personal.shelves);
      setPersonalShelfItems(personal.items);
      setShelfMessage("");
    } else {
      setPersonalShelves(null);
      setPersonalShelfItems([]);
      setShelfMessage(t("shelf.shelvesFailed"));
    }
    setWorkAuthors(workPeople.flatMap(result=>result.data??[]) as Author[]);
    setActivity(rows);
    setAuthors((people.data??[]) as Author[]);
    setMessage(saved.some(result=>result===null)?t("shelf.partialFailed"):"");
    }catch{if(current()){setWorks([]);setMessage(t("shelf.loadFailed"));}}
  }
  useEffect(()=>{
    void load();
    const client=supabase;
    if(!client)return;
    let timer:ReturnType<typeof setTimeout>|undefined;
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{
      const next=session?.user.id??null;
      if(loadedUser.current===next)return;
      ++requestVersion.current;loadedUser.current=next;clearAccount();
      if(timer)clearTimeout(timer);
      if(next)timer=setTimeout(()=>void load(),0);
      else setMessage(t("library.loginNeeded"));
    });
    return()=>{++requestVersion.current;if(timer)clearTimeout(timer);subscription.unsubscribe();};
  },[]);
  useEffect(()=>{
    if(tab!=="history"&&tab!=="shelves")return;
    // Re-check current rights when returning to saved works or after another
    // tab changes a subscription/visibility. Do not retain a stale grant.
    void load();
    const refresh=()=>{if(document.visibilityState==="visible")void load();};
    window.addEventListener("focus",refresh);
    window.addEventListener("parari-library-updated",refresh);
    return()=>{window.removeEventListener("focus",refresh);window.removeEventListener("parari-library-updated",refresh);};
  },[tab]);
  useEffect(()=>{
    if(tab!=="subscriptions")return;
    const refresh=()=>{if(document.visibilityState==="visible")void newsletterRequest().then(({response,data})=>{if(response.ok)setSubscriptions(data.books);}).catch(()=>{});};
    window.addEventListener("focus",refresh);
    document.addEventListener("visibilitychange",refresh);
    return ()=>{window.removeEventListener("focus",refresh);document.removeEventListener("visibilitychange",refresh);};
  },[tab]);
  async function mutate(action:string, payload:Record<string,unknown>, method:"POST"|"DELETE"="POST") {
    if (!supabase || busy) return;
    setBusy(true);
    try {
      const {data:{session}} = await supabase.auth.getSession();
      if (!session) { setMessage(t("library.loginNeeded")); return; }
      void fetch("/api/newsletter/issues",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"}).then(async res=>{if(res.ok){const data=await res.json();setTestIssues(data.tests??[]);}}).catch(()=>{setTestIssues([]);});
    const res = await fetch("/api/library-v2",{
        method,headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
        body:JSON.stringify({action,...payload}),
      });
      if (!res.ok) {
        const error = await res.json().catch(()=>({message:t("shelf.updateFailed")}));
        setMessage(error.message || t("shelf.updateFailed")); return;
      }
      setMessage(""); await load();
      return true;
    } finally {setBusy(false);}
  }
  async function addCategory(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = category.trim();
    if (name && await mutate("category",{name})) {
      setCategory("");
      setShowCategoryForm(false);
    }
  }
  async function createShelf(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = shelfName.trim();
    if (!supabase || !me || !personalShelves || !name || busy) return;
    setBusy(true);
    setShelfMessage("");
    try {
      const sortOrder = personalShelves.reduce((next,shelf)=>Math.max(next,shelf.sort_order+1),0);
      const {data,error} = await supabase.from("user_shelves")
        .insert({user_id:me,name,sort_order:sortOrder}).select("id,name,sort_order").single();
      if (error) throw error;
      setPersonalShelves(current=>[...(current ?? []),data as PersonalShelf]);
      setShelfName("");
      setShowShelfForm(false);
    } catch {
      setShelfMessage(t("shelf.createFailed"));
    } finally {
      setBusy(false);
    }
  }
  async function changeShelfItem(shelfId:string,workId:string,remove=false) {
    if (!supabase || busy || !personalShelves?.some(shelf=>shelf.id===shelfId)) return;
    const sameItem = (item:PersonalShelfItem)=>item.shelf_id===shelfId && item.book_id===workId;
    const alreadyOnShelf = personalShelfItems.some(sameItem);
    if (remove ? !alreadyOnShelf : alreadyOnShelf) return;
    setBusy(true);
    setShelfMessage("");
    try {
      const table = supabase.from("user_shelf_items");
      if (remove) {
        const {error} = await table.delete().eq("shelf_id",shelfId).eq("book_id",workId);
        if (error) throw error;
        setPersonalShelfItems(current=>current.filter(item=>!sameItem(item)));
      } else {
        const sortOrder = personalShelfItems.reduce((next,item)=>
          item.shelf_id===shelfId ? Math.max(next,item.sort_order+1) : next,0);
        const item = {shelf_id:shelfId,book_id:workId,sort_order:sortOrder};
        const {error} = await table.insert(item);
        if (error?.code==="23505") {
          await load();
        } else {
          if (error) throw error;
          setPersonalShelfItems(current=>[...current,item]);
        }
      }
    } catch {
      setShelfMessage(remove?t("shelf.removeFailed"):t("shelf.addFailed"));
    } finally {
      setBusy(false);
    }
  }
  async function cancelSubscription(bookId:string){
    if(busy)return;
    setBusy(true);setSubscriptionMessage("");
    try{
      const {response,data}=await newsletterRequest("","DELETE",{bookId});
      if(data.code==="paid"){window.location.href="/my/purchases";return;}
      if(!response.ok)throw Error("subscription cancellation failed");
      setSubscriptions(current=>current.filter(book=>book.id!==bookId));
    }catch{setSubscriptionMessage(newsletter.failure);}finally{setBusy(false);}
  }
  function subscriptionCancel(id:string){return <button type="button" disabled={busy} className="mt-2 text-xs underline disabled:opacity-50" onClick={()=>void cancelSubscription(id)}>{newsletter.unsubscribe}</button>;}
  function subscriptionSettings(id:string){
    const href=newsletterContactHref(id,"manage","/my/bookshelf?tab=subscriptions",locale);
    return href&&<a href={href} className="mt-2 block text-xs underline">{contact.settings}</a>;
  }
  function subscriptionActions(id:string){
    const card=subscriptions.find(book=>book.id===id);
    const tier=card?.subscriptionTier,billing=card?.monthlyBilling;
    let monthlyPrice:string|null=null;
    if(tier==="paid"&&billing){
      try{monthlyPrice=newsletter.monthlyPrice.replace("{price}",()=>new Intl.NumberFormat(locale,{style:"currency",currency:billing.currency}).format(billing.amount));}catch{/* optional price */}
    }
    return <>
      {(tier==="free"||tier==="paid")&&<div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className={"rounded-full px-2 py-0.5 text-xs font-medium "+(tier==="paid"?"bg-emerald-100 text-emerald-900":"bg-neutral-100 text-neutral-700")}>
          {tier==="paid"?newsletter.paidSubscription:newsletter.freeSubscription}
        </span>
        {monthlyPrice&&<span className="text-xs text-neutral-600">{monthlyPrice}</span>}
      </div>}
      {(tier==="free"||tier==="paid")&&subscriptionSettings(id)}
      {subscriptionCancel(id)}
    </>;
  }
  function shelfSelect(work:Work) {
    const options = personalShelves?.filter(shelf=>
      !personalShelfItems.some(item=>item.shelf_id===shelf.id && item.book_id===work.id));
    if (!options?.length) return null;
    return <select value="" disabled={busy} aria-label={t("shelf.addNamed").replace("{title}",()=>work.title||t("reader.work"))}
      onChange={event=>{if (event.target.value) void changeShelfItem(event.target.value,work.id);}}
      className="mt-2 w-full min-w-0 rounded-lg border px-2 py-1 text-xs">
      <option value="">{t("shelf.addShelf")}</option>
      {options.map(shelf=><option key={shelf.id} value={shelf.id}>{shelf.name}</option>)}
    </select>;
  }
  function categorySelect(kind:"author"|"work",id:string) {
    const assigned = data?.categoryItems.filter(i=>i.target_kind===kind && i.target_id===id) ?? [];
    return <div className="mt-2 flex flex-wrap gap-1">
      {data?.categories.map(c=>{
        const selected = assigned.some(i=>i.category_id===c.id);
        return <button key={c.id} type="button" disabled={busy}
          aria-pressed={selected}
          onClick={()=>void mutate("category_item",{categoryId:c.id,targetKind:kind,targetId:id},selected?"DELETE":"POST")}
          className={"rounded-full border px-2 py-1 text-xs disabled:opacity-50 "+(selected?WORKSPACE_PALETTE.library.tabActive:"bg-white")}>
          {selected?"✓ ":"＋ "}{c.name}
        </button>;
      })}
    </div>;
  }
  function organizeWork(work:Work) {
    return <>
      {categorySelect("work",work.id)}
      {shelfSelect(work)}
    </>;
  }
  function workActions(work:Work) {
    const starred = Boolean(data?.stars.some(item=>item.work_id===work.id));
    const state = data?.reading.find(item=>item.work_id===work.id)?.state ?? "";
    return <>
      <div className="mt-3 flex flex-wrap gap-2">
        <button type="button" disabled={busy} aria-pressed={starred}
          aria-label={t("shelf.favoriteNamed").replace("{title}",()=>work.title||t("reader.work"))}
          onClick={()=>void mutate("star",{workId:work.id},starred?"DELETE":"POST")}
          className="rounded-lg border px-2 py-1 text-sm disabled:opacity-50">{starred?"★":"☆"}</button>
        <select aria-label={t("shelf.readingNamed").replace("{title}",()=>work.title||t("reader.work"))} disabled={busy} value={state}
          onChange={e=>void mutate("reading",{workId:work.id,state:e.target.value},e.target.value?"POST":"DELETE")}
          className="min-w-0 rounded-lg border px-1 py-1 text-xs">
          <option value="">{t("shelf.unset")}</option>
          <option value="to_read">{t("library.later")}</option>
          <option value="reading">{t("shelf.reading")}</option>
          <option value="read">{t("reader.finished")}</option>
        </select>
      </div>
      {organizeWork(work)}
    </>;
  }
  function matchesWorkCategory(workId:string) {
    return !categoryFilter || data?.categoryItems.some(item=>item.category_id===categoryFilter && item.target_kind==="work" && item.target_id===workId);
  }
  const visibleWorks = works.filter(work=>work.owner===me && matchesWorkCategory(work.id));
  const visibleAuthors = categoryFilter ? authors.filter(a=>data?.categoryItems.some(i=>i.category_id===categoryFilter && i.target_kind==="author" && i.target_id===a.user_id)) : authors;
  const worksById = new Map(works.map(work=>[work.id,work]));
  const authorsById = new Map(workAuthors.map(author=>[author.user_id,author]));
  function readingItems(entries: {id:string;date:string|null}[], newestFirst=true):ReadingWork[] {
    const seen = new Set<string>();
    const ordered = newestFirst ? [...entries].sort((a,b)=>(b.date ?? "").localeCompare(a.date ?? "")) : entries;
    return ordered.flatMap(({id,date})=>{
      if (seen.has(id)) return [];
      seen.add(id);
      const work=worksById.get(id);
      if (!work || !matchesWorkCategory(id)) return [];
      const author=authorsById.get(work.owner);
      return [{work,date,author:author?.display_name || author?.username || ""}];
    });
  }
  const later = readingItems([
    ...activity.filter(row=>row.type!=="viewed").map(row=>({id:row.book_id,date:row.created_at})),
    ...(data?.reading ?? []).filter(row=>row.state==="to_read" || row.state==="reading").map(row=>({id:row.work_id,date:row.updated_at})),
  ]);
  const recent = readingItems(activity.filter(row=>row.type==="viewed").map(row=>({id:row.book_id,date:row.created_at})));
  const favorites = readingItems((data?.stars ?? []).map(row=>({id:row.work_id,date:row.created_at})));
  const finished = readingItems((data?.reading ?? []).filter(row=>row.state==="read").map(row=>({id:row.work_id,date:row.updated_at})));
  return <main lang={locale} className="min-h-screen bg-white">
    <div className="mx-auto max-w-4xl px-4 py-6">
      <MyAreaHeader title={t("library.shelf")} area="library"
        navigation={<LibraryV2Menu active="shelf" />} />
      <div className="mt-6">
        <div className="mb-3 flex justify-end"><PublicLocaleSelect locale={locale} inPlace/></div>
        <BookshelfAnnouncements />
        <div className="flex flex-wrap gap-2" role="tablist" aria-label={t("shelf.display")}>
          {visibleTabs.map(item=><button type="button" role="tab" aria-selected={tab===item.id} key={item.id} onClick={()=>setTab(item.id)}
            className={"rounded-full border px-3 py-2 text-sm "+(tab===item.id?WORKSPACE_PALETTE.library.tabActive:"bg-white text-neutral-800 hover:bg-emerald-50")}>{item.id==="subscriptions"?newsletter.shelf:item.id==="stepbook"?(locale==="ja"?"受講中":"Courses"):t(item.name as Exclude<typeof item.name,"shelf.subscriptions"|"STEPBOOK">)}</button>)}
        </div>
        {message && <p role="status" className="mt-5 text-sm text-neutral-600">{message}</p>}
        {shelfMessage && <p role="status" className="mt-3 text-sm text-neutral-600">{shelfMessage}</p>}
        {tab!=="subscriptions"&&tab!=="stepbook"&&<div className="mt-4 flex flex-wrap items-center gap-2">
          <label htmlFor="library-category-filter" className="text-sm">{t("shelf.category")}</label>
          <select id="library-category-filter" value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)} className="rounded-lg border px-2 py-2 text-sm">
            <option value="">{t("works.all")}</option>
            {data?.categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <button type="button" aria-expanded={showCategoryForm} aria-controls="library-create-category"
            onClick={()=>setShowCategoryForm(open=>!open)} className="rounded-lg border px-3 py-2 text-sm">{t("shelf.newCategory")}</button>
        </div>}
        <form id="library-create-category" hidden={!showCategoryForm||tab==="subscriptions"||tab==="stepbook"} onSubmit={addCategory}>
          <div className="mt-3 flex gap-2">
            <input aria-label={t("shelf.categoryName")} value={category} onChange={e=>setCategory(e.target.value)} maxLength={80}
              placeholder={t("shelf.categoryExample")} className="min-w-0 flex-1 rounded-lg border px-3 py-2" />
            <button type="submit" disabled={busy || !data || !category.trim()} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">{t("shelf.create")}</button>
          </div>
        </form>
        <section className="mt-6">
          {tab==="authors" ? <div className="grid gap-3 sm:grid-cols-2">{visibleAuthors.map(a=><div key={a.user_id} className="rounded-xl border border-neutral-200 p-4"><Link href={a.username?"/"+encodeURIComponent(a.username)+"/library":"#"} className="font-medium underline">{a.display_name||a.username||t("shelf.author")}</Link>{categorySelect("author",a.user_id)}</div>)}
            {!message && authors.length===0 && <p className="text-sm text-neutral-500">{t("shelf.noAuthors")}</p>}</div>
          : tab==="subscriptions" ? <div className="space-y-4">
            {subscriptionMessage&&<p role="status" className="text-sm text-red-700">{subscriptionMessage}</p>}
            {testIssues.length>0&&<section className="rounded-xl border border-amber-200 p-3">
              <h2 className="mb-2 text-sm font-semibold">テスト発行（未発行）</h2>
              {testIssues.map(issue=><a key={issue.id} href={`/p/${issue.id}?newsletterTest=1`} className="flex items-center gap-3 border-t border-neutral-100 py-3 text-sm"><span className="font-bold text-amber-800">TEST</span><span>{issue.title}　{issue.issueTitle}</span></a>)}
            </section>}
            <div className="flex justify-end"><Link href={localizedHref("/my/work-subscriptions",locale)} className="text-sm underline">{subscriptionLabels.title}</Link></div>
            <ReadingShelfRow title="NEWSLETTER" items={subscriptions.filter(book=>book.available!==false).map(book=>({work:{id:book.id,owner:book.owner,title:book.title,content:null,cover_image:book.cover_image},date:book.created_at??null,author:""}))} emptyMessage={newsletter.empty} renderActions={work=>subscriptionActions(work.id)} renderBadge={work=><NewsletterReadingDot status={subscriptions.find(book=>book.id===work.id)?.readingStatus}/>}/>
            {subscriptions.filter(book=>book.available===false).map(book=><div key={book.id} className="rounded-lg border p-3 text-sm text-neutral-600">{newsletter.unavailable} {subscriptionSettings(book.id)} {subscriptionCancel(book.id)}</div>)}
            {/* 2026-12-28 JST — ordinary PAGE/BOOK; same subscribed tab, no raw work content. */}
            {subscribedWorks.status==="ready"?<>
              <ReadingShelfRow title="PAGE / BOOK" items={ordinaryItems} emptyMessage={subscriptionCopy.empty}/>
              {subscribedWorks.rows.some(row=>row.title===null)&&<p role="status" className="text-sm text-neutral-600">{subscriptionCopy.unknownWork} · <Link className="underline" href={localizedHref("/my/work-subscriptions",locale)}>{subscriptionLabels.title}</Link></p>}
            </>:<section className="min-w-0 rounded-2xl border border-neutral-200 p-4 sm:p-5"><h2 className="text-lg font-semibold">PAGE / BOOK</h2><p role="status" className="mt-3 text-sm text-neutral-500">{subscribedWorks.status==="loading"?subscriptionCopy.loading:subscribedWorks.status==="signed_out"?t("library.loginNeeded"):subscriptionCopy.unavailable}</p></section>}
          </div>
          : tab==="stepbook" ? <StepbookShelf/>
          : tab==="history" ? <div className="space-y-4">
              {activityError && <p role="status" className="text-sm text-neutral-600">{t("shelf.activityFailed")}</p>}
              <ReadingShelfRow title={t("library.later")} items={later} emptyMessage={t("shelf.laterEmpty")} renderActions={organizeWork} />
              <ReadingShelfRow title={t("shelf.recent")} items={recent} emptyMessage={t("shelf.recentEmpty")} showDate renderActions={organizeWork} />
              <ReadingShelfRow title={t("library.favorite")} items={favorites} emptyMessage={t("shelf.favoriteEmpty")} renderActions={workActions} />
              {finished.length>0 && <ReadingShelfRow title={t("reader.finished")} items={finished} emptyMessage={t("shelf.finishedEmpty")} renderActions={workActions} />}
            </div>
          : tab==="shelves" ? <div className="space-y-4">
              <button type="button" disabled={!personalShelves} aria-expanded={showShelfForm} aria-controls="library-create-shelf"
                onClick={()=>setShowShelfForm(open=>!open)} className="rounded-lg border px-3 py-2 text-sm disabled:opacity-50">{t("shelf.newShelf")}</button>
              <form id="library-create-shelf" hidden={!showShelfForm} onSubmit={createShelf}>
                <div className="flex gap-2">
                  <input aria-label={t("shelf.shelfName")} value={shelfName} onChange={e=>setShelfName(e.target.value)} maxLength={80}
                    placeholder={t("shelf.shelfExample")} className="min-w-0 flex-1 rounded-lg border px-3 py-2" />
                  <button type="submit" disabled={busy || !shelfName.trim()} className="rounded-lg border px-4 py-2 text-sm disabled:opacity-50">{t("shelf.create")}</button>
                </div>
              </form>
              {personalShelves?.length===0 && <p className="text-sm text-neutral-500">{t("shelf.noShelves")}</p>}
              {personalShelves?.map(shelf=>{
                const entries = personalShelfItems.filter(item=>item.shelf_id===shelf.id).map(item=>({id:item.book_id,date:null}));
                return <ReadingShelfRow key={shelf.id} title={shelf.name} items={readingItems(entries,false)}
                  emptyMessage={categoryFilter?t("shelf.categoryEmpty"):t("shelf.shelfEmpty")}
                  renderActions={work=><>
                    {categorySelect("work",work.id)}
                    <button type="button" disabled={busy} aria-label={t("shelf.removeNamed").replace(/\{(title|shelf)\}/g,(_,key)=>key==="title"?work.title||t("reader.work"):shelf.name)}
                      onClick={()=>void changeShelfItem(shelf.id,work.id,true)} className="mt-2 text-xs underline disabled:opacity-50">{t("shelf.removeShelf")}</button>
                  </>} />;
              })}
            </div>
          : tab==="mine" && !experienceLoading && studioEnabled ? <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">{visibleWorks.map(w=><div key={w.id} className="min-w-0 rounded-xl border border-neutral-200 p-3"><Link href={"/p/"+w.id} className="block">
              <div className="mb-2 flex aspect-[3/4] items-center justify-center overflow-hidden rounded-lg bg-neutral-100">{coverOf(w) ? <img src={coverOf(w)} alt="" loading="lazy" className="h-full w-full object-cover"/> : <span className="px-3 text-center text-xs text-neutral-500">{t("shelf.noCover")}</span>}</div>
              <span className="break-words text-sm font-medium">{w.title||t("shelf.untitled")}</span></Link>{workActions(w)}</div>)}
            {!message && visibleWorks.length===0 && <p className="text-sm text-neutral-500">{t("shelf.noMatch")}</p>}</div> : null}
        </section>
      </div>
    </div>
  </main>;
}
