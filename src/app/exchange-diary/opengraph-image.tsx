import {ImageResponse} from "next/og";
export const alt="EXCHANGE DIARY by PARARI — Write together";
export const size={width:1200,height:630};
export const contentType="image/png";
export default function Image(){
 return new ImageResponse(<div style={{display:"flex",width:"100%",height:"100%",background:"#142f2a",color:"#f5f7f4",padding:64,alignItems:"center",gap:45,fontFamily:"sans-serif"}}>
 <div style={{display:"flex",width:610,flexDirection:"column",gap:26}}>
 <div style={{display:"flex",fontSize:24,letterSpacing:5,color:"#a4d5bd"}}>PARARI EXTENSIONS</div>
 <div style={{display:"flex",fontSize:56,fontWeight:800,letterSpacing:-2}}>EXCHANGE DIARY</div>
 <div style={{display:"flex",fontSize:30,color:"#e1eee7"}}>Your pages, one shared book.</div>
 <div style={{display:"flex",fontSize:22,color:"#a4d5bd"}}>Write · Deliver · Read</div>
 </div>
 <div style={{display:"flex",width:370,flexDirection:"column",gap:18,background:"#f3f5f0",borderRadius:24,padding:26,color:"#173a30"}}>
 {["A","B","A"].map((letter,i)=><div key={letter} style={{display:"flex",background:"#fff",borderRadius:14,alignItems:"center",gap:18,padding:18}}><div style={{display:"flex",width:60,height:60,background:["#2b795c","#567b92","#9a7c59"][i],color:"#fff",borderRadius:30,alignItems:"center",justifyContent:"center",fontSize:27,fontWeight:700}}>{letter}</div><div style={{display:"flex",flexDirection:"column",gap:12}}><div style={{width:180,height:8,background:"#8cbca5",borderRadius:4}}/><div style={{width:135,height:6,background:"#cadad0",borderRadius:3}}/></div></div>)}
 <div style={{display:"flex",justifyContent:"center",color:"#2b795c",fontSize:23,fontWeight:700}}>ONE SHARED WORK</div>
 </div></div>,size);
}
