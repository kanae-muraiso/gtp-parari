// PARARI NEWSLETTER Web Push. No caching or interception of PAGE/editor requests.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch {}
  const body = typeof data.body === "string" ? data.body.slice(0, 120) : "ニュースレターのお知らせがあります。";
  const testId = typeof data.testId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.testId) ? data.testId : null;
  const stepbookId = typeof data.stepbookId === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data.stepbookId) ? data.stepbookId : null;
  event.waitUntil((async () => {
    let displayRequested = false;
    try {
      await self.registration.showNotification("PARARI", { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", requireInteraction: true, ...(stepbookId?{data:{stepbookId}}:{}) });
      displayRequested = true;
    } finally {
      if (testId) {
        const clients = await self.clients.matchAll({type:"window", includeUncontrolled:true});
        for (const client of clients) {
          if (new URL(client.url).pathname === "/my/notifications") client.postMessage({type:"PARARI_PUSH_TEST_RECEIPT",testId,displayRequested});
        }
      }
    }
  })());
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:"window", includeUncontrolled:true}).then(async clients => {
    const id=event.notification.data?.stepbookId;
    const target = new URL(typeof id==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)?"/p/"+id:"/my/notifications", self.location.origin).href;
    const tab = clients.find(c => c.url === target);
    if (tab) return tab.focus();
    return self.clients.openWindow(target);
  }));
});
