// src/lib/parari/simulator/templates.ts — 2026-12-30 JST
// PART: Templates become independent authored SSOT copies. Values are illustrative.
import type {SimulatorConfig,SimInput,SimCalculation,SimOp,SimOperand} from "./model";
export const SIM_TEMPLATE_IDS=["blank","classroom","cac","ltv"] as const;
export type SimTemplateId=typeof SIM_TEMPLATE_IDS[number];
const input=(id:string,label:string,value:number,unit:string,max=1000000,step=1):SimInput=>({id,label,default:value,min:0,max,step,unit,control:"number"});
const ref=(ref:string):SimOperand=>({ref});
const calc=(id:string,label:string,op:SimOp,a:string,b:string|number,unit="円",display=false,decimals=0):SimCalculation=>({id,label,op,left:ref(a),right:typeof b==="number"?{value:b}:ref(b),unit,display,decimals});
const sharedInputs=()=>[input("n","生徒数",20,"人",100),input("fee","月謝",8000,"円",100000),input("fixed","月間固定費",20000,"円"),input("rate","変動費率",10,"%",100),input("hours","月間実働時間",24,"時間",1000),input("wage","本人の時間評価",2000,"円/時",100000)];
export function simulatorTemplate(id:SimTemplateId,ja=true):SimulatorConfig{
 if(id==="blank")return {version:1,title:ja?"新しいシミュレーター":"New simulator",description:"",inputs:[input("a",ja?"入力1":"Input 1",1,"",10000),input("b",ja?"入力2":"Input 2",2,"",10000)],calculations:[calc("result",ja?"計算結果":"Result","add","a","b","",true,2)],note:""};
 if(id==="classroom")return {version:1,title:"教室経営シミュレーター",description:"数値を変更して、月間収益を試算します。",inputs:sharedInputs(),calculations:[
 calc("revenue","月間売上","mul","n","fee","円",true),calc("variable","変動費","pct","revenue","rate"),calc("cost","合計経費","add","fixed","variable"),calc("profit","経費控除後利益","sub","revenue","cost","円",true),calc("time","本人の時間費用","mul","hours","wage"),calc("surplus","時間評価控除後余剰","sub","profit","time","円",true),calc("hourly","時間あたり利益","div","profit","hours","円/時",true,0)
 ],note:"仮定に基づく試算です。税・社会保険等は未算入。生徒数に応じた授業時間や定員は自動変更されません。"};
 if(id==="cac")return {version:1,title:"顧客獲得費用（CAC）",description:"実際の有料入会数を基準に試算します。",inputs:[input("cash","月間集客支出",10000,"円"),input("hours","新規集客時間",17,"時間",1000),input("wage","本人の時間評価",2000,"円/時",100000),input("joined","有料入会数",2,"人",1000),input("trial","体験参加数",5,"人",1000),input("trialJoined","体験経由の有料入会数",2,"人",1000)],calculations:[calc("time","集客の時間費用","mul","hours","wage"),calc("cost","時間込み総費用","add","cash","time"),calc("cashCac","現金CAC","div","cash","joined","円/人",true),calc("totalCac","時間込みCAC","div","cost","joined","円/人",true),calc("ratio","体験入会比率","div","trialJoined","trial",""),calc("conversion","体験入会率","mul","ratio",100,"%",true,1)],note:"仮定に基づく試算です。入会ゼロの場合はCACを算出できません。体験経由の入会数は実際の参加数以下を入力してください。"};
 return {version:1,title:"顧客継続とLTV",description:"一人の顧客から得られる累計収益を試算します。",inputs:[...sharedInputs(),input("months","継続期間",6,"か月",240),input("cac","時間込み顧客獲得費用",22000,"円")],calculations:[calc("variable","一人あたり変動費","pct","fee","rate"),calc("fixedEach","一人あたり固定費","div","fixed","n"),calc("time","継続業務時間費用","mul","hours","wage"),calc("timeEach","一人あたり時間費用","div","time","n"),calc("cost","一人あたり合計現金費用","add","variable","fixedEach"),calc("allCost","一人あたり総費用","add","cost","timeEach"),calc("monthly","一人あたり月間余剰","sub","fee","allCost","円",true),calc("sales","累計売上","mul","fee","months","円",true),calc("gross","獲得費控除前余剰","mul","monthly","months","円",true),calc("net","獲得費控除後余剰","sub","gross","cac","円",true)],note:"仮定に基づく満席按分の試算。税・社会保険等は未算入。新規集客時間はCACのみに計上します。"};
}
