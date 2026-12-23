// The build id placeholder below is replaced at build time (see vite.config.js), so every deploy changes this
// file: browsers then install the new worker and activate deletes the previous cache.
const CACHE = 'conecta-shell-__BUILD_ID__';
const SHELL = ['/', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/manifest.webmanifest'];

self.addEventListener('message', event => {
  if (event.data?.type === 'SKIP_WAITING') event.waitUntil(self.skipWaiting());
});
// When the site sits behind a login (Cloudflare Access), an expired session turns requests into
// redirects to the login page. Only direct, successful same-origin responses are cacheable, so
// the login page is never stored in place of the app.
const cacheable = response => response.ok && !response.redirected && response.type === 'basic';

async function addFresh(cache, paths) {
  await Promise.all(paths.map(async path => {
    const response = await fetch(path, { credentials: 'same-origin' });
    if (!cacheable(response)) throw new Error(`Not cacheable: ${path}`);
    await cache.put(path, response);
  }));
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await addFresh(cache, SHELL);
    const html = await (await cache.match('/')).text();
    const assets = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(match => match[1]);
    await addFresh(cache, assets);
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith('conecta-shell-') && key !== CACHE).map(key => caches.delete(key)))));
});
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (event.request.method !== 'GET' || url.origin !== self.location.origin) return;
  if (event.request.mode === 'navigate') {
    event.respondWith(fetch(event.request).catch(() => caches.match('/')));
    return;
  }
  // Only immutable build assets and static images are cached, never API or auth responses.
  if (url.pathname.startsWith('/assets/') || url.pathname.startsWith('/images/') || SHELL.includes(url.pathname)) {
    event.respondWith(caches.match(event.request, { ignoreVary: true }).then(cached => cached || fetch(event.request).then(response => {
      // Clone before handing the response to the page, which may start reading its body.
      if (cacheable(response)) {
        const copy = response.clone();
        event.waitUntil(caches.open(CACHE).then(cache => cache.put(event.request, copy)));
      }
      return response;
    })));
  }
});
