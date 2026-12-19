// Offline cache: after the first visit the app works with no network. It never sends your data anywhere.
const C = "crunchtime-v10";
const FILES = ["./", "index.html", "app.css", "app.js", "parse.mjs", "plan.mjs", "share.mjs", "pdftext.mjs", "icon.svg", "manifest.webmanifest",
  "vendor/pdfjs/pdf.min.mjs", "vendor/pdfjs/pdf.worker.min.mjs", "icsimport.mjs", "samples/chem.txt", "samples/psyc.txt", "samples/cs.txt", "samples/hist.txt"];
self.addEventListener("install", (e) => e.waitUntil(caches.open(C).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET" || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request, { ignoreSearch: true })));
});
