// Service worker de Rural360: la app abre sin internet.
const VERSION = '0.32.0';
const CACHE = 'rural360-' + VERSION;
const CORE = [
  '/', '/index.html', '/manifest.webmanifest', '/css/app.css',
  '/js/config.js', '/js/app.js', '/js/db.js', '/js/sync.js', '/js/catalog.js', '/js/ui.js', '/js/views.js', '/js/admin.js', '/js/clinica.js', '/js/peldi.js', '/js/avisos.js', '/js/consulta.js', '/js/contenido.js', '/js/obstetricia.js', '/js/crecimiento.js', '/js/cie10.js', '/js/documentos.js', '/js/escalas.js', '/js/prog.js', '/js/aiepi.js', '/js/clases.js', '/js/inmuno.js', '/js/enfermeria.js', '/js/odonto.js', '/js/urgencias.js', '/js/hearts.js', '/js/vademecum.js', '/js/turnos.js', '/js/informes.js', '/js/gestion.js', '/js/tramites.js', '/js/cuenta.js', '/js/dictado.js', '/js/plantilla-voz.js', '/js/pras.js', '/js/cronograma.js', '/js/examen.js', '/js/mudanza.js', '/js/biblioteca.js', '/js/xlsx.js', '/js/plaza.js', '/js/hojas.js', '/js/inicio-rural.js', '/js/odonto-guia.js', '/js/enf-guia.js', '/js/formularios.js', '/formatos/MSP_001.xlsx', '/formatos/MSP_002.xlsx', '/formatos/MSP_003.xlsx', '/formatos/MSP_005.xlsx', '/formatos/MSP_006.xlsx', '/formatos/MSP_007.xlsx', '/formatos/MSP_008.xlsx', '/formatos/MSP_010A.xlsx', '/formatos/MSP_010B.xlsx', '/formatos/MSP_012A.xlsx', '/formatos/MSP_012B.xlsx', '/formatos/MSP_013A.xlsx', '/formatos/MSP_013B.xlsx', '/formatos/MSP_016.xlsx', '/formatos/MSP_017.xlsx', '/formatos/MSP_018.xlsx', '/formatos/MSP_018A.xlsx', '/formatos/MSP_019.xlsx', '/formatos/MSP_020.xlsx', '/formatos/MSP_022.xlsx', '/formatos/MSP_024.xlsx', '/formatos/MSP_033.xlsx', '/formatos/MSP_038.xlsx', '/formatos/MSP_051.xlsx', '/formatos/MSP_053.xlsx', '/formatos/MSP_054.xlsx', '/formatos/MSP_055.xlsx', '/formatos/MSP_ANEXO-2.xlsx', '/formatos/MSP_EPI-1.xlsx', '/js/vendor/jspdf.umd.min.js', '/data/oms.json', '/data/cie10.txt', '/data/cnmb.json',
  '/js/vendor/supabase.js', '/assets/logo.svg', '/assets/meducators.png', '/assets/meducators-blanco.png', '/assets/meducators-mark-blanco.png', '/assets/fonts/atkinson-hyperlegible-latin-400-normal.woff2', '/assets/fonts/atkinson-hyperlegible-latin-700-normal.woff2', '/assets/icons/icon-192.png', '/assets/icons/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(CORE)));
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== CACHE) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'SKIP_WAITING') self.skipWaiting();
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;           // Supabase y otros: siempre a la red
  if (url.pathname === '/version.json') return;          // siempre fresco
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req).catch(() => caches.match('/index.html')));
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => hit || fetch(req).then((res) => {
      if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
      return res;
    }))
  );
});

// Al tocar un aviso (clase nueva, clase en vivo): abrir la app en esa pantalla
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const ruta = e.notification.data?.ruta || '#/inicio';
  e.waitUntil((async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const w = wins.find((c) => new URL(c.url).origin === location.origin);
    if (w) { await w.focus(); w.postMessage({ tipo: 'ir', ruta }); return; }
    await self.clients.openWindow('/' + ruta);
  })());
});
