import {ImageResponse} from "next/og";
export const alt="MULTILINGUAL by PARARI — One PAGE, ten languages";
export const size={width:1200,height:630};
export const contentType="image/png";
export default function Image(){
 const languages=["JA","EN","KO","ZH-CN","ZH-TW","ES","PT-BR","DE","FR","IT"];
 return new ImageResponse(<div style={{display:"flex",width:"100%",height:"100%",background:"#173e35",color:"#f5f9f5",padding:56,alignItems:"center",gap:34,fontFamily:"sans-serif"}}>
 <div style={{display:"flex",flexDirection:"column",width:650,gap:24}}><div style={{display:"flex",fontSize:23,letterSpacing:5,color:"#a7d9bc"}}>PARARI EXTENSIONS</div><div style={{display:"flex",fontSize:60,fontWeight:800,letterSpacing:-2}}>MULTILINGUAL</div><div style={{display:"flex",fontSize:32,color:"#d5eadd"}}>One PAGE. Ten languages.</div><div style={{display:"flex",fontSize:22,color:"#a7d9bc"}}>Write once. Publish worldwide.</div></div>
 <div style={{display:"flex",flexDirection:"column",background:"#f5f9f5",color:"#173e35",borderRadius:30,padding:28,width:404,height:465,justifyContent:"center",gap:22}}><div style={{display:"flex",alignItems:"center",gap:12,fontSize:24,fontWeight:700}}><svg width="54" height="54" viewBox="0 0 54 54"><circle cx="27" cy="27" r="23" stroke="#367c60" strokeWidth="2" fill="none"/><ellipse cx="27" cy="27" rx="11" ry="23" stroke="#367c60" strokeWidth="2" fill="none"/><path d="M4 27H50 M9 15H45 M9 39H45" stroke="#367c60" strokeWidth="2" fill="none"/></svg>10 LANGUAGES</div>{Array.from({length:5},(_,i)=><div key={i} style={{display:"flex",gap:12}}>{languages.slice(i*2,i*2+2).map(code=><div key={code} style={{display:"flex",alignItems:"center",justifyContent:"center",width:160,padding:"11px 0",background:"#e1eee5",borderRadius:9,fontSize:21,fontWeight:700}}>{code}</div>)}</div>)}</div></div>,size);
}
