// LECTURE v1: an opaque device-local reference, never media, filenames, URLs or notes.
export type LectureSettings={version:1;projectId:string|null};
export const initialLectureSettings=():LectureSettings=>({version:1,projectId:null});
export function isLectureProjectId(value:unknown):value is string {
 return typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}
function validate(value:unknown):LectureSettings {
 if(!value||typeof value!=="object")throw Error("Invalid LECTURE settings.");
 const p=value as LectureSettings;
 if(p.version!==1||!(p.projectId===null||isLectureProjectId(p.projectId)))throw Error("Invalid LECTURE settings.");
 if(Object.keys(p).some(key=>key!=="version"&&key!=="projectId"))throw Error("Unexpected LECTURE settings.");
 return {version:1,projectId:p.projectId};
}
export function serializeLecture(settings:LectureSettings):string{return "[LECTURE] "+JSON.stringify(validate(settings));}
export function parseLecture(raw:string):LectureSettings{
 const m=raw.trim().match(/^\[LECTURE\](?:[ \t]+([^\r\n]+))?$/i);
 if(!m)throw Error("Invalid LECTURE panel.");
 return m[1]?validate(JSON.parse(m[1])):initialLectureSettings();
}
export function createLecturePage():string{return "[PAGE]\ntitle: Lecture\nvisibility: private\nworkType: page\n\n"+serializeLecture(initialLectureSettings())+"\n";}
