// Server-only deployment and deletion gates. No provider requests or credentials.
import "server-only";
export const INSTAGRAM_PRODUCTION_ORIGIN="https://parari.app";
const PREVIEW_DB="https://nthvimbghnxiqrilwgkp.supabase.co";
const PRODUCTION_DB="https://gqlwepkldjxqvlfxsoel.supabase.co";
type Env=Record<string,string|undefined>;
const callbackPath="/api/instagram/oauth/callback";
function validDb(env:Env,expected:string){return env.NEXT_PUBLIC_SUPABASE_URL===expected||env.NEXT_PUBLIC_SUPABASE_URL===expected+"/";}
function callbackOrigin(env:Env):string|null{
  try{
    const url=new URL(env.PARARI_INSTAGRAM_REDIRECT_URI??"");
    if(url.protocol!=="https:"||url.port||url.username||url.password||url.search||url.hash||url.pathname!==callbackPath)return null;
    return url.origin;
  }catch{return null;}
}
// Lifecycle access is deliberately independent of the posting/UI toggles.
// Leave the data flag on after initial rollout, including during a posting pause.
export function instagramDataOrigin(env:Env=process.env):string|null{
  if(env.VERCEL_ENV==="production"){
    return env.PARARI_INSTAGRAM_PRODUCTION_DATA_ENABLED==="1"&&validDb(env,PRODUCTION_DB)?INSTAGRAM_PRODUCTION_ORIGIN:null;
  }
  if(env.VERCEL_ENV!=="preview"||env.NEXT_PUBLIC_PARARI_REELS_ENABLED!=="1"||!validDb(env,PREVIEW_DB))return null;
  const origin=callbackOrigin(env);
  return origin&&origin!==INSTAGRAM_PRODUCTION_ORIGIN?origin:null;
}
// Connect or publish only on the exact configured deployment and database.
// Production requires an additional explicit release gate, separate from cleanup.
export function instagramProviderOrigin(env:Env=process.env):string|null{
  if(env.NEXT_PUBLIC_PARARI_REELS_ENABLED!=="1")return null;
  if(env.VERCEL_ENV==="production"&&env.PARARI_INSTAGRAM_PRODUCTION_ENABLED!=="1")return null;
  const dataOrigin=instagramDataOrigin(env),redirectOrigin=callbackOrigin(env);
  return dataOrigin&&redirectOrigin===dataOrigin?dataOrigin:null;
}
