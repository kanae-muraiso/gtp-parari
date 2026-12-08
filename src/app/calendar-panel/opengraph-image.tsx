import { ImageResponse } from "next/og";
export const alt="CALENDAR PANEL by PARARI — Every day, a new page";
export const size={width:1200,height:630};
export const contentType="image/png";

export default function Image(){
 const marked=[3,5,8,12,16,19,23,27];
 return new ImageResponse(
  <div style={{width:"100%",height:"100%",display:"flex",alignItems:"center",justifyContent:"space-between",background:"#142f2a",color:"#f5f7f4",padding:60,fontFamily:"sans-serif"}}>
   <div style={{display:"flex",flexDirection:"column",width:520}}>
    <div style={{fontSize:23,letterSpacing:5,color:"#a4d5bd",fontWeight:600}}>PARARI EXTENSIONS</div>
    <div style={{display:"flex",flexDirection:"column",fontSize:73,lineHeight:1.03,fontWeight:800,letterSpacing:-2,marginTop:30}}><div>CALENDAR</div><div>PANEL</div></div>
    <div style={{fontSize:34,marginTop:28,color:"#e1eee7"}}>Every day, a new page.</div>
    <div style={{fontSize:22,marginTop:32,color:"#a4d5bd"}}>Write · Find · Share</div>
   </div>
   <div style={{width:485,display:"flex",flexDirection:"column",background:"#f3f5f0",borderRadius:24,padding:25,color:"#173a30"}}>
    <div style={{display:"flex",alignItems:"center",justifyContent:"space-between"}}>
     <div style={{display:"flex",flexDirection:"column"}}><div style={{fontSize:30,fontWeight:800}}>December 8</div><div style={{fontSize:19,color:"#537066",marginTop:4}}>Tuesday · 11:47</div></div>
     <div style={{display:"flex",alignItems:"center",gap:10}}><div style={{display:"flex",border:"1px solid #b8cbbd",borderRadius:10,padding:12,fontSize:17}}>Share</div><div style={{display:"flex",width:57,height:57,alignItems:"center",justifyContent:"center",borderRadius:12,background:"#2b795c",color:"white",fontSize:42}}>+</div></div>
    </div>
    <div style={{display:"flex",flexDirection:"column",marginTop:20,borderRadius:12,background:"#e3eee5",padding:12}}>
     <div style={{display:"flex",justifyContent:"space-between",fontSize:18,fontWeight:700,marginBottom:10}}><div>December 2026</div><div>⌄</div></div>
     <div style={{display:"flex",justifyContent:"space-between"}}>{["S","M","T","W","T","F","S"].map((day,i)=><div key={i} style={{display:"flex",width:55,justifyContent:"center",fontSize:14,color:"#537066"}}>{day}</div>)}</div>
     {Array.from({length:5},(_,week)=><div key={week} style={{display:"flex",justifyContent:"space-between",marginTop:3}}>{Array.from({length:7},(_,i)=>{
      const day=week*7+i-1,active=day===8,visible=day>0&&day<=31;
      return <div key={i} style={{display:"flex",width:55,height:36,borderRadius:8,alignItems:"center",justifyContent:"center",background:active?"#2b795c":"transparent",color:active?"#fff":"#173a30",fontSize:17,fontWeight:marked.includes(day)?700:400,position:"relative"}}>{visible?day:""}{visible&&marked.includes(day)&&<div style={{position:"absolute",bottom:3,width:4,height:4,borderRadius:2,background:active?"#fff":"#2b795c"}}/>}</div>;
     })}</div>)}
    </div>
    <div style={{display:"flex",flexDirection:"column",background:"#fff",borderRadius:10,padding:15,marginTop:15,gap:9}}>
     <div style={{fontSize:20,fontWeight:700}}>A little note from today.</div>
     {[335,370,225].map((width,i)=><div key={i} style={{width,height:5,borderRadius:3,background:"#cadad0"}}/>)}
    </div>
   </div>
  </div>,size
 );
}
