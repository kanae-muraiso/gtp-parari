// Derived from VIDEO MIXER v0.12. Browser-only audio alignment and fixed layouts.
import type { VideoMixerLayout, VideoMixerSettings } from "./videoMixerSsot";
export type Rect=[number,number,number,number];
export type Layout={w:number;h:number;rects:Rect[];cover?:boolean};
export const layoutLabels:Record<VideoMixerLayout,string>={
  crop:"Landscape · Split (Crop)", "native-stack":"Stack · No Crop",equal:"Landscape · Split (Fit)",wide:"Wide · Side by Side",portraitpair:"Portrait Pair", "a-main":"Video A Large","b-main":"Video B Large",stack:"Phone · Stack"
};
export function layoutFor(id:VideoMixerLayout,a:{width:number;height:number},b?:{width:number;height:number}):Layout{
  const aw=a.width||960,ah=a.height||540;
  if(!b)return {w:aw,h:ah,rects:[[0,0,1,1]]};
  if(id==="native-stack"){const w=Math.max(aw,b.width||960),h1=w*ah/aw,h2=w*(b.height||540)/(b.width||960);return {w,h:h1+h2,rects:[[0,0,1,h1/(h1+h2)],[0,h1/(h1+h2),1,h2/(h1+h2)]]};}
  if(id==="stack")return {w:1080,h:1920,rects:[[0,0,1,.5],[0,.5,1,.5]]};
  const split=id==="a-main"?.75:id==="b-main"?.25:.5;
  return {w:id==="wide"?2560:id==="portraitpair"?1080:1920,h:id==="wide"?720:id==="portraitpair"?960:1080,cover:id==="crop",rects:[[0,0,split,1],[split,0,1-split,1]]};
}
export function compactLayout(f:Layout):Layout{const scale=Math.min(1,960/f.w,1080/f.h);return {...f,w:Math.max(2,Math.round(f.w*scale/2)*2),h:Math.max(2,Math.round(f.h*scale/2)*2)};}
function envelope(buffer:AudioBuffer,hz=50){
  const rate=buffer.sampleRate,size=Math.max(1,Math.round(rate/hz)),n=Math.floor(buffer.length/size);
  const channels=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i));
  const result=new Float64Array(n);
  for(let k=0;k<n;k++){let power=0;for(const ch of channels)for(let i=k*size;i<(k+1)*size;i++)power+=ch[i]*ch[i];result[k]=Math.log(1e-5+Math.sqrt(power/(size*channels.length)));}
  return result;
}
export function estimateOffset(master:Float64Array,video:Float64Array,hz=50){
  const w=Math.min(Math.round(4*hz),Math.floor(master.length/5));
  if(w<hz||video.length<w)throw Error("Not enough audio to compare.");
  const sum=new Float64Array(video.length+1),sq=new Float64Array(video.length+1);
  for(let i=0;i<video.length;i++){sum[i+1]=sum[i]+video[i];sq[i+1]=sq[i]+video[i]*video[i];}
  const anchors=[.12,.5,.84].map(f=>Math.max(0,Math.min(master.length-w,Math.round(f*(master.length-w))))).map(p=>{
    let mean=0;for(let i=0;i<w;i++)mean+=master[p+i];mean/=w;const a=Float64Array.from(master.slice(p,p+w),v=>v-mean);let norm=0;for(const v of a)norm+=v*v;return {p,a,norm:Math.sqrt(norm)};
  }).filter(a=>a.norm>1e-3);
  if(anchors.length<2)throw Error("Master audio has insufficient variation.");
  const scores:[number,number][]=[];let best={offset:0,score:-Infinity,anchorScores:[] as number[]};
  for(let d=-master.length+w;d<=video.length-w;d++){
    const parts:number[]=[];for(const a of anchors){const j=a.p+d;if(j<0||j+w>video.length)continue;const s=sum[j+w]-sum[j],v=sq[j+w]-sq[j]-s*s/w;if(v<=1e-7)continue;let dot=0;for(let i=0;i<w;i++)dot+=a.a[i]*video[j+i];parts.push(dot/(a.norm*Math.sqrt(v)));}
    if(parts.length!==anchors.length)continue;
    const score=parts.reduce((a,b)=>a+b,0)/parts.length;scores.push([d,score]);if(score>best.score)best={offset:d,score,anchorScores:parts};
  }
  if(!Number.isFinite(best.score))throw Error("No overlapping match across reference windows.");
  let runner=-1;for(const [d,s] of scores)if(Math.abs(d-best.offset)>hz*.3)runner=Math.max(runner,s);
  return {offset:best.offset/hz,confidence:best.score>=.72&&best.score-runner>=.05&&Math.min(...best.anchorScores)>=.55,coverage:best.offset>=0&&best.offset+master.length<=video.length};
}
export async function analyzeMedia(a:Blob,b:Blob|null,external:Blob|null,source:VideoMixerSettings["audioSource"],saved:VideoMixerSettings["sync"]=null){
  const AC=window.AudioContext||(window as any).webkitAudioContext;
  if(!AC)throw Error("Audio decoding unavailable.");
  const ctx:AudioContext=new AC({sampleRate:48000});
  try{
    const decode=async(f:Blob)=>ctx.decodeAudioData(await f.arrayBuffer());
    const master=source==="external"?external:source==="b"?b:a;
    if(!master)throw Error("Choose the master audio source.");
    const buffer=await decode(master),duration=buffer.length/buffer.sampleRate;
    if(saved&&Math.abs(saved.duration-duration)<.05&&((b===null)===(saved.offsetB===null)))return {buffer,sync:{...saved,duration}};
    const em=envelope(buffer);
    async function find(f:Blob){if(f===master)return 0;const result=estimateOffset(em,envelope(await decode(f)));if(!result.confidence||!result.coverage)throw Error("Unable to confirm synchronization. Check the audio and video lengths.");return result.offset;}
    const offsetA=await find(a),offsetB=b?await find(b):null;
    return {buffer,sync:{offsetA,offsetB,duration}};
  }finally{await ctx.close().catch(()=>{});}
}
export function previewWav(buffer:AudioBuffer):Blob{
  const channels=Math.min(2,buffer.numberOfChannels),size=buffer.length*channels*2;
  const bytes=new ArrayBuffer(44+size),v=new DataView(bytes);
  const str=(at:number,t:string)=>{for(let i=0;i<t.length;i++)v.setUint8(at+i,t.charCodeAt(i));};
  str(0,"RIFF");v.setUint32(4,36+size,true);str(8,"WAVE");str(12,"fmt ");v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,channels,true);v.setUint32(24,buffer.sampleRate,true);v.setUint32(28,buffer.sampleRate*channels*2,true);v.setUint16(32,channels*2,true);v.setUint16(34,16,true);str(36,"data");v.setUint32(40,size,true);
  const data=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));let at=44;
  for(let i=0;i<buffer.length;i++)for(const ch of data){const x=Math.max(-1,Math.min(1,ch[i]));v.setInt16(at,Math.round(x*(x<0?32768:32767)),true);at+=2;}
  return new Blob([bytes],{type:"audio/wav"});
}
