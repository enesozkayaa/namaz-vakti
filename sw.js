// =============================================================
// Namaz Vakti - servis çalışanı (ana ekrana ekleme + çevrimdışı kopya)
// Uygulamayı güncelleyip yüklerken ONBELLEK numarasını 1 artır.
// Vakitler burada saklanmaz (uygulama kendisi telefona kaydeder).
// =============================================================

const ONBELLEK = 'namaz-vakti-v14';
const DOSYALAR = [
  './', 'index.html', 'style.css', 'app.js', 'vakit-hesap.js', 'rekat.js', 'rekat-ekran.js',
  'manifest.webmanifest', 'ikonlar/ikon-192.png', 'ikonlar/ikon-512.png',
];

self.addEventListener('install', olay => {
  olay.waitUntil(caches.open(ONBELLEK).then(o => o.addAll(DOSYALAR.map(d => new Request(d, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', olay => {
  olay.waitUntil(caches.keys().then(adlar => Promise.all(adlar.filter(a => a.startsWith('namaz-vakti-') && a !== ONBELLEK).map(a => caches.delete(a)))));
  self.clients.claim();
});
self.addEventListener('fetch', olay => {
  if (olay.request.method !== 'GET') return;
  const url = new URL(olay.request.url);
  // Kendi dosyalarımız: önce internet (en yeni sürüm), olmazsa kayıtlı kopya
  const kapsam = new URL(self.registration.scope);
  if (url.origin !== kapsam.origin || !url.pathname.startsWith(kapsam.pathname)) return;
  olay.respondWith(
    fetch(olay.request.url, { cache: 'no-cache' })
      .then(cevap => { if (cevap.ok) { const k = cevap.clone(); caches.open(ONBELLEK).then(o => o.put(olay.request, k)); } return cevap; })
      .catch(() => caches.match(olay.request)),
  );
});

// Bildirime dokununca uygulamayı aç
self.addEventListener('notificationclick', olay => {
  olay.notification.close();
  olay.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => {
    if (l.length) return l[0].focus();
    return self.clients.openWindow(self.registration.scope);
  }));
});
