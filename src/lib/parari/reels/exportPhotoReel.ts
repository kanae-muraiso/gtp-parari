"use client";
// Adapt the existing VIDEO MIXER mediabunny H.264/AAC client-side export.
// No file input for videos, external URL fetch, persistent video upload, or API
// call. Only the exact, selected photo blobs reach the canvas.
import {planPhotoReel,photoFit,REEL_AUDIO_BITRATE,REEL_VIDEO_BITRATE,type PhotoReelInput} from "./photoReelPlan";
export type PhotoReelAsset=PhotoReelInput&{image:Blob};
type Options={photos:readonly PhotoReelAsset[];secondsPerPhoto?:number;includeCaptions?:boolean;signal:AbortSignal;progress:(fraction:number)=>void};
type Decoded={source:CanvasImageSource;width:number;height:number;dispose:()=>void};

async function decodePhoto(blob:Blob):Promise<Decoded>{
  if(!["image/jpeg","image/png","image/webp","image/avif"].includes(blob.type.toLowerCase())||blob.size<1||blob.size>5*1024*1024)throw Error("Unsupported or oversized photo.");
  if(typeof createImageBitmap==="function"){
    const source=await createImageBitmap(blob);
    return {source,width:source.width,height:source.height,dispose:()=>source.close()};
  }
  const url=URL.createObjectURL(blob),image=new Image();
  try{
    image.src=url;await image.decode();
    return {source:image,width:image.naturalWidth,height:image.naturalHeight,dispose:()=>{image.removeAttribute("src");URL.revokeObjectURL(url);}};
  }catch(error){URL.revokeObjectURL(url);throw error;}
}
function captionLines(ctx:CanvasRenderingContext2D,caption:string,maxWidth:number){
  const lines:string[]=[];let next="";
  for(const ch of Array.from(caption)){
    if(next&&ctx.measureText(next+ch).width>maxWidth){lines.push(next.trim());next=ch;}
    else next+=ch;
  }
  if(next.trim())lines.push(next.trim());
  if(lines.length>3){lines.length=3;let line=lines[2];while(line&&ctx.measureText(line+"…").width>maxWidth)line=Array.from(line).slice(0,-1).join("");lines[2]=line+"…";}
  return lines;
}
function draw(ctx:CanvasRenderingContext2D,photo:Decoded,width:number,height:number,caption:string){
  if(photo.width*photo.height>24_000_000)throw Error("Photo dimensions exceed the export limit.");
  ctx.fillStyle="#121212";ctx.fillRect(0,0,width,height);
  const fit=photoFit(photo.width,photo.height,width,height);
  ctx.drawImage(photo.source,fit.x,fit.y,fit.w,fit.h);
  if(!caption)return;
  ctx.font="600 32px sans-serif";ctx.textAlign="center";ctx.textBaseline="middle";
  const lines=captionLines(ctx,caption,width-168);
  if(!lines.length)return;
  const boxHeight=lines.length*43+32,bottom=height-250;
  ctx.fillStyle="rgba(0,0,0,0.76)";ctx.fillRect(62,bottom-boxHeight,width-124,boxHeight);
  ctx.fillStyle="#fff";
  lines.forEach((line,i)=>ctx.fillText(line,width/2,bottom-boxHeight+16+21.5+i*43,width-168));
}
export async function exportPhotoReel({photos,secondsPerPhoto,includeCaptions=false,signal,progress}:Options):Promise<File>{
  const plan=planPhotoReel(photos,{secondsPerPhoto,includeCaptions});
  if(photos.reduce((sum,p)=>sum+p.image.size,0)>40*1024*1024)throw Error("Photo selection is too large.");
  const check=()=>{if(signal.aborted)throw new DOMException("Reel export cancelled.","AbortError");};
  check();
  const m=await import("mediabunny"); // existing, pinned VIDEO MIXER dependency
  if(!await m.canEncodeVideo("avc",{width:plan.width,height:plan.height,bitrate:REEL_VIDEO_BITRATE})||
     !await m.canEncodeAudio("aac",{numberOfChannels:1,sampleRate:48000,bitrate:REEL_AUDIO_BITRATE}))
    throw Error("H.264/AAC encoding is not available on this device.");
  check();
  const canvas=document.createElement("canvas");canvas.width=plan.width;canvas.height=plan.height;
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw Error("Could not create the reel canvas.");
  const target=new m.BufferTarget();
  const output=new m.Output({format:new m.Mp4OutputFormat({fastStart:"in-memory"}),target});
  const video=new m.CanvasSource(canvas,{codec:"avc",quality:new m.Quality({bitrate:REEL_VIDEO_BITRATE}),hardwareAcceleration:"prefer-hardware",latencyMode:"realtime",keyFrameInterval:2});
  const audio=new m.AudioBufferSource({codec:"aac",quality:new m.Quality({bitrate:REEL_AUDIO_BITRATE})});
  output.addVideoTrack(video,{frameRate:plan.fps});output.addAudioTrack(audio);
  const audioContext=new OfflineAudioContext(1,1,48000);
  let finished=false;
  const abort=()=>{if(!finished)void output.cancel().catch(()=>{});};
  signal.addEventListener("abort",abort,{once:true});
  try{
    await output.start();check();
    for(let index=0;index<plan.frames.length;index++){
      check();
      const frame=plan.frames[index],decoded=await decodePhoto(photos[index].image);
      try{
        check();draw(ctx,decoded,plan.width,plan.height,frame.caption);
        // Explicit 30-fps timestamps. Add matching silent AAC at 48kHz
        // in short chunks; no music or original photo metadata is copied.
        for(let first=frame.startFrame;first<frame.endFrame;first+=plan.fps){
          check();
          const end=Math.min(first+plan.fps,frame.endFrame);
          const silent=audioContext.createBuffer(1,(end-first)*1600,48000);
          await Promise.all([
            (async()=>{for(let i=first;i<end;i++){check();await video.add(i/plan.fps,1/plan.fps);if(i%15===0)progress(Math.min(.97,(i+1)/plan.frameCount*.97));}})(),
            audio.add(silent),
          ]);
        }
      }finally{decoded.dispose();}
    }
    check();video.close();audio.close();await output.finalize();finished=true;check();
    if(!target.buffer?.byteLength)throw Error("The MP4 encoder did not produce a file.");
    progress(1);
    return new File([target.buffer],"PARARI-reel.mp4",{type:"video/mp4"});
  }finally{
    signal.removeEventListener("abort",abort);
    if(!finished)await output.cancel().catch(()=>{});
    canvas.width=1;canvas.height=1;
  }
}
