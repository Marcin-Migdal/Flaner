// PROTOTYPE (#456), never merge. Bundled by build.mjs into public/push-trial/app.js.
import { initializeApp } from "firebase/app";
import { getMessaging, onRegistered, register } from "firebase/messaging";

const el = (id) => document.getElementById(id);
const log = (text) => { el("log").textContent = `${new Date().toLocaleTimeString("pl-PL")} ${text}\n${el("log").textContent}`; };

// The key arrives once as #k=... and stays on this device, so the installed app has it too.
const hashKey = new URLSearchParams(location.hash.slice(1)).get("k");
if (hashKey) { localStorage.setItem("trial-key", hashKey); history.replaceState(null, "", location.pathname); }
const label = matchMedia("(display-mode: standalone)").matches ? "installed app" : "browser tab";

async function api(body) {
  const res = await fetch("/api/push-trial", {
    method: "POST", keepalive: true,
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ key: localStorage.getItem("trial-key"), ...body }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(JSON.stringify(json));
  return json;
}
const run = (id, action) => el(id).addEventListener("click", () => action().catch((e) => log(`BŁĄD ${e.message}`)));

const messaging = getMessaging(initializeApp(__FIREBASE_CONFIG__));
let registration;
onRegistered(messaging, (fid) => {
  localStorage.setItem("fid", fid);
  log(`FID: ${fid}`);
  api({ action: "register", fid, label }).then(() => log("Zapisane na serwerze. Gotowe."), (e) => log(`BŁĄD ${e.message}`));
});

run("enable", async () => {
  const permission = await Notification.requestPermission();
  log(`Zgoda: ${permission}`);
  if (permission !== "granted") return;
  registration = await navigator.serviceWorker.register("/push-trial/sw.js", { scope: "/push-trial/" });
  await navigator.serviceWorker.ready;
  await register(messaging, { serviceWorkerRegistration: registration });
});
run("send", async () => {
  log("Wyślę za 15 s. Zamknij aplikację i zablokuj ekran.");
  await api({ action: "send", fid: localStorage.getItem("fid"), delaySeconds: 15, scenario: `self, ${label}`, title: "Anna Kowalska", body: "Zaprasza Cię do znajomych" });
});
run("drop", async () => {
  registration ??= await navigator.serviceWorker.getRegistration("/push-trial/");
  const subscription = await registration?.pushManager.getSubscription();
  log(`Subskrypcja usunięta: ${subscription ? await subscription.unsubscribe() : "nie było jej"}; online: ${navigator.onLine}`);
});
log(`Tryb: ${label}; zgoda: ${Notification.permission}; klucz: ${localStorage.getItem("trial-key") ? "jest" : "BRAK"}`);
