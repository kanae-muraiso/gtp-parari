// Actual projected reader + actual functional panel React components.
// All auth and HTTP calls are explicit in-memory fixtures; unexpected calls fail.
process.env.NODE_ENV="development";
const assert=require("node:assert/strict");
const Module=require("node:module");
let session=null;let nav=[];let requests=[];let otp=[];
const mockAuth={auth:{
 getSession:async()=>({data:{session},error:null}),
 onAuthStateChange:()=>({data:{subscription:{unsubscribe(){}}}}),
 signInWithOtp:async arg=>{otp.push(arg);return {error:null};}
},from:()=>({select(){return this;},eq(){return this;},maybeSingle:async()=>({data:{full_name:"Test Reader"}})})};
const origLoad=Module._load;
Module._load=function(name,...args){
 if(name==="server-only")return {};
 if(name==="@/lib/supabaseClient")return {supabase:mockAuth};
 if(name==="next/navigation")return {useRouter:()=>({push:url=>nav.push(url)})};
 return origLoad.call(this,name,...args);
};
require("./test-unified-viewer.cjs");
const {JSDOM}=require("jsdom");
const dom=new JSDOM('<div id="root"></div>',{url:"https://reader.test/p/fixture",pretendToBeVisual:true});
for(const key of ["window","document","Node","HTMLElement","Element","Image","Event","MouseEvent","KeyboardEvent","MutationObserver"])global[key]=dom.window[key];
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require("react");
const {createRoot}=require("react-dom/client");
const {compileReaderView}=require("../src/lib/parari/reader/compileReaderView.ts");
const {SafeReaderBody}=require("../src/components/parari/viewer-v2/SafeReaderBody.tsx");
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const applicationId=id(1),calendarId=id(2),formId=id(3),recruitmentId=id(4),occurrenceId=id(5),membershipId=id(6);
const app={id:applicationId,title:"Fixture Event",description:"Test application",application_type:"EVENT",status:"open",definition:{mode:"builder",fields:[],actionLabel:"TEST APPLY"},acceptance_mode:"instant",payment_method:"none",payment_amount:null,payment_currency:"JPY",form_id:null,remaining_slots:3,cancellation_mode:"anytime",version:1};
const fixtures={
 "/api/application/public":{key:"applicationId",id:applicationId,data:{ok:true,application:app}},
 "/api/application/guest-meta":{key:"applicationId",id:applicationId,data:{ok:true,meta:{origin:"manual",calendar_item_id:null,status:"open"}}},
 "/api/application/my-entry":{key:"applicationId",id:applicationId,data:{ok:true,entry:null}},
 "/api/calendar/panel":{key:"calendarItemId",id:calendarId,data:{ok:true,item:{id:calendarId,title:"Fixture Calendar",summary:"Test calendar",duration_minutes:60,location:"Test room",fee_amount:0,fee_currency:"JPY"},occurrences:[{id:occurrenceId,calendar_item_id:calendarId,starts_at:"2099-01-01T10:00:00Z",ends_at:"2099-01-01T11:00:00Z",timezone:"Asia/Tokyo",title:"Session",location:"Test room",status:"scheduled"}]}},
 "/api/form/public":{key:"formId",id:formId,data:{ok:true,form:{id:formId,name:"Fixture Form",description:"Test form",version:1,definition:{fields:[{id:"answer",type:"text",label:"Answer",required:true}]}}}},
 "/api/membership/public":{key:"recruitmentId",id:recruitmentId,data:{ok:true,recruitment:{id:recruitmentId,membership_id:membershipId,membership_name:"Fixture Club",membership_description:"Test club"}}},
};
let failForm=true;
global.fetch=async(input,options={})=>{
 const url=new URL(String(input),"https://reader.test");assert.equal(url.origin,"https://reader.test");
 const method=options.method||"GET";const body=options.body?JSON.parse(options.body):null;requests.push({path:url.pathname,method,body});
 if(method==="GET"){const f=fixtures[url.pathname];assert.ok(f,"Unexpected GET "+url.pathname);assert.equal(url.searchParams.get(f.key),f.id);return Response.json(f.data);}
 if(url.pathname==="/api/form/submit"){assert.equal(body.formId,formId);assert.equal(body.answers.answer,"Fixture answer");return failForm?Response.json({ok:false,message:"Fixture rejected"},{status:400}):Response.json({ok:true,submission:{id:id(8)}});}
 if(url.pathname==="/api/membership/join"){assert.equal(body.recruitmentId,recruitmentId);assert.equal(body.fullName,"Fixture Reader");assert.equal(body.action,"prepare");assert.equal(body.email,"reader@example.invalid");return Response.json({ok:true,requestId:id(9)});}
 if(url.pathname==="/api/application/guest-submit")throw Error("New guest application must not be submitted");
 if(url.pathname==="/api/application/submit"){assert.equal(body.applicationId,applicationId);assert.equal(body.formSubmissionId,null);return Response.json({ok:true,entry:{id:id(10),status:"confirmed",qualification_status:"not_required",payment_status:"not_required",application_snapshot:{}}});}
 throw Error("Unexpected request "+method+" "+url.pathname);
};
const lines=["[PAGE] Fixture","","[APPLICATION id: "+applicationId+" pstyle.width=75]","[CALENDAR id: "+calendarId+" pstyle.width=90]",'[FORM id="'+formId+'" pstyle.width=50]','[MEMBERSHIP id="'+recruitmentId+'" pstyle.gap=s]',"","[T]","End marker"];
const compiled=compileReaderView(lines.join("\n"),"feature-test");assert.ok(compiled);
const blocks=compiled.blocksBySheetId["reader-page-1"];
assert.deepEqual(blocks.filter(b=>b.kind==="panel").map(b=>b.tag),["APPLICATION","CALENDAR","FORM","MEMBERSHIP"]);
let root;
async function tick(){await React.act(async()=>{await new Promise(r=>setTimeout(r,0));});}
async function mount(){if(root)await React.act(async()=>root.unmount());root=createRoot(document.getElementById("root"));await React.act(async()=>root.render(React.createElement(SafeReaderBody,{blocks})));await tick();}
function button(label,scope=document){const b=[...scope.querySelectorAll("button")].find(b=>b.textContent.trim()===label);assert.ok(b,"missing "+label);assert.equal(b.disabled,false);return b;}
async function click(label,scope=document){await React.act(async()=>button(label,scope).click());await tick();}
async function fill(input,value){assert.ok(input);await React.act(async()=>{Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set.call(input,value);input.dispatchEvent(new window.Event("input",{bubbles:true}));});}
(async()=>{
 await mount();
 for(const title of ["Fixture Event","Fixture Calendar","Fixture Form","Fixture Club","End marker"])assert.ok(document.body.textContent.includes(title),title);
 const link=document.querySelector('a[href="/calendar/'+occurrenceId+'"]');assert.ok(link);assert.equal(link.textContent.trim(),"詳細");
 const guest=document.getElementById("application-"+applicationId);assert.ok(guest);
 assert.ok(!guest.querySelector('input[type="text"]'));assert.ok(!guest.querySelector('input[type="email"]'));
 const registerLink=[...guest.querySelectorAll("a")].find(a=>a.textContent.includes("PARARI登録・ログイン"));
 assert.ok(registerLink);const registration=new URL(registerLink.href);
 assert.equal(registration.pathname,"/login");
 const returnTo=registration.searchParams.get("returnTo");
 assert.equal(returnTo,"/p/fixture#application-"+applicationId+"-apply");
 assert.ok(guest.textContent.includes("申込済みの方：申込状況を確認する"));
 assert.equal(requests.filter(r=>r.path==="/api/application/guest-submit").length,0);
 const form=[...document.querySelectorAll("form")].find(f=>f.textContent.includes("Answer"));
 await fill(form.querySelector("input"),"Fixture answer");await click("送信する",form);assert.ok(document.body.textContent.includes("Fixture rejected"));assert.ok(form.isConnected);
 failForm=false;await click("送信する",form);assert.ok(document.body.textContent.includes("送信しました"));
 const club=[...document.querySelectorAll("form")].find(f=>f.textContent.includes("メールアドレス"));await fill(club.querySelector('input[type="text"]'),"Fixture Reader");await fill(club.querySelector('input[type="email"]'),"reader@example.invalid");await click("Fixture Clubに会員登録する",club);
 assert.equal(otp.length,1);assert.equal(otp[0].email,"reader@example.invalid");assert.ok(decodeURIComponent(otp[0].options.emailRedirectTo).includes("/membership/join/complete?requestId="+id(9)));assert.ok(document.body.textContent.includes("メールをご確認ください"));
 console.log("PASS: compiled APPLICATION registration gate and legacy lookup, CALENDAR detail href, FORM rejection/retry/success, MEMBERSHIP prepare and mocked OTP");
 session={access_token:"fixture-only",user:{id:id(11),email:"reader@example.invalid",email_confirmed_at:"2026-12-26T00:00:00Z"}};dom.reconfigure({url:"https://reader.test"+returnTo});await mount();
 assert.ok(document.body.textContent.includes("申込手続き"));
 assert.equal(requests.filter(r=>r.path==="/api/application/submit").length,0);
 await click("TEST APPLY");
 assert.equal(requests.filter(r=>r.path==="/api/application/submit").length,1);
 console.log("PASS: authenticated APPLICATION confirmation and submitted ID/payload through mock API");
 await React.act(async()=>root.unmount());root=null;dom.window.close();
})().catch(async e=>{console.error(e);if(root)await React.act(async()=>root.unmount());dom.window.close();process.exitCode=1;});
