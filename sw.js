/* 오프라인에서도 열리도록 앱 파일과 글꼴을 저장해 둡니다. 앱 파일을 고치면 VERSION을 올리세요. */
const VERSION = 'ict-v5';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'icons/icon.svg', 'icons/icon-192.png', 'icons/icon-512.png',
  'js/store.js', 'js/zip.js', 'js/ui.js', 'js/sortable.js', 'js/lock.js', 'js/home.js', 'js/editor.js', 'js/memo.js', 'js/backup.js', 'js/settings.js', 'js/sync.js', 'js/desk.js', 'js/app.js', 'js/vendor/docx.iife.js', 'js/vendor/tiptap.bundle.js'];
self.addEventListener('install', (e) => { e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', (e) => { e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== VERSION && k !== 'ict-fonts').map((k) => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com') {
    e.respondWith(caches.open('ict-fonts').then(async (c) => { const hit = await c.match(e.request); if (hit) return hit; const res = await fetch(e.request); if (res.ok || res.type === 'opaque') c.put(e.request, res.clone()); return res; }));
    return;
  }
  if (url.origin !== location.origin) return;
  // 앱 파일: 네트워크 먼저, 안 되면 저장본
  e.respondWith(fetch(e.request).then((res) => { const copy = res.clone(); caches.open(VERSION).then((c) => c.put(e.request, copy)); return res; }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
});
