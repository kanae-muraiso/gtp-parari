// Fast MP4: sequential frame decoding, explicit audio-master timestamps,
 // no playback, screen recording, uploads, or server encoding.
import type { Layout } from "./engine";
import type { VideoMixerSettings } from "./videoMixerSsot";

export const EXPORT_FPS=30, VIDEO_BITRATE=2_300_000,AUDIO_BITRATE=128_000;
export type ExportResult={file:File;seconds:number;duration:number;speed:number};
type Options={a:Blob;b?:Blob;master:AudioBuffer;settings:VideoMixerSettings;layout:Layout;signal:AbortSignal;progress:(fraction:number)=>void};
export function frameCount(duration:number){return Math.ceil(duration*EXPORT_FPS);}
export function exportEstimateBytes(duration:number){return duration*(VIDEO_BITRATE+AUDIO_BITRATE)/8;}
export function fitRect(sourceW:number,sourceH:number,x:number,y:number,w:number,h:number,cover:boolean){
  const ratio=cover?Math.max(w/sourceW,h/sourceH):Math.min(w/sourceW,h/sourceH);
  const dw=sourceW*ratio,dh=sourceH*ratio;
  return {x:x+(w-dw)/2,y:y+(h-dh)/2,w:dw,h:dh};
}
export async function exportMp4({a,b,master,settings,layout,signal,progress}:Options):Promise<ExportResult>{
  const start=performance.now();
  const sync=settings.sync;
  if(!sync||Math.abs(sync.duration-master.duration)>.001||!!b!==(sync.offsetB!==null))throw Error("Synchronize the current sources first.");
  const check=()=>{if(signal.aborted)throw new DOMException("Export cancelled.","AbortError");};
  check();
  // Lazy bundled dependency: only load the encoder when exporting.
  const m=await import("mediabunny");
  const w=layout.w,h=layout.h,channels=Math.min(2,master.numberOfChannels);
  if(!await m.canEncodeVideo("avc",{width:w,height:h,bitrate:VIDEO_BITRATE})||
     !await m.canEncodeAudio("aac",{numberOfChannels:channels,sampleRate:master.sampleRate,bitrate:AUDIO_BITRATE}))
    throw Error("H.264/AAC encoding is unavailable on this device. Try Chrome on a compatible Mac.");
  const inputs=[a,...(b?[b]:[])].map(blob=>new m.Input({source:new m.BlobSource(blob),formats:m.ALL_FORMATS}));
  const iterators:AsyncGenerator<any,void,unknown>[]=[];
  let output:InstanceType<typeof m.Output>|null=null,finished=false;
  const abort=()=>{if(output&&!finished)void output.cancel().catch(()=>{});};
  signal.addEventListener("abort",abort,{once:true});
  try{
    const tracks=await Promise.all(inputs.map(input=>input.getPrimaryVideoTrack()));
    if(tracks.some(track=>!track))throw Error("A selected file has no video track.");
    const frames=frameCount(sync.duration);
    const offsets=[sync.offsetA,sync.offsetB??0];
    function* timestamps(offset:number,first:number){for(let i=0;i<frames;i++)yield Math.max(first,offset+i/EXPORT_FPS);}
    for(let i=0;i<tracks.length;i++){
      const track=tracks[i]!;
      const first=await track.getFirstTimestamp();
      // Preview uses time zero on the source media timeline. Nonstandard
      // track starts require explicit normalization rather than silent drift.
      if(!Number.isFinite(first)||Math.abs(first)>.1)throw Error("This source has an unusual video start time. Normalize the video before fast export.");
      if(!await track.canDecode())throw Error("A source video codec is not supported for fast export.");
      const sink=new m.CanvasSink(track,{poolSize:2});
      iterators.push(sink.canvasesAtTimestamps(timestamps(offsets[i],first)));
    }
    check();
    const canvas=document.createElement("canvas");canvas.width=w;canvas.height=h;
    const ctx=canvas.getContext("2d",{alpha:false});
    if(!ctx)throw Error("Could not initialize the video compositor.");
    const target=new m.BufferTarget();
    output=new m.Output({format:new m.Mp4OutputFormat({fastStart:"in-memory"}),target});
    const video=new m.CanvasSource(canvas,{codec:"avc",quality:new m.Quality({bitrate:VIDEO_BITRATE}),hardwareAcceleration:"prefer-hardware",latencyMode:"realtime",keyFrameInterval:2});
    const audio=new m.AudioBufferSource({codec:"aac",quality:new m.Quality({bitrate:AUDIO_BITRATE})});
    output.addVideoTrack(video,{frameRate:EXPORT_FPS});output.addAudioTrack(audio);
    await output.start();
    check();
    // Feed the exact master samples in short blocks while video frames are
    // generated with explicit time stamps. Never alter tempo or duration.
    const audioCtx=new OfflineAudioContext(channels,1,master.sampleRate);
    let sampleAt=0;
    for(let first=0;first<frames;first+=EXPORT_FPS){
      check();
      const end=Math.min(frames,first+EXPORT_FPS);
      const audioEnd=Math.min(master.length,Math.round(end/EXPORT_FPS*master.sampleRate));
      const n=audioEnd-sampleAt;
      const buffer=n?audioCtx.createBuffer(channels,n,master.sampleRate):null;
      if(buffer)for(let c=0;c<channels;c++)buffer.copyToChannel(master.getChannelData(c).subarray(sampleAt,audioEnd),c);
      sampleAt=audioEnd;
      const render=async()=>{
        for(let i=first;i<end;i++){
          check();
          const decoded=await Promise.all(iterators.map(it=>it.next()));
          if(decoded.some(x=>x.done||!x.value))throw Error("A source video ended before the master audio.");
          ctx.fillStyle="#000";ctx.fillRect(0,0,w,h);
          for(let j=0;j<decoded.length;j++){
            const source=(decoded[j].value as any).canvas as HTMLCanvasElement|OffscreenCanvas;
            const r=layout.rects[j];
            const x=r[0]*w,y=r[1]*h,rw=r[2]*w,rh=r[3]*h;
            const f=fitRect(source.width,source.height,x,y,rw,rh,!!layout.cover);
            ctx.save();ctx.beginPath();ctx.rect(x,y,rw,rh);ctx.clip();
            if(j===0?settings.mirrorA:settings.mirrorB){ctx.translate(2*x+rw,0);ctx.scale(-1,1);}
            ctx.drawImage(source,f.x,f.y,f.w,f.h);ctx.restore();
          }
          const t=i/EXPORT_FPS;
          await video.add(t,Math.min(1/EXPORT_FPS,sync.duration-t));
          if(i%15===0)progress(Math.min(.97,(i+1)/frames*.97));
        }
      };
      await Promise.all([render(),buffer?audio.add(buffer):Promise.resolve()]);
    }
    check();
    video.close();audio.close();await output.finalize();finished=true;check();
    if(!target.buffer?.byteLength)throw Error("The MP4 encoder did not produce a file.");
    const file=new File([target.buffer],"PARARI-video.mp4",{type:"video/mp4"});
    const seconds=(performance.now()-start)/1000;
    progress(1);
    return {file,seconds,duration:sync.duration,speed:sync.duration/Math.max(seconds,.001)};
  }finally{
    signal.removeEventListener("abort",abort);
    if(output&&!finished)await output.cancel().catch(()=>{});
    for(const input of inputs)input.dispose();
    for(const it of iterators)await it.return().catch(()=>{});
  }
}
