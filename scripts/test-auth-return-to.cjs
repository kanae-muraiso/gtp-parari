// 2026-12-26 JST / PART: Auth continuation regression (real route components, simulated Auth).
process.env.NODE_ENV = "development";
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const ts = require("typescript");
const {JSDOM} = require("jsdom");
const root = path.resolve(__dirname, "..");
const dom = new JSDOM("<div id='root'></div>", {url:"https://preview.parari.app/login"});
global.window = dom.window;
global.document = dom.window.document;
global.location = dom.window.location;
global.IS_REACT_ACT_ENVIRONMENT = true;
const React = require("react");
const {createRoot} = require("react-dom/client");
const act = React.act ?? require("react-dom/test-utils").act;
const originalFetch = global.fetch;
const originalEnv = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;
delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;

function load(file, imports = {}) {
  const source = fs.readFileSync(path.join(root, file), "utf8");
  const {outputText,diagnostics} = ts.transpileModule(source,{fileName:file,reportDiagnostics:true,compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}});
  assert.equal((diagnostics || []).filter(d=>d.category===ts.DiagnosticCategory.Error).length,0,file);
  const m={exports:{}};
  new Function("require","module","exports",outputText)(name=>Object.hasOwn(imports,name)?imports[name]:require(name),m,m.exports);
  return m.exports;
}

const continuation = load("src/lib/parari/auth/returnTo.ts");
const feedbackModule = load("src/lib/parari/auth/loginFeedback.ts");
const {classifyLoginError,LOGIN_RETRY_STORAGE_KEY,LOGIN_RETRY_WAIT_SECONDS,remainingRetrySeconds,restoreLocalRetryDeadline}=feedbackModule;
const localeModule = load("src/lib/parari/i18n/locale.ts");
const {safeAuthReturnTo,authReturnTo,authRetryHref,authCallbackError} = continuation;
const book = "/p/102b5572-d447-4d3f-9d28-b82281112b9a?lang=fr&chapter=3#read";
const application = "/access/example?application=1#form";
const newsletter = "/p/newsletter-example?issue=2#subscribe";
const cls = "/my/class/example?lesson=1";
const destinations = [book, application, newsletter, cls, "/my/video-mixer/settings", "/%E6%97%A5%E6%9C%AC%E8%AA%9E?x=a%20b#top"];

for (const target of destinations) {
  assert.equal(safeAuthReturnTo(target),target);
  assert.equal(authReturnTo(new URLSearchParams({returnTo:target})),target);
  assert.equal(authReturnTo(new URLSearchParams({next:target})),target);
  const retry = new URL(authRetryHref(target,"fr"),"https://preview.parari.app");
  assert.equal(retry.pathname,"/login"); assert.equal(retry.searchParams.get("reauth"),"1");
  assert.equal(retry.searchParams.get("lang"),"fr"); assert.equal(authReturnTo(retry.searchParams),target);
}
assert.equal(authReturnTo(new URLSearchParams({returnTo:book,next:application})),book);
for(const invalid of [null,"", "https://outside.example", "//outside.example", "/\\outside.example", "/\t/outside.example", "/a/..//outside.example", "/%2Foutside.example", "/%5Coutside.example", "/%00x", "/%", "/login?next=/p/example", "/auth/callback/", "/%6Cogin"]){
  assert.equal(safeAuthReturnTo(invalid),"/",String(invalid));
}
assert.equal(authCallbackError(new URL("https://preview.parari.app/auth/callback?error_code=otp_expired")),"auth.linkInvalid");
assert.equal(authCallbackError(new URL("https://preview.parari.app/auth/callback#error=access_denied")),"auth.failed");
assert.equal(authCallbackError(new URL("https://preview.parari.app/auth/callback?code=ok")),null);

