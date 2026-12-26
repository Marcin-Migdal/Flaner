// PROTOTYPE (#456), never merge.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

const time = (ms) => new Date(Number(ms)).toLocaleTimeString("pl-PL");

self.addEventListener("push", (event) => {
  const phoneReceivedAt = Date.now();
  const raw = event.data ? event.data.text() : "";
  let data = {};
  try { data = JSON.parse(raw).data ?? {}; } catch { /* shown below as a wrong shape */ }
  event.waitUntil(Promise.allSettled([
    self.registration.showNotification(data.title ?? "Nieznany kształt wiadomości", {
      body: `${data.body ?? raw} (${time(data.sentAt)} → ${time(phoneReceivedAt)})`,
      tag: data.tag, renotify: Boolean(data.tag), icon: "/flaner-icon-192.png",
    }),
    fetch("/api/push-trial", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ action: "ack", id: data.id, phoneReceivedAt, raw }),
    }),
  ]));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow("/push-trial/"));
});
