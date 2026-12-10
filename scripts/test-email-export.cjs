// Real EMAIL renderer and API route; database/provider are isolated mocks.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const { JSDOM } = require("jsdom");
const root = path.resolve(__dirname,"..");
function loader(mocks={}) {
  const cache = new Map();
  function load(filename) {
    filename=path.resolve(filename);
    if(cache.has(filename)) return cache.get(filename).exports;
    const mod=new Module(filename,module);
    cache.set(filename,mod);
    mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
    const original=mod.require.bind(mod);
    mod.require=name=>{
      if(Object.hasOwn(mocks,name))return mocks[name];
      if(name.startsWith("@/")||name.startsWith(".")){
        const base=name.startsWith("@/")?path.join(root,"src",name.slice(2)):path.resolve(path.dirname(filename),name);
        const target=[base,base+".ts",path.join(base,"index.ts")].find(p=>fs.existsSync(p)&&fs.statSync(p).isFile());
        if(target?.endsWith(".ts"))return load(target);
      }
      return original(name);
    };
    mod._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true}}).outputText,filename);
    return mod.exports;
  }
  return relative=>load(path.join(root,relative));
}
const id="12345678-1234-4234-9234-123456789abc";
const browser="https://www.parari.app/p/"+id;
const source="[PAGE]\ntitle: Mail & <test>\nsubtitle: Newsletter\nauthor: PARARI\ndate: 2026-12-10\n\n[T]\n## Hello\n\n**bold** <script>alert(1)</script>\n[IMAGE]\nurl: https://example.com/photo.jpg\ncaption: A photo\nlinkUrl: https://example.com/hotel\n\n[LIST] Items\n- first\n- second\n\n[BUTTON] Read | https://example.com/read";
const {renderEmailPage}=loader()("src/lib/parari/email/renderEmailPage.ts");
const email=renderEmailPage(source,"fallback",browser);
const document=new JSDOM(email.html).window.document;
assert.equal(document.querySelector("h1").textContent,"Mail & <test>");
assert.equal(document.querySelector("strong").textContent,"bold");
assert.equal(document.querySelector("script"),null);
assert.equal(document.querySelector("img").getAttribute("src"),"https://example.com/photo.jpg");
assert.equal(document.querySelector("img").parentElement.href,"https://example.com/hotel");
assert.equal(document.querySelectorAll("li").length,2);
assert.ok([...document.querySelectorAll("a")].some(a=>a.href===browser));
assert.ok([...document.querySelectorAll("a")].some(a=>a.href==="https://example.com/read"));
assert.match(email.text,/Read \(https:\/\/example.com\/read\)/);
assert.throws(()=>renderEmailPage(source+"\n[LECTURE]\nid: secret","",browser),/未対応/);
assert.throws(()=>renderEmailPage(source.replace("https://example.com/read","javascript:alert(1)"),"",browser),/URL/);
assert.throws(()=>renderEmailPage(source.replace("https://example.com/photo.jpg","blob:local"),"",browser),/HTTPS/);
assert.throws(()=>renderEmailPage("[BOOK]\ntitle: private\n"+source,"",browser),/PAGE/);
assert.throws(()=>renderEmailPage(source+"\n[PAGE]\ntitle: second","",browser),/PAGE/);
function setup({visibility="public",monitor=true,owner="owner",userId="owner",sale=false,saleError=false,confirmed=true,content=source,plan="plus"}={}) {
  const sent=[];
  const rows={
    profiles:[{user_id:"owner",is_monitor:monitor}],
    parari_books:[{id,owner,title:"title",content,visibility,is_deleted:false,expires_at:null}],
    commerce_products:sale?[{id:"sale",work_id:id,product_type:"work",active:true}]:[]
  };
  const before=JSON.stringify(rows);
  const client={
    auth:{getUser:async token=>({data:{user:token==="valid"&&userId?{id:userId,email:"owner@example.com",email_confirmed_at:confirmed?"2026-01-01":null}:null},error:null})},
    from(table){
      assert.ok(table in rows);
      let result=rows[table];
      const chain={select(){return chain;},eq(k,v){result=result.filter(r=>r[k]===v);return chain;},limit(){return chain;},maybeSingle:async()=>({data:result[0]??null,error:table==="commerce_products"&&saleError?{message:"mock failure"}:null})};
      return chain;
    }
  };
  class ResendMock {constructor(){this.emails={send:async (message,options)=>{sent.push({message,options});return {data:{id:"mock"},error:null};}};}}
  const route=loader({"@/lib/billing/supabaseAdmin":{supabaseAdmin:client},"@/lib/billing/supabaseBilling":{getUserBillingByUserId:async()=>({plan,billing_status:"active"})},resend:{Resend:ResendMock}})("src/app/api/email/export/route.ts");
  return {sent,unchanged:()=>assert.equal(JSON.stringify(rows),before),call:(body={workId:id},token="valid")=>route.POST(new Request("https://example.com/api/email/export",{method:"POST",headers:token?{Authorization:"Bearer "+token}:{},body:JSON.stringify(body)}))};
}
async function main(){
  process.env.RESEND_API_KEY="fake-test-key";
  process.env.PARARI_NEWSLETTER_FROM="PARARI <newsletter@example.com>";
  const a=setup();
  assert.equal((await a.call({workId:id},"")).status,401);
  assert.equal((await setup({owner:"another"}).call()).status,404);
  assert.equal((await setup({visibility:"private"}).call()).status,422);
  assert.equal((await setup({sale:true}).call()).status,403);
  assert.equal((await setup({saleError:true}).call()).status,500);
  assert.equal((await setup({visibility:"unlisted"}).call()).status,200);
  assert.equal((await setup({monitor:false,plan:"free"}).call()).status,403);
  const result=await a.call();
  assert.equal(result.status,200);
  assert.equal(result.headers.get("cache-control"),"private, no-store");
  const preview=await result.json();
  assert.equal(preview.testEnabled,true);
  assert.equal(a.sent.length,0);
  assert.equal((await a.call({workId:id,action:"test",digest:"stale"})).status,409);
  assert.equal(a.sent.length,0);
  assert.equal((await a.call({workId:id,action:"test",digest:preview.digest,to:"other@example.com"})).status,200);
  assert.deepEqual(a.sent[0].message.to,["owner@example.com"]);
  assert.equal(a.sent[0].message.html,preview.html);
  assert.match(a.sent[0].options.idempotencyKey,/^parari-email-test\/owner\/\d+$/);
  a.unchanged();
  const b=setup({confirmed:false});
  const bPreview=await (await b.call()).json();
  assert.equal(bPreview.testEnabled,false);
  assert.equal((await b.call({workId:id,action:"test",digest:bPreview.digest})).status,403);
  assert.equal(b.sent.length,0);
  delete process.env.PARARI_NEWSLETTER_FROM;
  const c=setup();
  const cPreview=await (await c.call()).json();
  assert.equal(cPreview.testEnabled,false);
  assert.equal((await c.call({workId:id,action:"test",digest:cPreview.digest})).status,403);
  console.log("EMAIL export, authorization and isolated test sending: passed");
}
main().catch(err=>{console.error(err);process.exitCode=1;});
