"use client";
import {supabase} from "@/lib/supabaseClient";
import type {VideoAccess} from "./videoAccess";
export async function loadVideoAccess():Promise<VideoAccess>{
 const {data:{session}}=await supabase.auth.getSession();
 if(!session)throw Error("Sign in to continue.");
 const response=await fetch("/api/works/limits",{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
 const result=await response.json();
 if(!response.ok||!result.ok||!result.videoAccess)throw Error("Could not verify VIDEO quota.");
 return result.videoAccess as VideoAccess;
}
