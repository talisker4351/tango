/* ============================================================
   sw.js … オフラインでも開けるように、アプリのファイルをiPhoneに保存する
   ・ふだんは保存したファイルで開く（速い・通信不要）
   ・開くたびに裏でGitHubの内容と見比べ、変わっていたら入れ替えて知らせる
   ファイルを増やした時は、下の FILES に名前を足してください。
   ============================================================ */
const CACHE = 'tango-marker';
const FILES = ['./', 'index.html', 'style.css', 'sample.js', 'logic.js', 'store.js', 'app.js', 'words.js', 'study.js', 'log.js', 'config.js', 'start.js', 'manifest.json', 'icon-180.png', 'icon-192.png', 'icon-512.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => e.waitUntil(self.clients.claim()));

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const hit = await cache.match(e.request, { ignoreSearch: true });
    return hit || fetch(e.request);
  })());
});

self.addEventListener('message', (e) => {
  if (e.data === 'check') e.waitUntil(check(e.source));
});
// 全部そろって取れた時だけ入れ替える（新旧のファイルが混ざらないように）
async function check(client) {
  try {
    const cache = await caches.open(CACHE);
    const fresh = await Promise.all(FILES.map((f) => fetch(f, { cache: 'no-cache' })));
    if (fresh.some((r) => !r.ok)) return;
    const same = await Promise.all(FILES.map(async (f, i) => {
      const old = await cache.match(f);
      return old && (await old.text()) === (await fresh[i].clone().text());
    }));
    if (same.every(Boolean)) return;
    await Promise.all(FILES.map((f, i) => cache.put(f, fresh[i])));
    client.postMessage('updated');
  } catch { /* 電波がない時は何もしない */ }
}
