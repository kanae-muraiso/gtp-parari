// Validate only new/changed SIMULATOR blocks; old unrelated SSOT remains untouched.
import {parseBlocks} from "../ssot-v2/parseBlocks";
import {parseSimulatorPanel} from "./ssot";
import {defaultsCalculate} from "./model";
function invalidPanels(source:string):string[]{
 if(!/\[SIMULATOR(?:\s|\])/i.test(source))return [];
 return parseBlocks(source).flatMap(block=>{
  if(block.kind!=="panel"||block.tag!=="SIMULATOR")return [];
  const {config}=parseSimulatorPanel(block.raw);
  return config&&defaultsCalculate(config)?[]:[block.raw];
 });
}
export function hasNewInvalidSimulators(next:string,previous=""):boolean{
 const old=invalidPanels(previous);
 return invalidPanels(next).some(raw=>{const i=old.indexOf(raw);if(i<0)return true;old.splice(i,1);return false;});
}