let calls, account, router, activeRoot;
const session={access_token:"simulated-token"};
const translator = (_lang,key) => key;
function init(url, opts={}) {
  dom.reconfigure({url:`https://preview.parari.app${url}`});
  global.location=dom.window.location;
  if(!opts.preserveWait) window.sessionStorage.clear();
  calls={replace:[],exchange:[],getSession:0,claim:[],sent:[],video:0,preferred:[]};
  router={replace:p=>calls.replace.push(p)};
  account=opts.noClient?null:{auth:{
    getSession:async()=>{ calls.getSession++; if(opts.getThrows)throw Error("simulated outage");return {data:{session:opts.session===false?null:session},error:null}; },
    exchangeCodeForSession:async code=>{calls.exchange.push(code);return {error:opts.exchangeError??null};},
    signInWithOtp:async params=>{calls.sent.push(params); if(opts.sendThrows)throw Error("simulated outage");if(opts.sendDeferred)return opts.sendDeferred;return {error:opts.sendError??null};},
  }};
  global.fetch=async (url,options)=>{
    calls.claim.push(options);
    throw Error("Sign-in must not mutate APPLICATION history: " + url);
  };
  const preferred={usePreferredUiLocale:()=>({locale:localeModule.normalizeUiLocale(new URLSearchParams(window.location.search).get("lang"))??"ja",t:key=>key}),setPreferredUiLocale:lang=>calls.preferred.push(lang)};
  return {
    "next/navigation":{useRouter:()=>router},
    "../../../lib/supabaseClient":{supabase:account},"../../lib/supabaseClient":{supabase:account},
    "@/components/parari/settings/PreferredUiLocale":preferred,
    "@/lib/parari/i18n/locale":localeModule,
    "@/lib/parari/i18n/messages":{translate:translator},
    "@/lib/parari/workspace/videoHome":{rememberVideoHome:async()=>{calls.video++;}},
    "@/lib/parari/auth/returnTo":continuation,
    "@/lib/parari/auth/loginFeedback":feedbackModule,
    "@/components/parari/settings/PublicLocaleSelect":()=>null,
    "@/components/parari/auth/LoginTurnstile":()=>null,
  };
}
async function mount(file,imports){
  const Page=load(file,imports).default;
  activeRoot=createRoot(document.getElementById("root"));
  await act(async()=>{activeRoot.render(React.createElement(React.StrictMode,null,React.createElement(Page)));});
  await act(async()=>{});
}
async function unmount(){if(activeRoot){await act(async()=>activeRoot.unmount());activeRoot=null;}}
const login="src/app/login/page.tsx",callback="src/app/auth/callback/page.tsx";
const link=(target,extra="")=>`/auth/callback?returnTo=${encodeURIComponent(target)}&lang=fr${extra}`;

async function enterEmail(value="reader@example.invalid"){
  const input=document.querySelector("input[type=email]"); assert.ok(input);
  const set=Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set;
  await act(async()=>{set.call(input,value);input.dispatchEvent(new window.Event("input",{bubbles:true}));});
}
async function submit(){
  const form=document.querySelector("form");assert.ok(form);
  await act(async()=>form.dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true})));
}

