import {ImageResponse} from "next/og";
export const alt="GAME PANEL by PARARI — Three classic games";
export const size={width:1200,height:630};
export const contentType="image/png";
export default function Image(){
 return new ImageResponse(<div style={{display:"flex",width:"100%",height:"100%",background:"#18332b",color:"#f5f5ee",padding:64,alignItems:"center",gap:42,fontFamily:"sans-serif"}}>
 <div style={{display:"flex",flexDirection:"column",width:650,gap:22}}><div style={{display:"flex",fontSize:24,letterSpacing:5,color:"#b5d7c7"}}>PARARI EXTENSIONS</div><div style={{display:"flex",fontSize:74,fontWeight:800}}>GAME PANEL</div><div style={{display:"flex",fontSize:26,color:"#c8e3d7"}}>TIC-TAC-TOE · REVERSI · GOMOKU</div></div>
 <div style={{display:"flex",flexDirection:"column",width:370,height:370,background:"#285c48",padding:15,borderRadius:20,gap:5}}>{Array.from({length:3},(_,r)=><div key={r} style={{display:"flex",flex:1,gap:5}}>{Array.from({length:3},(_,c)=><div key={c} style={{display:"flex",flex:1,alignItems:"center",justifyContent:"center",background:"#e3ebdc",borderRadius:7,color:"#18332b",fontSize:70,fontWeight:700}}>{["X","","O","","X","","O","","X"][r*3+c]}</div>)}</div>)}</div></div>,size);
}
