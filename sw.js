// GeoPainter. Copyright (C) 2026 elias75015. SPDX-License-Identifier: AGPL-3.0-or-later
// GeoPainter : garde une copie du jeu et de la carte. Réseau d'abord : une mise à jour arrive tout de suite.
// Les peintures viennent de Wikimedia Commons et ne sont pas gardées ici : il faut du réseau pour jouer.
const CACHE = 'geopainter-2', FICHIERS = ['./', './jeu.js', './carte.js', './installer.js', './installer.html', './installer-page.js', './leaflet.js', './leaflet.css', './geojson-vt.js', './carte.json', './villes.csv', './tableaux.json', './manifest.webmanifest', './icone-192.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(CACHE).then(c => c.addAll(FICHIERS.map(f => new Request(f, {cache:'no-cache'})))).then(() => self.skipWaiting())));
// Le stockage est partagé avec les autres jeux du site : on n'efface que les anciennes versions de celui-ci.
self.addEventListener('activate', e => e.waitUntil(caches.keys()
  .then(k => Promise.all(k.filter(x => x.startsWith('geopainter-') && x !== CACHE).map(x => caches.delete(x))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  const q = e.request;
  if (q.method !== 'GET' || !q.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const c = await caches.open(CACHE), nav = q.mode === 'navigate', cle = nav ? (new URL(q.url).pathname.endsWith('/installer.html') ? './installer.html' : './') : q, garde = await c.match(cle, {ignoreSearch:nav});
    const net = fetch(q.url, {cache:'no-cache'}).then(r => { if (r.ok) e.waitUntil(c.put(cle, r.clone())); return r; });
    if (!garde) return net;
    const r = await Promise.race([net.catch(() => null), new Promise(ok => setTimeout(ok, 4000, null))]); // réseau absent ou muet depuis 4 s : la copie
    return r?.ok ? r : garde;
  })());
});