async function sendEmail(){await enterEmail();await submit();}
const body=()=>document.body.textContent;
const alert=()=>document.querySelector('[role="alert"]')?.textContent;
const send=()=>document.querySelector("button[type=submit]");
const now=Date.now;
(async()=>{
  try{
    await mount(login,init(`/login?next=${encodeURIComponent(application)}&lang=fr`));
    assert.deepEqual(calls.replace,[application]); await unmount();
    await mount(login,init(`/login?returnTo=${encodeURIComponent(book)}&lang=fr`,{session:false}));
    assert.equal(calls.replace.length,0); await sendEmail();
    assert.equal(calls.sent.length,1); assert.ok(body().includes("login.inbox"));assert.ok(body().includes("login.sent")); const emailTarget=new URL(calls.sent[0].options.emailRedirectTo);
    assert.equal(emailTarget.pathname,"/auth/callback");assert.equal(authReturnTo(emailTarget.searchParams),book);assert.equal(emailTarget.searchParams.get("lang"),"fr"); await unmount();
    await mount(login,init(authRetryHref(book,"fr")));
    assert.equal(calls.replace.length,0);assert.ok(document.querySelector("form"));await unmount();
    await mount(login,init("/login?returnTo=%2F%2Foutside.example&lang=fr"));
    assert.deepEqual(calls.replace,["/?lang=fr"]);await unmount();
    await mount(login,init("/login",{getThrows:true}));assert.ok(document.querySelector("form"));assert.equal(calls.replace.length,0); await unmount();
    await mount(login,init("/login",{session:false,sendThrows:true}));await sendEmail();
    assert.equal(alert(),"login.outcomeUnknown");assert.equal(send().disabled,true);assert.equal(calls.sent.length,1);await unmount();

    // Provider outcomes remain authoritative; the local deadline is only a UI guard.
    assert.equal(classifyLoginError({status:429}),"rateLimited");
    for(const code of ["over_email_send_rate_limit","over_request_rate_limit"])assert.equal(classifyLoginError({code}),"rateLimited");
    assert.equal(classifyLoginError({code:"captcha_failed",status:400}),"securityRejected");
    assert.equal(classifyLoginError({status:400}),"rejected");
    for(const e of [new Error("network"),{status:408},{status:503},null])assert.equal(classifyLoginError(e),"unknown");
    assert.equal(remainingRetrySeconds(12001,10000),3);
    assert.equal(restoreLocalRetryDeadline("invalid",10000),0);
    assert.equal(restoreLocalRetryDeadline("10001",10000),10001);
    assert.equal(restoreLocalRetryDeadline("1000000",10000),0);

    let clock=now();Date.now=()=>clock;
    await mount(login,init("/login",{session:false,sendError:{status:429,code:"over_email_send_rate_limit",message:"sensitive provider message"}}));
    await sendEmail();assert.equal(calls.sent.length,1);
    assert.ok(alert().includes("login.rateLimited"));assert.ok(alert().includes("login.rateLimitUnknown"));
    assert.ok(!body().includes("sensitive provider message"));assert.ok(!body().includes("login.inbox"));
    assert.equal(send().disabled,true);assert.ok(body().includes("login.retryButtonHint"));
    assert.equal(Number(window.sessionStorage.getItem(LOGIN_RETRY_STORAGE_KEY)),clock+LOGIN_RETRY_WAIT_SECONDS*1000);
    await enterEmail("other@example.invalid");await submit();assert.equal(calls.sent.length,1);
    await unmount();
    // Reload / change address must not reset a same-tab waiting period.
    await mount(login,init("/login",{session:false,preserveWait:true}));
    await enterEmail("other@example.invalid");assert.equal(send().disabled,true);await submit();assert.equal(calls.sent.length,0);
    clock+=LOGIN_RETRY_WAIT_SECONDS*1000;
    await act(async()=>window.dispatchEvent(new window.Event("focus")));
    assert.equal(send().disabled,false);assert.equal(calls.sent.length,0,"never send automatically");
    await submit();assert.equal(calls.sent.length,1);assert.ok(body().includes("login.inbox"));
    await unmount();Date.now=now;

    await mount(login,init("/login",{session:false,sendError:{status:400,code:"validation_failed"}}));
    await sendEmail();assert.equal(alert(),"login.rejected");assert.equal(send().disabled,false);await unmount();
    let resolveSend;const deferred=new Promise(resolve=>{resolveSend=resolve;});
    await mount(login,init("/login",{session:false,sendDeferred:deferred}));
    await enterEmail();
    await act(async()=>{const form=document.querySelector("form");for(let i=0;i<2;i++)form.dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true}));});
    assert.equal(calls.sent.length,1);assert.ok(send().disabled);assert.ok(document.querySelector("input").disabled);
    await act(async()=>resolveSend({error:null}));
    assert.ok(body().includes("login.inbox"));assert.equal(calls.sent.length,1);await unmount();

    for(const target of [book,application,newsletter,cls]){
      await mount(callback,init(link(target,"&code=one-use")));
      assert.deepEqual(calls.exchange,["one-use"]);assert.equal(calls.claim.length,0);assert.deepEqual(calls.replace,[target]);await unmount();
    }
    await mount(callback,init(`/auth/callback?next=${encodeURIComponent(application)}`));assert.deepEqual(calls.replace,[application]);await unmount();
    await mount(callback,init(link(book,"&error_code=otp_expired")));
    assert.equal(calls.getSession,0);assert.equal(calls.claim.length,0);assert.equal(calls.replace.length,0);
    assert.equal(alert(),"auth.linkInvalid");assert.equal(document.querySelector("a").textContent,"auth.reissueLink");
    const retry=new URL(document.querySelector("a").href);assert.equal(authReturnTo(retry.searchParams),book);assert.equal(retry.searchParams.get("reauth"),"1");await unmount();
    await mount(callback,init(link(book,"#error=access_denied")));assert.equal(calls.getSession,0);assert.equal(calls.replace.length,0);await unmount();
    await mount(callback,init(link(book,"&code=expired"),{exchangeError:{code:"otp_expired"}}));assert.equal(calls.getSession,0);assert.equal(calls.claim.length,0);assert.ok(document.querySelector("a"));assert.equal(alert(),"auth.linkInvalid");await unmount();
    await mount(callback,init(link(book),{session:false}));assert.equal(calls.claim.length,0);assert.ok(document.querySelector("a"));assert.equal(alert(),"auth.noSession");await unmount();
    await mount(callback,init(link(application,"&code=one-use"),{claimFails:true}));assert.equal(calls.claim.length,0);assert.deepEqual(calls.replace,[application]);await unmount();
    await mount(callback,init(link("/my/video-mixer/settings","&code=one-use")));assert.equal(calls.video,1);assert.deepEqual(calls.replace,["/my/video-mixer/settings"]);await unmount();
    await mount(callback,init(link("/a/..//outside.example")));assert.deepEqual(calls.replace,["/"]);await unmount();
    console.log("PASS: send acceptance/denial/unknown, cooldown and duplicate prevention, shared same-origin continuation, legacy next, retry, 4 work/operation routes, Strict Mode exchange, no automatic APPLICATION claim and VIDEO preference preservation (simulated Auth, real components).");
  }finally{
    await unmount();Date.now=now;global.fetch=originalFetch;
    if(originalEnv===undefined) delete process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY;else process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY=originalEnv;
    dom.window.close();
  }
})().catch(error=>{console.error(error);process.exitCode=1;});
