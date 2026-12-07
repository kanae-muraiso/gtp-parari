"use client";
import {useEffect,useState} from "react";
import {loadLocalProject} from "@/lib/parari/personal-storage/localMedia";
import {useUiLanguage} from "@/components/parari/settings/UiLanguage";
export default function VideoStorageStatus({ownerId,workId}:{ownerId:string;workId:string}){
 const {t}=useUiLanguage();
 const [status,setStatus]=useState<"checking"|"none"|"source"|"export"|"error">("checking");
 useEffect(()=>{let live=true;setStatus("checking");void loadLocalProject({ownerId,workId}).then(p=>{if(live)setStatus(p?.assets.export?"export":p&&Object.keys(p.assets).length?"source":"none");}).catch(()=>{if(live)setStatus("error");});return()=>{live=false;};},[ownerId,workId]);
 return <span className="text-[11px] text-neutral-600" title={t("素材は保存したブラウザ・サイトにのみあります。別のURLでは共有されません。","Media belongs to the browser and site where it was saved; other URLs do not share it.")}>{status==="checking"?t("端末内確認中","Checking local storage"):status==="none"?t("このサイト・端末に素材なし","No media on this site/device"):status==="source"?t("素材記録あり・MP4未出力","Sources recorded · no MP4"):status==="export"?t("出力MP4の記録あり","Export record found"):t("端末内保存の確認失敗","Storage check failed")}</span>;
}
