import type {PanelDefinition} from "../panelDefinitionTypes";
import {parseLecture,serializeLecture,type LectureSettings} from "@/lib/parari/lecture/lectureSsot";
import {LecturePanelEditor,LectureRenderer} from "./LecturePanel";
export const lectureDefinition:PanelDefinition<LectureSettings|null>={tag:"LECTURE",label:"LECTURE",description:"Device-local lecture slides, audio and notes.",parse(raw){try{return parseLecture(raw)}catch{return null}},serialize(data,block){return data?serializeLecture(data):block.raw},Editor:LecturePanelEditor,Renderer:LectureRenderer};
