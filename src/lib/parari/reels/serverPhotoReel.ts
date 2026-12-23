// Preview-only fallback. Input is an authorized reader projection, not uploads.
import "server-only";
import {spawn} from "node:child_process";
import {mkdtemp,readFile,rm} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import sharp from "sharp";
import ffmpegPath from "ffmpeg-static";
import {planPhotoReel,type PhotoReelInput} from "./photoReelPlan";
import {REEL_MAX_BYTES,validGeneratedMp4} from "../instagram/reelJobPolicy";
const MAX_IMAGE=5*1024*1024,MAX_TOTAL=40*1024*1024;
export type ServerPhoto=PhotoReelInput&{src:string};
async function boundedImage(src:string){
  const response=await fetch(src,{redirect:"error",cache:"no-store",signal:AbortSignal.timeout(12000),headers:{Accept:"image/jpeg,image/png,image/webp,image/avif"}});
  const type=response.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase(),length=Number(response.headers.get("content-length")??0);
  if(!response.ok||!type||!["image/jpeg","image/png","image/webp","image/avif"].includes(type)||length>MAX_IMAGE||!response.body)throw Error("photo");
  const reader=response.body.getReader();let size=0;const chunks:Uint8Array[]=[];
  try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>MAX_IMAGE)throw Error("photo_limit");chunks.push(value);}}finally{await reader.cancel().catch(()=>{});}
  if(!size)throw Error("photo");
  return Buffer.concat(chunks,size);
}
async function ffmpeg(input:Buffer,output:string,frameLength:number,duration:number){
  if(!ffmpegPath)throw Error("encoder_unavailable");
  await new Promise<void>((resolve,reject)=>{
    // Input consists only of bounded, re-encoded JPEG frames. No URLs, remote
    // protocols, client-controlled flags, filters, or filenames reach FFmpeg.
    const p=spawn(ffmpegPath,["-hide_banner","-loglevel","error","-nostdin","-y","-f","image2pipe","-framerate","30/"+frameLength,"-vcodec","mjpeg","-i","pipe:0","-f","lavfi","-i","anullsrc=r=48000:cl=mono","-vf","fps=30","-t",String(duration),"-c:v","libx264","-pix_fmt","yuv420p","-preset","veryfast","-crf","22","-threads","2","-c:a","aac","-b:a","96k","-movflags","+faststart","-fs",String(REEL_MAX_BYTES),output],{stdio:["pipe","ignore","ignore"]});
    const timer=setTimeout(()=>{p.kill("SIGKILL");},35000);
    p.once("error",()=>{clearTimeout(timer);reject(Error("encoder_start"));});
    p.once("close",code=>{clearTimeout(timer);code===0?resolve():reject(Error("encoder_failed"));});
    p.stdin.on("error",()=>{});p.stdin.end(input);
  });
}
export async function encodeServerPhotoReel(photos:readonly ServerPhoto[],seconds:number){
  const plan=planPhotoReel(photos,{secondsPerPhoto:seconds,includeCaptions:false});
  let count=0;const frames:Buffer[]=[];
  for(const photo of photos){
    const data=await boundedImage(photo.src);count+=data.byteLength;if(count>MAX_TOTAL)throw Error("photo_limit");
    // Input pixels and output dimensions bounded. Sharp strips EXIF by default.
    frames.push(await sharp(data,{limitInputPixels:24_000_000,failOn:"error",animated:false}).rotate().resize(plan.width,plan.height,{fit:"contain",background:"#121212"}).flatten({background:"#121212"}).jpeg({quality:85}).toBuffer());
  }
  const dir=await mkdtemp(join(tmpdir(),"parari-reel-")),file=join(dir,"video.mp4");
  try{
    await ffmpeg(Buffer.concat(frames),file,plan.frames[0].endFrame-plan.frames[0].startFrame,plan.duration);
    const bytes=await readFile(file);
    if(!validGeneratedMp4(bytes))throw Error("video_invalid");
    return bytes;
  }finally{await rm(dir,{recursive:true,force:true}).catch(()=>{});}
}
