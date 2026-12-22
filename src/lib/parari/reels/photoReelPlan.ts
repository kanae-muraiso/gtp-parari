// Derived media only. Callers supply photos already selected by the owner
// from an authorized, public reader projection; never parse or save a new SSOT.
export const REEL_WIDTH=720,REEL_HEIGHT=1280,REEL_FPS=30;
export const REEL_MAX_PHOTOS=20,REEL_MAX_SECONDS=60;
export const REEL_VIDEO_BITRATE=2_300_000,REEL_AUDIO_BITRATE=128_000;
export type PhotoReelInput={id:string;caption?:string};
export type PhotoReelFrame={id:string;caption:string;startFrame:number;endFrame:number};
export type PhotoReelPlan={width:number;height:number;fps:number;frames:readonly PhotoReelFrame[];frameCount:number;duration:number};
function cleanCaption(value:string){return Array.from(value.replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim()).slice(0,100).join("");}
export function planPhotoReel(photos:readonly PhotoReelInput[],options:{secondsPerPhoto?:number;includeCaptions?:boolean}={}):PhotoReelPlan{
  if(!photos.length||photos.length>REEL_MAX_PHOTOS)throw Error("Select between 1 and 20 photos.");
  const seconds=options.secondsPerPhoto??3;
  if(!Number.isFinite(seconds)||seconds<2||seconds>6)throw Error("Photo duration must be 2 to 6 seconds.");
  const ids=new Set<string>();
  const perPhoto=Math.min(Math.round(seconds*REEL_FPS),Math.floor(REEL_MAX_SECONDS*REEL_FPS/photos.length));
  const frames=photos.map((photo,i)=>{
    if(!photo.id||photo.id.length>160||ids.has(photo.id))throw Error("Invalid or duplicate photo selection.");
    ids.add(photo.id);
    const length=photos.length===1?Math.max(3*REEL_FPS,perPhoto):perPhoto;
    return {id:photo.id,caption:options.includeCaptions?cleanCaption(photo.caption??""):"",startFrame:i*length,endFrame:(i+1)*length};
  });
  const count=frames.at(-1)!.endFrame;
  return {width:REEL_WIDTH,height:REEL_HEIGHT,fps:REEL_FPS,frames,frameCount:count,duration:count/REEL_FPS};
}
export function photoFit(sourceWidth:number,sourceHeight:number,frameWidth=REEL_WIDTH,frameHeight=REEL_HEIGHT){
  if(![sourceWidth,sourceHeight,frameWidth,frameHeight].every(n=>Number.isFinite(n)&&n>0))throw Error("Invalid image dimensions.");
  const ratio=Math.min(frameWidth/sourceWidth,frameHeight/sourceHeight);
  const w=sourceWidth*ratio,h=sourceHeight*ratio;
  return {x:(frameWidth-w)/2,y:(frameHeight-h)/2,w,h};
}
