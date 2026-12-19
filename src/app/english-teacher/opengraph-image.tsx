import {ImageResponse} from "next/og";
export const size={width:1200,height:630};
export const contentType="image/png";
export default function Image(){return new ImageResponse(<div style={{width:"100%",height:"100%",display:"flex",flexDirection:"column",justifyContent:"center",padding:"84px",background:"#e7eff7",color:"#26425b"}}><div style={{display:"flex",fontSize:78,fontWeight:700}}>ENGLISH TEACHER</div><div style={{display:"flex",fontSize:32,marginTop:26}}>LESSONS · HOMEWORK · PROGRESS</div><div style={{display:"flex",gap:20,marginTop:56}}>{["CLASS","STEPBOOK","TEST"].map(n=><div key={n} style={{display:"flex",alignItems:"center",justifyContent:"center",padding:"24px 36px",background:"#fff",borderRadius:16,fontSize:32}}>{n}</div>)}</div></div>,size);}
