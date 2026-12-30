// src/lib/parari/simulator/model.ts — 2026-12-30 JST
// PART: Bounded, deterministic simulator model; transient projection of SSOT.
export const SIM_LIMITS={inputs:20,calculations:40,outputs:20,bytes:32768,label:100,text:500,value:1e12,result:1e15} as const;
export const SIM_OPS=["add","sub","mul","div","pct"] as const;
export type SimOp=typeof SIM_OPS[number];
export type SimOperand={ref:string}|{value:number};
export type SimInput={id:string;label:string;default:number;min:number;max:number;step:number;unit:string;control:"number"|"slider";description?:string};
export type SimCalculation={id:string;label:string;op:SimOp;left:SimOperand;right:SimOperand;unit:string;display:boolean;decimals:number;description?:string};
export type SimulatorConfig={version:1;title:string;description:string;inputs:SimInput[];calculations:SimCalculation[];note:string};
export type SimulatorData={config:SimulatorConfig|null};
export type SimResult={value:number}|{error:"input"|"division"|"dependency"|"overflow"};
type Obj=Record<string,unknown>;
function object(v:unknown):v is Obj{return !!v&&typeof v==="object"&&!Array.isArray(v);}
function exact(v:Obj, keys:string[],optional:string[]=[]){return keys.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>keys.includes(k)||optional.includes(k));}
function str(v:unknown,n:number,required=false):v is string{return typeof v==="string"&&v.length<=n&&(!required||!!v.trim());}
function number(v:unknown,bound=SIM_LIMITS.value):v is number{return typeof v==="number"&&Number.isFinite(v)&&Math.abs(v)<=bound;}
function id(v:unknown):v is string{return typeof v==="string"&&/^[a-zA-Z][a-zA-Z0-9_-]{0,63}$/.test(v);}
function stepMatches(value:number,min:number,step:number){const quotient=(value-min)/step;return Number.isFinite(quotient)&&Math.abs(quotient)<=Number.MAX_SAFE_INTEGER&&Math.abs(quotient-Math.round(quotient))<=Math.max(1e-8,Math.abs(quotient)*Number.EPSILON*4);}
export function validInputValue(input:SimInput,v:unknown):v is number{return number(v)&&v>=input.min&&v<=input.max&&stepMatches(v,input.min,input.step);}
function operand(v:unknown,ids:Set<string>):v is SimOperand{return object(v)&&((exact(v,["ref"])&&id(v.ref)&&ids.has(v.ref))||(exact(v,["value"])&&number(v.value)));}
export function validSimulator(input:unknown):input is SimulatorConfig{
 if(!object(input)||!exact(input,["version","title","description","inputs","calculations","note"])||input.version!==1||!str(input.title,SIM_LIMITS.label,true)||!str(input.description,SIM_LIMITS.text)||!str(input.note,SIM_LIMITS.text)||!Array.isArray(input.inputs)||input.inputs.length<1||input.inputs.length>SIM_LIMITS.inputs||!Array.isArray(input.calculations)||input.calculations.length<1||input.calculations.length>SIM_LIMITS.calculations)return false;
 const ids=new Set<string>();let outputs=0;
 for(const i of input.inputs){
  if(!object(i)||!exact(i,["id","label","default","min","max","step","unit","control"],["description"])||!id(i.id)||ids.has(i.id)||!str(i.label,SIM_LIMITS.label,true)||!str(i.unit,30)||("description" in i&&!str(i.description,SIM_LIMITS.text))||!number(i.default)||!number(i.min)||!number(i.max)||!number(i.step)||i.step<=0||i.min>=i.max||i.default<i.min||i.default>i.max||!stepMatches(i.default,i.min,i.step)||!stepMatches(i.max,i.min,i.step)||(i.control!=="number"&&i.control!=="slider"))return false;
  ids.add(i.id);
 }
 for(const c of input.calculations){
  if(!object(c)||!exact(c,["id","label","op","left","right","unit","display","decimals"],["description"])||!id(c.id)||ids.has(c.id)||!str(c.label,SIM_LIMITS.label,true)||!str(c.unit,30)||("description" in c&&!str(c.description,SIM_LIMITS.text))||!SIM_OPS.includes(c.op as SimOp)||!operand(c.left,ids)||!operand(c.right,ids)||typeof c.display!=="boolean"||!Number.isInteger(c.decimals)||typeof c.decimals!=="number"||c.decimals<0||c.decimals>6)return false;
  ids.add(c.id);if(c.display)outputs++;
 }
 return outputs>=1&&outputs<=SIM_LIMITS.outputs&&new TextEncoder().encode(JSON.stringify(input)).length<=SIM_LIMITS.bytes;
}
export function calculateSimulator(config:SimulatorConfig, overrides:Readonly<Record<string,number|null>>={}):Map<string,SimResult>{
 const values=new Map<string,SimResult>();
 for(const i of config.inputs){const v=Object.hasOwn(overrides,i.id)?overrides[i.id]:i.default;values.set(i.id,validInputValue(i,v)?{value:v}:{error:"input"});}
 const resolve=(o:SimOperand)=>"ref" in o?values.get(o.ref):{value:o.value};
 for(const c of config.calculations){
  const a=resolve(c.left),b=resolve(c.right);
  if(!a||!b||!("value" in a)||!("value" in b)){values.set(c.id,{error:"dependency"});continue;}
  if(c.op==="div"&&b.value===0){values.set(c.id,{error:"division"});continue;}
  const v=c.op==="add"?a.value+b.value:c.op==="sub"?a.value-b.value:c.op==="mul"?a.value*b.value:c.op==="div"?a.value/b.value:a.value*(b.value/100);
  values.set(c.id,Number.isFinite(v)&&Math.abs(v)<=SIM_LIMITS.result?{value:v===0?0:v}:{error:"overflow"});
 }
 return values;
}
export const formatSimNumber=(value:number,decimals:number,locale:string)=>new Intl.NumberFormat(locale,{maximumFractionDigits:decimals,minimumFractionDigits:0}).format(value);
export function defaultsCalculate(config:SimulatorConfig){return config.calculations.filter(c=>c.display).every(c=>"value" in (calculateSimulator(config).get(c.id)??{}));}
export function operandUses(o:SimOperand,id:string){return "ref" in o&&o.ref===id;}
