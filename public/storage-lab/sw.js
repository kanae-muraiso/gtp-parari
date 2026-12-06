// Storage Lab only. Never intercept PARARI application or API requests.
const CACHE = "parari-storage-lab-shell-v1";
const PAGE = new URL("index.html", self.registration.scope).href;
self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const response = await fetch(PAGE, {cache:"reload"});
    if (!response.ok || response.redirected || !(await response.clone().text()).includes('id="lab-version"')) throw new Error("Lab shell unavailable");
    await (await caches.open(CACHE)).put(PAGE,response);
    await self.skipWaiting();
  })());
});
self.addEventListener("activate",event=>event.waitUntil(self.clients.claim()));
self.addEventListener("fetch",event=>{
  if(event.request.method!=="GET" || event.request.url!==PAGE || event.request.mode!=="navigate")return;
  event.respondWith((async()=>{
    try {
      const response=await fetch(event.request);
      if(response.ok && !response.redirected && (await response.clone().text()).includes('id="lab-version"')){
        await (await caches.open(CACHE)).put(PAGE,response.clone());
        return response;
      }
    } catch {}
    return (await caches.match(PAGE)) || new Response("Open Storage Lab online first.",{status:503});
  })());
});