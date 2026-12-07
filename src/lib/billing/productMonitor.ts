// Admin-controlled Auth app_metadata, never user_metadata or a client-supplied flag.
export const VIDEO_MIXER_MONITOR_KEY="parari_video_mixer_monitor";
export function isVideoMixerMonitor(metadata:Record<string,unknown>|null|undefined):boolean{
  return metadata?.[VIDEO_MIXER_MONITOR_KEY]===true;
}
