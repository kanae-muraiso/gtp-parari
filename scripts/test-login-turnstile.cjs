const fs = require("node:fs");
const assert = require("node:assert/strict");

const login = fs.readFileSync("src/app/login/page.tsx","utf8");
const widget = fs.readFileSync("src/components/parari/auth/LoginTurnstile.tsx","utf8");

// When no public key exists, preserve existing magic-link login behavior.
assert.match(login, /const TURNSTILE_SITE_KEY = process\.env\.NEXT_PUBLIC_TURNSTILE_SITE_KEY\?\.trim\(\) \|\| ""/);
assert.match(login, /TURNSTILE_SITE_KEY && <LoginTurnstile/);
assert.match(login, /\.\.\.\(TURNSTILE_SITE_KEY \? \{ captchaToken: captchaToken! \} : \{\}\)/);
assert.match(login, /!TURNSTILE_SITE_KEY \|\| Boolean\(captchaToken\)/);

// A token is required and refreshed whenever Cloudflare protection is configured.
assert.match(login, /if \(TURNSTILE_SITE_KEY && !captchaToken\)/);
assert.match(login, /captchaResetNonce/);
assert.match(login, /setFeedback\("securityRetry"\)/);
assert.match(widget, /"expired-callback": \(\) => \{/);
assert.match(widget, /"error-callback": \(errorCode\) => \{/);
assert.match(widget, /api\.reset\(widget\.current\)/);
assert.match(widget, /turnstile\.render|api\.render/);

// The server-side CAPTCHA secret must never be embedded in the browser bundle.
assert.doesNotMatch(login + widget, /TURNSTILE_SECRET_KEY|SUPABASE_SERVICE_ROLE_KEY/);
console.log("Magic-link Turnstile rollout wiring checks passed");

// Real LoginPage + LoginTurnstile DOM test. The provider and Auth transport are
// simulated, so no CAPTCHA is bypassed and no actual email is sent.
process.env.NODE_ENV="development";
process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY="test-public-key";
const {JSDOM}=require("jsdom"), ts=require("typescript");
const dom=new JSDOM('<!doctype html><div id="root"></div>',{url:"https://preview.test.invalid/login?lang=ja"});
for(const key of ["window","document","Node","HTMLElement","Element","Event","MouseEvent","location"])global[key]=dom.window[key];
Object.defineProperty(global,"navigator",{value:window.navigator,configurable:true});
global.IS_REACT_ACT_ENVIRONMENT=true;
const React=require("react"),{createRoot}=require("react-dom/client"),{act}=React;
const transpile=src=>ts.transpileModule(src,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText;
function loadSource(src,mocks={}){
 const m={exports:{}};
 new Function("require","module","exports",transpile(src))(name=>Object.hasOwn(mocks,name)?mocks[name]:require(name),m,m.exports);
 return m.exports;
}
const ja=loadSource(fs.readFileSync("src/lib/parari/i18n/messages/ja.ts","utf8")).default;
const locale=loadSource(fs.readFileSync("src/lib/parari/i18n/locale.ts","utf8"));
const msg=key=>ja[key]??key;
const continuation=loadSource(fs.readFileSync("src/lib/parari/auth/returnTo.ts","utf8"));
const feedback=loadSource(fs.readFileSync("src/lib/parari/auth/loginFeedback.ts","utf8"));
const preferred={usePreferredUiLocale:()=>({locale:"ja",t:msg}),setPreferredUiLocale:()=>{}};
let script,settings,resetCount=0,removeCount=0,renderCount=0;
const widgetModule=loadSource(widget,{
 "next/script":{__esModule:true,default:props=>{script=props;return null}},
 "@/components/parari/settings/PreferredUiLocale":preferred,
 "@/lib/parari/i18n/locale":locale
});
const requestLog=[];
let sendError=true;
const auth={
 getSession:async()=>({data:{session:null},error:null}),
 signInWithOtp:async options=>{requestLog.push(options);return {error:sendError?{status:400,code:"captcha_failed",message:"simulated provider error"}:null}}
};
const router={replace:()=>assert.fail("Unexpected existing session")};
const LoginPage=loadSource(login,{
 "../../lib/supabaseClient":{supabase:{auth}},
 "next/navigation":{useRouter:()=>router},
 "@/components/parari/settings/PreferredUiLocale":preferred,
 "@/lib/parari/i18n/locale":locale,
 "@/components/parari/settings/PublicLocaleSelect":{__esModule:true,default:()=>null},
 "@/components/parari/auth/LoginTurnstile":widgetModule,
 "@/lib/parari/auth/returnTo":continuation,
 "@/lib/parari/auth/loginFeedback":feedback
}).default;
const root=createRoot(document.querySelector("#root"));
const send=()=>document.querySelector("button[type=submit]");
const email=()=>document.querySelector("input[type=email]");
const retry=()=>[...document.querySelectorAll("button")].find(b=>b.textContent===msg("auth.securityRetry"));
const alertText=()=>document.querySelector('[role="alert"]')?.textContent??"";
const setEmail=async value=>act(async()=>{
 Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,"value").set.call(email(),value);
 email().dispatchEvent(new window.Event("input",{bubbles:true}));
});
const click=async element=>{assert(element);await act(async()=>element.click());};
const submit=async()=>act(async()=>document.querySelector("form").dispatchEvent(new window.Event("submit",{bubbles:true,cancelable:true})));
(async()=>{
 try{
  await act(async()=>root.render(React.createElement(LoginPage)));
  await setEmail("qa@example.test");
  const inputValue=email().value;
  assert.equal(inputValue,"qa@example.test");
  assert(send().disabled);
  assert.match(document.body.textContent,/セキュリティ確認を読み込んでいます/);
  await act(async()=>script.onError());
  assert.match(alertText(),/セキュリティ確認を利用できません/);
  assert(!document.body.textContent.includes(msg("auth.securityLoading")),"script error must not also look like loading");
  assert(!retry());
  assert(send().disabled);
  await submit();assert.equal(requestLog.length,0);

  window.turnstile={
   render:(_el,options)=>{settings=options;renderCount++;return "widget-1"},
   reset:id=>{assert.equal(id,"widget-1");resetCount++},
   remove:id=>{assert.equal(id,"widget-1");removeCount++}
  };
  await act(async()=>script.onReady());
  assert.equal(renderCount,1);
  assert.match(document.body.textContent,/セキュリティを確認しています/);
  assert(send().disabled);
  // Widget success enables submission but expiration revokes the token.
  await act(async()=>settings.callback("test-token-expired"));
  assert(!send().disabled);
  assert.match(document.body.textContent,/セキュリティ確認が完了/);
  await act(async()=>settings["expired-callback"]());
  assert(send().disabled);assert.match(alertText(),/有効期限/);
  await submit();assert.equal(requestLog.length,0);
  await click(retry());assert.equal(resetCount,1);assert(!retry());
  assert.equal(email().value,inputValue);assert(send().disabled);
  await act(async()=>settings["timeout-callback"]());
  assert(send().disabled);assert.match(alertText(),/タイムアウト/);
  await click(retry());assert.equal(resetCount,2);
  // Bot rejection: no submit, no token, no app-triggered reset without a click.
  await act(async()=>settings["error-callback"]("600010"));
  assert(send().disabled);assert.match(alertText(),/600010/);
  assert.equal(resetCount,2);
  await submit();assert.equal(requestLog.length,0);
  await click(retry());assert.equal(resetCount,3);
  assert.equal(email().value,inputValue);assert(send().disabled);
  await act(async()=>settings["error-callback"]("110200"));
  assert(send().disabled);assert.match(alertText(),/110200/);assert(!retry(),"configuration error is not retried");
  await act(async()=>settings["error-callback"]("not-a-code@example.test"));
  assert(!alertText().includes("not-a-code"));assert(!retry());
  assert.equal(resetCount,3);
  // Only a fresh genuine provider callback opens the same Auth path.
  await act(async()=>settings.callback("fresh-token"));
  assert(!send().disabled);
  await click(send());
  assert.equal(requestLog.length,1);
  assert.equal(requestLog[0].email,inputValue);
  assert.equal(requestLog[0].options.captchaToken,"fresh-token");
  assert.match(requestLog[0].options.emailRedirectTo,/https:\/\/preview\.test\.invalid\/auth\/callback/);
  assert.equal(resetCount,4,"failed Auth request refreshes the challenge");
  assert(document.body.textContent.includes(msg("login.securityRejected")));
  assert(!document.body.textContent.includes("simulated provider error"));
  assert(send().disabled);assert.equal(email().value,inputValue);
  await submit();assert.equal(requestLog.length,1);
  sendError=false;
  await act(async()=>settings.callback("fresh-token-2"));
  await click(send());
  assert.equal(requestLog.length,2);
  assert.equal(requestLog[1].options.captchaToken,"fresh-token-2");
  assert(document.body.textContent.includes(msg("login.inbox")));
  assert(document.body.textContent.includes(msg("login.sent")));
  assert(document.body.textContent.includes(msg("login.retryButtonHint")));
  assert.equal(removeCount,1);
  console.log("PASS: real login UI for failed script, success, timeout, expiry, 600010, configuration error, manual recovery, input retention, token-gated Auth failure/retry and success");
 }finally{
  await act(async()=>root.unmount());
  dom.window.close();
 }
})().catch(e=>{console.error(e);process.exitCode=1});
