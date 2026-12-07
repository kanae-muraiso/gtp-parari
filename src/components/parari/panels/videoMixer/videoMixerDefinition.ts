import type { PanelDefinition } from "../panelDefinitionTypes";
import { parseVideoMixer, serializeVideoMixer, type VideoMixerSettings } from "@/lib/parari/video-mixer/videoMixerSsot";
import { VideoMixerPanelEditor, VideoMixerRenderer } from "./VideoMixerPanel";

export const videoMixerDefinition:PanelDefinition<VideoMixerSettings|null>={
  tag:"VIDEO_MIXER",label:"VIDEO MIXER",description:"Private, device-local video composition.",
  parse(raw){try{return parseVideoMixer(raw)}catch{return null}},
  serialize(data,block){return data?serializeVideoMixer(data):block.raw},
  Editor:VideoMixerPanelEditor,Renderer:VideoMixerRenderer,
};
