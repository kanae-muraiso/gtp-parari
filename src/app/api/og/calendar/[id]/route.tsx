import { ImageResponse } from "next/og";
import { fetchOgWorkByIdentifier, getCalendarOgData } from "@/lib/parari/metadata/calendarOgServer";
import { isOgUuid } from "@/lib/parari/metadata/calendarOg";

export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store, max-age=0","X-Robots-Tag":"noindex, nofollow"};
// Fixed public font URL: never send work titles or user data to the font host.
const fontUrl="https://raw.githubusercontent.com/notofonts/noto-cjk/main/Sans/OTF/Japanese/NotoSansCJKjp-Regular.otf";
let fontPromise:Promise<ArrayBuffer|null>|undefined;
async function cjkFont(){
 if(!fontPromise) fontPromise=fetch(fontUrl,{signal:AbortSignal.timeout(8000),cache:"force-cache"}).then(r=>r.ok?r.arrayBuffer():null).catch(()=>null);
 const font=await fontPromise;
 if(!font)fontPromise=undefined;
 return font;
}

export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;
 if(!isOgUuid(id)) return new Response(null,{status:404,headers});
 const row=await fetchOgWorkByIdentifier(id);
 if(!row) return new Response(null,{status:404,headers});
 const data=await getCalendarOgData(row);
 if(!data) return new Response(null,{status:404,headers});
 const isBook=data.kind==="book";
 const stamp=data.kind==="page"?data.stamp:null;
 const needsFont=isBook&&/[^\u0000-\u024f\u2000-\u206f]/.test(data.title);
 const font=needsFont?await cjkFont():null;
 const title=needsFont&&!font?"CALENDAR BOOK":data.title;
 const month=stamp?new Intl.DateTimeFormat("en",{month:"long",timeZone:"UTC"}).format(new Date(stamp.date+"T00:00:00Z")).toUpperCase():"BOOK";
 const weekday=stamp?new Intl.DateTimeFormat("en",{weekday:"short",timeZone:"UTC"}).format(new Date(stamp.date+"T00:00:00Z")).toUpperCase():"";
 return new ImageResponse(
  <div style={{display:"flex",width:"100%",height:"100%",background:"#142f2a",color:"#f5f7f4",padding:66,alignItems:"center",gap:55,fontFamily:font?"Noto CJK":"sans-serif"}}>
   <div style={{display:"flex",flexDirection:"column",width:300,height:410,overflow:"hidden",borderRadius:isBook?12:24,background:"#f3f5f0",color:"#173a30",borderLeft:isBook?"18px solid #8cbca5":"0"}}>
    <div style={{display:"flex",height:100,alignItems:"center",justifyContent:"center",background:"#2b795c",color:"white",fontSize:32,fontWeight:font?400:700}}>{month}</div>
    {stamp?<div style={{display:"flex",flex:1,flexDirection:"column",alignItems:"center",justifyContent:"center"}}>
     <div style={{display:"flex",fontSize:144,lineHeight:1.05,fontWeight:700}}>{Number(stamp.date.slice(8,10))}</div>
     <div style={{display:"flex",fontSize:30,color:"#537066",marginTop:16}}>{stamp.date.slice(0,4)+" · "+weekday}</div>
    </div>:<div style={{display:"flex",flex:1,flexDirection:"column",alignItems:"center",justifyContent:"center",gap:22}}>
     <div style={{display:"flex",fontSize:42,fontWeight:700}}>DIARY</div>
     {[160,188,130,180].map((width,i)=><div key={i} style={{width,height:5,borderRadius:3,background:"#8cbca5"}}/>)}
    </div>}
   </div>
   <div style={{display:"flex",flex:1,minWidth:0,flexDirection:"column",height:410,justifyContent:"space-between"}}>
    <div style={{display:"flex",fontSize:28,letterSpacing:5,color:"#a4d5bd"}}>PARARI</div>
    <div style={{display:"flex",flexDirection:"column",gap:18}}>
     <div style={{display:"flex",fontSize:isBook?(Array.from(title).length>30?40:58):62,lineHeight:1.25,wordBreak:"break-word",fontWeight:font?400:700}}>{isBook?title:stamp?.date.replaceAll("-",".")}</div>
     {stamp?.time&&<div style={{display:"flex",fontSize:45,color:"#e1eee7"}}>{stamp.time}</div>}
    </div>
    <div style={{display:"flex",flexDirection:"column",gap:12}}><div style={{display:"flex",fontSize:26,letterSpacing:2,color:"#a4d5bd"}}>CALENDAR PANEL</div><div style={{display:"flex",fontSize:20,color:"#e1eee7"}}>Every day, a new page.</div></div>
   </div>
  </div>,{width:1200,height:630,headers,...(font?{fonts:[{name:"Noto CJK",data:font,weight:400 as const,style:"normal" as const}]}:{})}
 );
}
