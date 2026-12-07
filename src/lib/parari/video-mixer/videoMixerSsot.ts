// VIDEO COMPOSITION v1. No URLs, paths or media bytes in this panel.
export const VIDEO_MIXER_TAG = "VIDEO_MIXER";
export const VIDEO_COMPOSITION_TEMPLATE = "VIDEO COMPOSITION";
export const VIDEO_LAYOUTS = ["crop","native-stack","equal","wide","portraitpair","a-main","b-main","stack"] as const;
export type VideoMixerLayout = typeof VIDEO_LAYOUTS[number];
export type VideoMixerSettings = {
  version: 1;
  layout: VideoMixerLayout;
  audioSource: "a" | "b" | "external";
  mirrorA: boolean;
  mirrorB: boolean;
  sync: null | { offsetA: number; offsetB: number | null; duration: number };
};
export function initialVideoMixerSettings(): VideoMixerSettings {
  return {version:1,layout:"native-stack",audioSource:"a",mirrorA:false,mirrorB:false,sync:null};
}
function validate(value: unknown): VideoMixerSettings {
  if(!value||typeof value!=="object")throw new Error("Invalid VIDEO MIXER settings.");
  const p=value as VideoMixerSettings;
  if(p.version!==1||!VIDEO_LAYOUTS.includes(p.layout)||!["a","b","external"].includes(p.audioSource)||typeof p.mirrorA!=="boolean"||typeof p.mirrorB!=="boolean")throw new Error("Unsupported VIDEO MIXER settings.");
  let sync:VideoMixerSettings["sync"]=null;
  if(p.sync!==null){
    const s=p.sync;
    if(!s||!Number.isFinite(s.offsetA)||s.offsetA<0||!Number.isFinite(s.duration)||s.duration<=0||(s.offsetB!==null&&(!Number.isFinite(s.offsetB)||s.offsetB<0)))throw new Error("Invalid synchronization settings.");
    sync={offsetA:s.offsetA,offsetB:s.offsetB,duration:s.duration};
  }
  // Allowlist fields: never serialize source filenames, paths, tokens or blobs.
  return {version:1,layout:p.layout,audioSource:p.audioSource,mirrorA:p.mirrorA,mirrorB:p.mirrorB,sync};
}
export function serializeVideoMixer(settings:VideoMixerSettings):string {
  return "[VIDEO_MIXER] "+JSON.stringify(validate(settings));
}
export function parseVideoMixer(raw:string):VideoMixerSettings {
  const match=raw.trim().match(/^\[VIDEO_MIXER\](?:[ \t]+([^\r\n]+))?$/i);
  if(!match)throw new Error("Invalid VIDEO MIXER panel.");
  return match[1]?validate(JSON.parse(match[1])):initialVideoMixerSettings();
}
/** PAGE is the existing PAGEINFO header. No extra text panel. */
export function createVideoCompositionSsot(title="Untitled video"):string {
  const safeTitle=title.replace(/[\r\n\u0000-\u001f]/g," ").trim().slice(0,160)||"Untitled video";
  return "[PAGE]\ntitle: "+safeTitle+"\nvisibility: private\nworkType: page\n\n"+serializeVideoMixer(initialVideoMixerSettings())+"\n";
}
