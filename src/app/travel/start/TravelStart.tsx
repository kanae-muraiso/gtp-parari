// src/app/travel/start/TravelStart.tsx
// 2027-01-01 JST — PART: Travel-specific continuation using existing auth and STUDIO activation.
// No work creation, upload, auth email transmission, or activation on page visit.
"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import useParariExperience from "@/components/parari/hooks/useParariExperience";
import { activateStudioForCurrentUser } from "@/lib/parari/workspace/activateStudio";
import { primaryButton, travelLoginPath, travelPhotoPath } from "../shared";

export default function TravelStart(){
  const router=useRouter();
  const {studioEnabled,loading}=useParariExperience();
  const [auth,setAuth]=useState<"checking"|"anonymous"|"ready"|"failed">("checking");
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  useEffect(()=>{
    let alive=true;
    if(!supabase){setAuth("failed");return;}
    void supabase.auth.getSession().then(({data,error})=>{
      if(alive)setAuth(error?"failed":data.session?"ready":"anonymous");
    }).catch(()=>{if(alive)setAuth("failed");});
    return ()=>{alive=false;};
  },[]);
  async function start(){
    if(busy||loading||auth!=="ready"||!supabase)return;
    setBusy(true);setError("");
    try{
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user){router.push(travelLoginPath);return;}
      // Only a deliberate click on the explicit activation button enables STUDIO.
      if(!studioEnabled)await activateStudioForCurrentUser();
      router.push(travelPhotoPath);
    }catch{
      setError("旅行記の作成画面を開けませんでした。通信状態を確認し、もう一度お試しください。");
    }finally{setBusy(false);}
  }
  if(auth==="checking")return <p role="status" className="text-sm">ログイン状態を確認しています…</p>;
  if(auth==="failed")return <div><p role="alert" className="text-sm text-red-800">接続を確認できませんでした。</p><Link className={primaryButton+" mt-4"} href={travelLoginPath}>登録・ログイン画面へ</Link></div>;
  if(auth==="anonymous")return <div><p className="text-sm leading-7 text-[#405849]">まず無料アカウントで登録・ログインしてください。メールの案内に従うと、この画面に戻って旅行記を作れます。</p><Link href={travelLoginPath} className={primaryButton+" mt-5 w-full"}>無料登録・ログイン →</Link><p className="mt-3 text-xs leading-6 text-[#52695c]">この操作だけで作品の作成や有料契約は行いません。</p></div>;
  if(loading)return <p role="status" className="text-sm">STUDIOの利用状態を確認しています…</p>;
  return <div><p className="text-sm leading-7 text-[#405849]">{studioEnabled?"準備ができました。写真を選んで旅行記を作りましょう。":"旅行記を作成するため、無料の制作機能（STUDIO）を有効にします。有料契約は行いません。"}</p><button type="button" className={primaryButton+" mt-5 w-full disabled:opacity-60"} disabled={busy} onClick={()=>void start()}>{busy?"準備中…":studioEnabled?"写真を選ぶ →":"STUDIOを有効にして写真を選ぶ →"}</button>{error&&<p role="alert" className="mt-4 text-sm text-red-800">{error}</p>}</div>;
}
