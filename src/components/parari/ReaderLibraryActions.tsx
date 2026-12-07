"use client";

import React from "react";
import {usePreferredUiLocale} from "@/components/parari/settings/PreferredUiLocale";

import Link from "next/link";
import BookSaveButton from "./BookSaveButton";
import { supabase } from "@/lib/supabaseClient";
import {useRouter} from "next/navigation";

type Props = {workId:string;ownerId:string|null};
export default function ReaderLibraryActions({workId,ownerId}:Props){
 const {t,locale}=usePreferredUiLocale("ja");
 const [userId,setUserId]=React.useState<string|null>(null);
 const router=useRouter();
 const completedIntent=React.useRef(false);
 const [starred,setStarred]=React.useState(false);
 const [following,setFollowing]=React.useState(false);
 const [username,setUsername]=React.useState<string|null>(null);
 const [busy,setBusy]=React.useState(false);
 const [message,setMessage]=React.useState("");
 React.useEffect(()=>{
  let active=true;
  async function load(){
   if(!supabase)return;
   const {data:{user}}=await supabase.auth.getUser();
   if(!active)return;
   setUserId(user?.id??null);
   if(ownerId){
    const {data:p}=await supabase.from("profiles").select("username").eq("user_id",ownerId).maybeSingle();
    if(active)setUsername(p?.username??null);
   }
   if(!user)return;
   const [stars,follows]=await Promise.all([
    supabase.from("parari_work_stars").select("work_id").eq("user_id",user.id).eq("work_id",workId).maybeSingle(),
    ownerId?supabase.from("parari_author_follows").select("author_user_id").eq("follower_user_id",user.id).eq("author_user_id",ownerId).maybeSingle():Promise.resolve({data:null}),
   ]);
   if(!active)return;
   setStarred(Boolean(stars.data));setFollowing(Boolean(follows.data));
  }
  void load();return()=>{active=false;};
 },[workId,ownerId]);
 async function change(action:"star"|"follow",enabled:boolean){
  if(!supabase||busy)return;
  if(!userId){
   const returnTo=window.location.pathname+window.location.search+window.location.hash;
   const query=new URLSearchParams({action:action==="follow"?"follow":"star",workId});
   if(action==="follow"&&ownerId)query.set("authorId",ownerId);
   query.set("lang",locale);
   window.location.href="/join/library?"+query.toString();return;
  }
  setBusy(true);setMessage("");
  try{
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){setMessage(t("library.loginNeeded"));return;}
   const payload=action==="follow"?{action,authorId:ownerId}:{action,workId};
   const res=await fetch("/api/library-v2",{
    method:enabled?"POST":"DELETE",
    headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
    body:JSON.stringify(payload),
   });
   if(!res.ok){setMessage(t("library.saveFailed"));return;}
   if(action==="star")setStarred(enabled);
   if(action==="follow")setFollowing(enabled);
  }finally{setBusy(false);}
 }
 React.useEffect(()=>{
  const refresh=async()=>{
   if(!supabase||!userId)return;
   const [stars,follows]=await Promise.all([
    supabase.from("parari_work_stars").select("work_id").eq("user_id",userId).eq("work_id",workId).maybeSingle(),
    ownerId?supabase.from("parari_author_follows").select("author_user_id").eq("follower_user_id",userId).eq("author_user_id",ownerId).maybeSingle():Promise.resolve({data:null}),
   ]);
   setStarred(Boolean(stars.data));setFollowing(Boolean(follows.data));
  };
  window.addEventListener("parari-library-updated",refresh);
  return()=>window.removeEventListener("parari-library-updated",refresh);
 },[userId,ownerId,workId]);
 React.useEffect(()=>{
  if(completedIntent.current||!userId||!ownerId||new URLSearchParams(window.location.search).get("followAuthor")!==ownerId||!supabase)return;
  completedIntent.current=true;
  let alive=true;
  async function complete(){
   const {data:{session}}=await supabase!.auth.getSession();
   if(!session||!alive)return;
   const response=await fetch("/api/library-v2",{
    method:"POST",headers:{"Content-Type":"application/json",Authorization:"Bearer "+session.access_token},
    body:JSON.stringify({action:"follow",authorId:ownerId}),
   });
   if(!alive)return;
   if(response.ok){setFollowing(true);setMessage(t("library.followDone"));}
   else setMessage(t("library.followFailed"));
   router.replace(window.location.pathname,{scroll:false});
  }
  void complete();return()=>{alive=false;};
 },[userId,ownerId,router]);
 const button="rounded-full border border-neutral-300 bg-white px-3 py-2 text-sm font-medium text-neutral-900 disabled:opacity-50";
 return <div className="mx-auto w-full max-w-[620px] rounded-2xl border border-neutral-200 bg-neutral-50 px-4 py-6">
  <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-center gap-3">
   <BookSaveButton bookId={workId} type="read_later" idleLabel="あとで読む" activeLabel={t("library.laterSaved")} appearance="light" />
   <button type="button" className={button} disabled={busy} aria-pressed={starred} onClick={()=>void change("star",!starred)}>{starred?"★ "+t("library.favoriteSaved"):"☆ "+t("library.favorite")}</button>
   {ownerId && ownerId!==userId&&<button type="button" className={button} disabled={busy} aria-pressed={following} onClick={()=>void change("follow",!following)}>{following?"♡ "+t("library.following"):"♡ "+t("library.follow")}</button>}
   {following&&username&&<Link href={"/"+encodeURIComponent(username)+"/library"} className="text-sm underline">{t("library.authorShelf")}</Link>}
   <Link href="/my/bookshelf" className="text-sm underline">LIBRARY</Link>
  </div>
  {message&&<p role="status" className="mx-auto mt-2 max-w-5xl text-sm text-red-700">{message}</p>}
 </div>;
}
