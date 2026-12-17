// Internal tool document delivery: test the real route without logging its private payload.
const assert=require("node:assert/strict"),fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const {brotliCompressSync}=require("node:zlib");
const file=path.resolve(__dirname,"../src/app/api/internal/ssot-tool/route.ts");
const mod=new Module(file,module);mod.filename=file;mod.paths=Module._nodeModulePaths(path.dirname(file));
const originalRequire=mod.require.bind(mod);
let auth={ok:false,status:401};
mod.require=name=>name==="@/lib/auth/internalAdmin"?{authenticateInternalAdmin:async()=>auth}:originalRequire(name);
mod._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,file);
const {GET}=mod.exports;
const key="PARARI_SSOT_TOOL_BR",previous=process.env[key];
async function main(){
  const payload=process.argv[2]?fs.readFileSync(process.argv[2]):null;
  process.env[key]=(payload?brotliCompressSync(payload):brotliCompressSync(Buffer.from("not trusted"))).toString("base64");
  for(const status of [401,403]){auth={ok:false,status};const response=await GET({});assert.equal(response.status,status);assert.equal(await response.text(),"");assert.equal(response.headers.get("cache-control"),"private, no-store");}
  auth={ok:true};
  if(payload){const response=await GET({});assert.equal(response.status,200);assert.equal(response.headers.get("content-type"),"text/plain; charset=utf-8");assert.deepEqual(Buffer.from(await response.arrayBuffer()),payload);}
  process.env[key]=brotliCompressSync(Buffer.from("not trusted")).toString("base64");
  assert.equal((await GET({})).status,503);
  process.env[key]="corrupt";assert.equal((await GET({})).status,503);
  delete process.env[key];assert.equal((await GET({})).status,503);
  console.log("PASS: admin authentication, no-store, "+(payload?"exact private artifact, ":"")+"invalid/missing artifact fails closed.");
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>{if(previous===undefined)delete process.env[key];else process.env[key]=previous;});
