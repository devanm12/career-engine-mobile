// Eonova phone app: keeps the app's own files on the phone so it opens offline. Your data isn't cached here
// (the page keeps the last loaded list itself); requests to Supabase always go to the network.
const CACHE = "career-engine-v30";
const FILES = ["./", "./index.html", "./today.js", "./game.js", "./library.js", "./reminders.js", "./jobsearch.js", "./skilltree.js", "./skillicons.js", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./icon-32.png"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// reminders (phase 5): the cloud sender's messages arrive here, already decrypted by the phone
self.addEventListener("push", e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { body: e.data && e.data.text() }; }
  e.waitUntil(self.registration.showNotification(m.title || "Eonova", { body: m.body || "", tag: m.tag || "eonova",
    icon: "./icon-192.png", badge: "./icon-192.png", data: { url: m.url || "./" } }));
});
self.addEventListener("notificationclick", e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || "./", self.registration.scope).href;
  e.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(cs => {
    const c = cs.find(x => x.url.startsWith(self.registration.scope));
    return c ? c.focus().then(w => w && w.navigate ? w.navigate(url) : w) : self.clients.openWindow(url);
  }));
});
self.addEventListener("fetch", e => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin) return;     // Supabase and links: straight to the network
  // the app's files: network first (so updates arrive), the cached copy when offline
  e.respondWith(fetch(e.request).then(r => { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html"))));
});
