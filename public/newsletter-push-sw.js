// PARARI NEWSLETTER Web Push. No caching or interception of PAGE/editor requests.
self.addEventListener("push", event => {
  let data = {};
  try { data = event.data?.json() || {}; } catch {}
  const body = typeof data.body === "string" ? data.body.slice(0, 120) : "ニュースレターのお知らせがあります。";
  event.waitUntil(self.registration.showNotification("PARARI", { body, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png" }));
});
self.addEventListener("notificationclick", event => {
  event.notification.close();
  event.waitUntil(self.clients.matchAll({type:"window", includeUncontrolled:true}).then(async clients => {
    const target = new URL("/my/notifications", self.location.origin).href;
    const tab = clients.find(c => c.url === target);
    if (tab) return tab.focus();
    return self.clients.openWindow(target);
  }));
});
