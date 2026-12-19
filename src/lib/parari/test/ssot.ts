// TEST is a closed SSOT container. QA remains the sole question format.
import {parseBlocks} from "@/lib/parari/ssot-v2/parseBlocks";
import {prepareQuiz} from "@/lib/parari/stepbook/quiz";
import {parseQaPanel} from "@/components/parari/panels/qa/parseQaPanel";
export const testUuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type TestData={id:string;title:string;pass:number;count:number;retry:number;random:boolean;shuffle:boolean;feedback:boolean;body:string;valid:boolean;raw:string};
export type TestSummary=Pick<TestData,"id"|"title"|"pass"|"retry"|"random"|"shuffle"|"feedback"> & {count:number;workId:string};
export const defaultQuestion="[QA:select]\n[Q] 質問\n\n[A]\n*選択肢1\n選択肢2";
export function parseTest(raw:string):TestData{
 const lines=raw.replace(/\r\n/g,"\n").trim().split("\n");
 const first=lines.shift()??"",close=lines.pop();
 const fields=new Map<string,string>();
 while(lines.length&& !/^\s*\[/.test(lines[0])){
  const line=lines.shift()!,m=line.match(/^([a-zA-Z]+):[ \t]*(.*)$/);
  if(m)fields.set(m[1],m[2].trim());else if(line.trim())fields.set("invalid","1");
 }
 const id=fields.get("id")??"",title=fields.get("title")||"TEST",pass=Number(fields.get("pass")??80),count=Number(fields.get("count")??0),retry=Number(fields.get("retry")??0);
 const random=fields.get("random")==="true",shuffle=fields.get("shuffle")==="true",feedback=fields.get("feedback")==="true";
 const body=lines.join("\n").trim();
 return {id,title,pass,count,retry,random,shuffle,feedback,body,raw,valid:/^\[TEST(?:\s+[^\]]+)?\]$/.test(first)&&close==="[/TEST]"&&testUuid.test(id)&&title.length<=200&&Number.isInteger(pass)&&pass>=1&&pass<=100&&Number.isInteger(count)&&count>=0&&count<=50&&[0,1,3].includes(retry)&&!fields.has("invalid")};
}
export function serializeTest(data:TestData){
 return ["[TEST]", "id: "+data.id,"title: "+data.title.replace(/[\r\n]/g," ").slice(0,200),"pass: "+data.pass,"count: "+data.count,"retry: "+data.retry,"random: "+data.random,"shuffle: "+data.shuffle,"feedback: "+data.feedback,"",data.body.trim(),"[/TEST]"].join("\n");
}
export function createTestPanel(){return serializeTest({id:crypto.randomUUID(),title:"TEST",pass:80,count:0,retry:0,random:false,shuffle:false,feedback:false,body:defaultQuestion,valid:true,raw:""});}
export function testBank(test:TestData){
 if(!test.valid)return null;
 const blocks=parseBlocks(test.body).filter(b=>b.kind!=="text"||b.raw.trim());
 if(!blocks.length||blocks.length>200||blocks.some(b=>b.kind!=="panel"||b.tag!=="QA"))return null;
 const items=blocks.map(b=>{
  const quiz=prepareQuiz(b.raw);const qa=parseQaPanel(b.raw);
  if(!quiz||quiz.items.length!==1||qa.question.length>4000||qa.options.some(o=>o.text.length>1000)||qa.answer.length>4000||qa.guide.length>4000||/\baudience\s*=/i.test(b.raw.split("\n")[0]))return null;
  return {...quiz.items[0],guide:qa.guide,answer:qa.type==="select"||qa.type==="yesno"?qa.options.find(o=>o.correct)?.text??"":qa.answer};
 });
 if(items.some(i=>!i)||(!test.count&&items.length>50)||test.count>items.length)return null;
 return items as NonNullable<(typeof items)[number]>[];
}
export function summarizeTest(test:TestData,workId:string):TestSummary|null{
 const bank=testBank(test);if(!bank)return null;
 const {id,title,pass,retry,random,shuffle,feedback}=test;
 return {id,title,pass,retry,random,shuffle,feedback,count:test.count||bank.length,workId};
}
// null = no explicit TEST; false = invalid or ambiguous TEST. Never fall back to QA in the latter case.
export function explicitStepTest(source:string):TestData|false|null{
 const blocks=parseBlocks(source).filter(b=>b.kind==="panel"&&b.tag==="TEST");
 if(!blocks.length)return null;
 if(blocks.length!==1)return false;
 const test=parseTest(blocks[0].raw);
 return testBank(test)?test:false;
}
