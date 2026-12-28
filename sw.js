// Guarda o app no celular para abrir sem internet.
const CACHE = "aprova-ne-v11";
const ARQUIVOS = ["./", "index.html", "data.json", "manifest.webmanifest", "icon-192.png", "icon-512.png", "privacidade.html"];
self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  // Só cuida dos arquivos do próprio app; login e banco de dados (Google/Firebase) passam direto.
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Tenta a internet primeiro (pega sempre a versão nova); sem internet, usa a cópia guardada.
  e.respondWith(fetch(e.request.url, {cache: "no-cache", credentials: "same-origin"}).then(r => { if (r.ok){ const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
