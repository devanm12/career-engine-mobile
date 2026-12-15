// Eonova phone app: keeps the app's own files on the phone so it opens offline. Your data isn't cached here
// (the page keeps the last loaded list itself); requests to Supabase always go to the network.
const CACHE = "eonova-2996745c3a90";
const FILES = ["./", "./index.html", "./app.css", "./app-core.js", "./app-screens.js", "./app-today.js", "./app-game.js", "./app-prep.js", "./app-onboard.js", "./app-extra.js", "./today.js", "./progress.js", "./crypt.js", "./pools.json", "./search.json", "./figures.js", "./game.js", "./gameart.js", "./library.js", "./reminders.js", "./jobsearch.js", "./skilltree.js", "./skillicons.js", "./resources.js", "./manifest.webmanifest", "./icon-180.png", "./icon-192.png", "./icon-512.png", "./icon-maskable-512.png", "./icon-32.png"].concat(
  ["slash", "hit", "hurt", "slam", "magic", "zap", "coins", "buy", "equip", "win", "retreat", "step", "crit"].map(n => `./sfx/${n}.mp3`));
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES))); self.skipWaiting(); });
self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))));
  self.clients.claim();
});
// reminders (phase 5): the cloud sender's messages arrive here, already decrypted by the phone
self.addEventListener("push", e => {
  let m = {};
  try { m = e.data ? e.data.json() : {}; } catch (err) { m = { body: e.data && e.data.text() }; }
  // the number on the app icon comes with each reminder, so it's right while the app is closed (iOS 16.4+, Android)
  const n = Number.isInteger(m.badge) && m.badge >= 0 ? m.badge : null;
  const badge = n === null || !self.navigator.setAppBadge ? Promise.resolve()
    : (n ? self.navigator.setAppBadge(n) : self.navigator.clearAppBadge()).catch(() => {});
  e.waitUntil(Promise.all([badge, self.registration.showNotification(m.title || "Eonova", { body: m.body || "", tag: m.tag || "eonova",
    icon: "./icon-192.png", badge: "./icon-192.png", data: { url: m.url || "./" } })]));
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
  // only good answers are kept: an error page from a hosting blip must never become the offline copy
  e.respondWith(fetch(e.request).then(r => { if (r.ok) { const copy = r.clone(); caches.open(CACHE).then(c => c.put(e.request, copy)); } return r; })
    .catch(() => caches.match(e.request).then(r => r || caches.match("./index.html"))));
});
