// Guarda o app no celular para abrir sem internet e recebe as notificações.
const CACHE = "aprova-ne-v18";
const ARQUIVOS = ["./", "index.html", "data.json", "manifest.webmanifest", "icon-192.png", "icon-512.png", "privacidade.html", "termos.html"];

// Toque na notificação: abre o app (ou traz para a frente se já estiver aberto).
self.addEventListener("notificationclick", e => {
  e.stopImmediatePropagation();
  e.notification.close();
  const m = (e.notification.data && e.notification.data.FCM_MSG) || {}, aba = (m.data && m.data.aba) || "";
  const link = "./" + (aba ? "?aba=" + encodeURIComponent(aba) : "");
  e.waitUntil(clients.matchAll({type: "window", includeUncontrolled: true}).then(L => {
    for (const c of L) if (c.url.startsWith(self.registration.scope) && !c.url.includes("painel")) { if (aba) c.postMessage({aba}); return c.focus(); }
    return clients.openWindow(link);
  }));
});

// Notificações enviadas pelo Firebase Cloud Messaging.
try {
  importScripts("https://www.gstatic.com/firebasejs/10.12.2/firebase-app-compat.js", "https://www.gstatic.com/firebasejs/10.12.2/firebase-messaging-compat.js");
  firebase.initializeApp({apiKey:"AIzaSyBPv-Rnyds6iaizMPkFcrwGO-6dbjEeNdI",authDomain:"aprova-nordeste.firebaseapp.com",projectId:"aprova-nordeste",storageBucket:"aprova-nordeste.firebasestorage.app",messagingSenderId:"868418540408",appId:"1:868418540408:web:8f4caee1bf22d2febc6e8d"});
  firebase.messaging();
} catch (err) { /* sem internet na instalação: o app funciona, só sem notificações */ }

self.addEventListener("install", e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(ARQUIVOS))); self.skipWaiting(); });
self.addEventListener("activate", e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k))))); self.clients.claim(); });
self.addEventListener("fetch", e => {
  const url = new URL(e.request.url);
  // Só cuida dos arquivos do próprio app; login e banco de dados (Google/Firebase) passam direto.
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  // Tenta a internet primeiro (pega sempre a versão nova); sem internet, usa a cópia guardada.
  e.respondWith(fetch(e.request.url, {cache: "no-cache", credentials: "same-origin"}).then(r => { if (r.ok){ const c = r.clone(); caches.open(CACHE).then(x => x.put(e.request, c)); } return r; }).catch(() => caches.match(e.request).then(r => r || caches.match("index.html"))));
});
