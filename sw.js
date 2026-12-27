// L'appli s'ouvre sans internet. Changer VERSION à chaque publication : la nouvelle version sert au lancement suivant.
const VERSION = 'muscu-3', FILES = ['./', 'index.html', 'style.css', 'main.js', 'app.js', 'calc.js', 'chart.js', 'store.js', 'ui.js', 'wheel.js', 'sort.js', 'chrono.js', 'supabase.js', 'manifest.webmanifest', 'icone-180.png', 'icone-192.png', 'icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(l => Promise.all(l.filter(k => k.startsWith('muscu-') && k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.match(e.request.mode === 'navigate' ? 'index.html' : e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
