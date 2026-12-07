// Browser-only extraction. Copy compressed packets where possible; no video output.
export async function extractLectureAudio(file:Blob,signal:AbortSignal,progress:(fraction:number)=>void):Promise<File>{
 const m=await import("mediabunny");
 const input=new m.Input({source:new m.BlobSource(file),formats:m.ALL_FORMATS});
 const target=new m.BufferTarget();
 const output=new m.Output({format:new m.Mp4OutputFormat({fastStart:"in-memory"}),target});
 const abort=()=>{void output.cancel().catch(()=>{});};
 const check=()=>{if(signal.aborted)throw new DOMException("Cancelled","AbortError");};
 signal.addEventListener("abort",abort,{once:true});
 let done=false;
 try{
  check();const track=await input.getPrimaryAudioTrack();if(!track)throw Error("音声トラックがありません / No audio track.");
  const conversion=await m.Conversion.init({input,output,video:{discard:true},audio:(t)=>t===track?{codec:"aac",quality:new m.Quality({bitrate:96000})}:{discard:true}});
  if(!conversion.isValid)throw Error("音声を抽出できません / Audio extraction unavailable for this codec.");
  conversion.onProgress=progress;check();await conversion.execute();check();
  if(!target.buffer?.byteLength)throw Error("Empty audio output.");
  done=true;return new File([target.buffer],"lecture.m4a",{type:"audio/mp4"});
 }finally{signal.removeEventListener("abort",abort);if(!done)await output.cancel().catch(()=>{});input.dispose();}
}
