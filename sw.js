// Service worker del Mus CNP: guarda toda la app y la sirve sin internet (cache-first).
// La lista de archivos y la versión están en precache.js (un solo sitio).
importScripts('precache.js');
const { CACHE, ARCHIVOS } = self.CNP_PRECACHE;

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE)
      .then(async (c) => {
        const pet = (a) => new Request(a, { cache: 'reload' });
        // Todo es esencial y atómico: si falta algo, la instalación falla y se sigue con la versión anterior.
        await c.addAll(ARCHIVOS.map(pet));
      })
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((claves) => Promise.all(claves.filter((k) => k.startsWith('cnp-mus-') && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // Otros orígenes (Supabase, etc.): siempre red, sin tocar.
  if (url.origin !== self.location.origin) return;
  e.respondWith(
    caches.open(CACHE).then(async (c) => {
      // La raíz («./») no está en la caché con ese nombre: es index.html, también sin internet.
      const esRaiz = req.mode === 'navigate' && url.pathname === new URL('./', self.location.href).pathname;
      const guardado = await c.match(esRaiz ? 'index.html' : req, { ignoreSearch: true });
      if (guardado) return guardado;
      try {
        return await fetch(req);
      } catch (err) {
        if (req.mode === 'navigate') {
          const inicio = await c.match('index.html');
          if (inicio) return inicio;
        }
        throw err;
      }
    })
  );
});
