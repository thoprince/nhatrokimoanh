/* Mỗi lần cập nhật index.html: tăng số VERSION để máy đã cài nhận bản mới */
const VERSION = 'kimoanh-app-v11';
const CORE = ['./', './index.html', './manifest.webmanifest'];
const ICONS = ['./kimoanh-192.png', './kimoanh-512.png', './kimoanh-maskable-192.png', './kimoanh-maskable-512.png'];
const LIBS = [
  'https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js',
  'https://cdn.jsdelivr.net/npm/chart.js@4.4.1/dist/chart.umd.min.js',
  'https://cdn.jsdelivr.net/npm/html2canvas@1.4.1/dist/html2canvas.min.js',
  'https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js'
];
const CACHED_HOSTS = ['cdn.jsdelivr.net', 'fonts.googleapis.com', 'fonts.gstatic.com'];

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(VERSION);
    await cache.addAll(CORE.map((u) => new Request(u, { cache: 'reload' })));
    /* chờ thư viện tối đa 8 giây, mạng chậm vẫn cài xong app */
    await Promise.race([Promise.allSettled([...ICONS, ...LIBS].map((u) => cache.add(u))), new Promise((r) => setTimeout(r, 8000))]);
    await self.skipWaiting();
  })());
});

/* Chỉ xóa bộ nhớ của app này: nhiều app trên cùng tài khoản GitHub Pages dùng chung kho */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kimoanh-app-') && k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

async function save(key, res) {
  if (res.ok || res.type === 'opaque') {
    const copy = res.clone();
    const cache = await caches.open(VERSION);
    await cache.put(key, copy);
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        event.waitUntil(save('./index.html', res));
        return res;
      } catch (e) {
        return (await caches.match('./index.html')) || Response.error();
      }
    })());
    return;
  }

  /* Bộ nghe số (~20 MB): đã lưu thì dùng luôn, không tải lại */
  if (url.origin === location.origin && /\/(vosk\.js|vi-so-1\.tar\.gz)$/.test(url.pathname)) {
    event.respondWith(caches.match(req).then((hit) => hit || fetch(req)));
    return;
  }

  /* Google Sheets và các dịch vụ khác luôn đi thẳng ra mạng, không lưu lại */
  if (url.origin !== location.origin && !CACHED_HOSTS.includes(url.hostname)) return;

  event.respondWith((async () => {
    const hit = await caches.match(req);
    const net = fetch(req).then((res) => { event.waitUntil(save(req, res)); return res; });
    if (hit) { event.waitUntil(net.catch(() => {})); return hit; }
    return net;
  })());
});
