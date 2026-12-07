import { ImageResponse } from "next/og";
export const alt="LECTURE by PARARI — slides, audio and notes";
export const size={width:1200,height:630};
export const contentType="image/png";
export default function Image(){
 return new ImageResponse(
  <div style={{width:"100%",height:"100%",display:"flex",background:"#142f2a",color:"#f5f7f4",padding:"64px",alignItems:"center",justifyContent:"space-between",fontFamily:"sans-serif"}}>
   <div style={{display:"flex",flexDirection:"column",width:500}}>
    <div style={{fontSize:24,letterSpacing:6,color:"#a4d5bd",fontWeight:600}}>PARARI EXTENSIONS</div>
    <div style={{fontSize:76,fontWeight:800,letterSpacing:-3,marginTop:30}}>LECTURE</div>
    <div style={{display:"flex",flexDirection:"column",fontSize:34,lineHeight:1.35,marginTop:22,color:"#e1eee7"}}><div>Your lecture.</div><div>At your own pace.</div></div>
    <div style={{fontSize:21,marginTop:40,color:"#a4d5bd"}}>Slides · Audio · Notes</div>
   </div>
   <div style={{width:510,display:"flex",flexDirection:"column",borderRadius:24,background:"#f3f5f0",padding:20,color:"#173a30"}}>
    <div style={{display:"flex",flexDirection:"column",height:250,background:"#dcebe2",borderRadius:12,padding:28}}>
     <div style={{fontSize:20,fontWeight:700,letterSpacing:3}}>SLIDE 03 / 12</div>
     <div style={{fontSize:31,fontWeight:800,marginTop:20}}>Understanding ideas</div>
     <div style={{display:"flex",alignItems:"flex-end",height:105,gap:15,marginTop:8}}>
      {[43,77,59,100,83].map((n,i)=><div key={i} style={{width:57,height:n,background:i===3?"#2b795c":"#8cbca5",borderRadius:6}}/>)}
     </div>
    </div>
    <div style={{display:"flex",alignItems:"center",gap:16,marginTop:22}}><div style={{display:"flex",alignItems:"center",justifyContent:"center",width:50,height:50,borderRadius:25,background:"#2b795c",color:"white",fontSize:25}}>▶</div><div style={{display:"flex",flex:1,height:8,borderRadius:4,background:"#d0ded5"}}><div style={{width:126,background:"#2b795c",borderRadius:4}}/></div><div style={{fontSize:17}}>03:24</div></div>
    <div style={{display:"flex",padding:15,marginTop:18,background:"#fff",borderRadius:9,fontSize:19,color:"#537066"}}>My notes · A useful idea to revisit.</div>
   </div>
  </div>,size
 );
}
