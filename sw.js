// PDF Studio – Service Worker: Installierbarkeit, Offline-Start, Dateien über "Teilen" empfangen
// Alle Pfade relativ zum Ordner des Service Workers (funktioniert unter / und unter /pdf-studio/)
const CACHE = 'pdfstudio-v2';
const SHARE = 'pdfstudio-share';
const BASE = new URL('./', self.location).pathname;
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon.svg'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).catch(() => {})); self.skipWaiting(); });
self.addEventListener('activate', e => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k !== CACHE && k !== SHARE) await caches.delete(k);
  await self.clients.claim();
})()));
self.addEventListener('fetch', e => {
  const req = e.request; const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === 'POST' && url.pathname === BASE + 'share') {
    e.respondWith((async () => {
      try {
        const fd = await req.formData(); const files = fd.getAll('files').filter(f => f && f.size !== undefined);
        const c = await caches.open(SHARE);
        for (const k of await c.keys()) await c.delete(k);
        let i = 0;
        for (const f of files) await c.put(BASE + 'shared-file/' + (i++), new Response(f, { headers: { 'Content-Type': f.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(f.name || ('datei' + i)) } }));
        return Response.redirect(BASE + '?shared=' + i, 303);
      } catch (err) { return Response.redirect(BASE + '?shared=0', 303); }
    })());
    return;
  }
  if (req.method !== 'GET') return;
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).then(r => { const cp = r.clone(); caches.open(CACHE).then(c => c.put(BASE, cp)); return r; }).catch(() => caches.match(BASE)));
    return;
  }
  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
