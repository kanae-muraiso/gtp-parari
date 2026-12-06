// Storage Lab only. Never intercept PARARI application or API requests.
const CACHE = "parari-storage-lab-shell-v2";
const PAGE = new URL("index.html", self.registration.scope);
const CHECK = new URL("offline-check", self.registration.scope);
async function valid(response) {
  return response.ok && !response.redirected && (await response.clone().text()).includes('LAB 0.2');
}
async function cachedPage() {
  return (await caches.open(CACHE)).match(PAGE.href);
}
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const response = await fetch(PAGE.href, {cache:"reload"});
    if (!await valid(response)) throw new Error("Lab shell v0.2 unavailable");
    await (await caches.open(CACHE)).put(PAGE.href,response);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET")return;
  const url=new URL(event.request.url);
  if(url.origin!==PAGE.origin)return;
  if(url.pathname===CHECK.pathname){
    event.respondWith((async()=>new Response(JSON.stringify({version:2,cached:!!(await cachedPage())}),{headers:{"Content-Type":"application/json","Cache-Control":"no-store"}}))());
    return;
  }
  if(event.request.mode!=="navigate"||url.pathname!==PAGE.pathname)return;
  event.respondWith((async()=>{
    const cached=await cachedPage();
    // Explicit offline test uses the stored shell, without a network attempt.
    if(cached&&(url.searchParams.has("offline-test")||!self.navigator.onLine))return cached;
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),2500);
    try{
      const response=await fetch(event.request,{signal:controller.signal});
      if(await valid(response)){
        await (await caches.open(CACHE)).put(PAGE.href,response.clone());
        return response;
      }
    }catch{}finally{clearTimeout(timer)}
    return cached || new Response("Open Storage Lab online first.",{status:503});
  })());
});
