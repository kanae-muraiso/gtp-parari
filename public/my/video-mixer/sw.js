// VIDEO MIXER only. Cache the anonymous app shell and explicitly prepared
// immutable Next static files. Never cache authentication, API, RSC, or media.
const CACHE="parari-video-offline-shell-v1";
const PAGE=new URL("/my/video-mixer",self.location.origin).href;
const MARKER="PARARI · PREVIEW";
function staticAsset(value){
  try{const u=new URL(value,self.location.origin);return u.origin===self.location.origin&&u.pathname.startsWith("/_next/static/")&&/\.(?:js|css|woff2?|ttf)$/.test(u.pathname)?u.href:null;}catch{return null;}
}
self.addEventListener("install",e=>e.waitUntil(self.skipWaiting()));
self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));
self.addEventListener("message",event=>{
  if(event.data?.type!=="PREPARE_VIDEO_OFFLINE"||!event.ports[0])return;
  const port=event.ports[0];
  event.waitUntil((async()=>{
    try{
      const client=event.source;
      if(!client||new URL(client.url).pathname!=="/my/video-mixer")throw Error("Invalid offline preparation page.");
      const response=await fetch(PAGE,{credentials:"omit",cache:"reload",redirect:"error"});
      if(!response.ok||!response.headers.get("content-type")?.includes("text/html"))throw Error("Anonymous app shell unavailable.");
      const html=await response.clone().text();
      if(!html.includes(MARKER)||!html.includes("My Videos"))throw Error("Incorrect app shell.");
      const urls=new Set((Array.isArray(event.data.assets)?event.data.assets:[]).map(staticAsset).filter(Boolean));
      for(const match of html.matchAll(/(?:src|href)="([^"]+)"/g)){const asset=staticAsset(match[1].replace(/&amp;/g,"&"));if(asset)urls.add(asset);}
      if(!urls.size||urls.size>500)throw Error("Unexpected app resource list.");
      const cache=await caches.open(CACHE);
      const list=[...urls];
      for(let i=0;i<list.length;i+=6)await Promise.all(list.slice(i,i+6).map(async url=>{
        if(await cache.match(url))return;
        const resource=await fetch(url,{credentials:"omit",cache:"reload",redirect:"error"});
        if(!resource.ok||resource.headers.get("content-type")?.includes("text/html"))throw Error("Could not prepare app resource.");
        await cache.put(url,resource);
      }));
      await cache.put(PAGE,response);
      port.postMessage({ok:true});
    }catch(e){port.postMessage({ok:false,error:e.message||String(e)});}
  })());
});
self.addEventListener("fetch",event=>{
  const r=event.request;if(r.method!=="GET")return;
  const url=new URL(r.url);if(url.origin!==self.location.origin)return;
  if(r.mode==="navigate"&&url.pathname==="/my/video-mixer"){
    event.respondWith((async()=>{
      const cache=await caches.open(CACHE),saved=await cache.match(PAGE);
      if(saved&&!self.navigator.onLine)return saved;
      const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),3500);
      try{return await fetch(r,{signal:controller.signal});}
      catch{return saved||new Response("Open My Videos online and enable offline access first.",{status:503});}
      finally{clearTimeout(timer);}
    })());return;
  }
  const asset=staticAsset(r.url);
  if(asset)event.respondWith((async()=>{const hit=await (await caches.open(CACHE)).match(asset);return hit||fetch(r);})());
});
