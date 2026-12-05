// 오프라인 대비 캐시. 평소엔 항상 서버에 새 버전이 있는지 확인하고 최신 파일·가격을 받음
const CACHE = 'cheonsa-v18';
const SHELL = ['./', 'index.html', 'style.css?v=17', 'app.js?v=17', 'manifest.json', 'icon.svg'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))));
  self.skipWaiting();
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))));
  self.clients.claim();
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (url.origin !== location.origin || e.request.method !== 'GET') return;
  // 네트워크 우선 + 브라우저 캐시도 매번 서버에 재확인(no-cache), 오프라인일 때만 저장본 사용
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => {
    if (r.ok) { const c = r.clone(); caches.open(CACHE).then((x) => x.put(e.request, c)); }
    return r;
  }).catch(() => caches.match(e.request)));
});
