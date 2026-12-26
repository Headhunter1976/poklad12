// Najpierw sieć, a bez internetu ostatnia zapisana kopia.
// Dzięki temu podmienione grafiki i kod widać od razu, bez zmiany numeru wersji.
const PREFIX = 'deck12-', CACHE = PREFIX + 'v2';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'data/game-data.js',
  'js/main.js', 'js/state.js', 'js/scene.js', 'js/symbols.js', 'js/assets.js', 'js/sound.js', 'js/tutorial.js', 'js/gear.js', 'js/hints.js',
  'js/vendor/three.module.min.js', 'js/vendor/OrbitControls.js', 'icons/icon-192.png', 'icons/icon-512.png'];
// Grafiki pobierane od razu, żeby gra działała bez internetu już po pierwszym otwarciu. Brak którejś nie przeszkadza.
const ART = ['assets/enemies/enemy_back.png', 'assets/enemies/enemy_body.png', 'assets/enemies/enemy_heart.png', 'assets/enemies/enemy_mind.png', 'assets/pawns/slot_1.png', 'assets/pawns/slot_2.png', 'assets/pawns/slot_3.png', 'assets/pawns/slot_4.png', 'assets/sections/section_01.jpg', 'assets/sections/section_02.jpg', 'assets/sections/section_03.jpg', 'assets/sections/section_04.jpg', 'assets/sections/section_05.jpg', 'assets/sections/section_06.jpg', 'assets/sections/section_07.jpg', 'assets/sections/section_08.jpg', 'assets/sections/section_09.jpg', 'assets/sections/section_10.jpg', 'assets/sections/section_11.jpg', 'assets/sections/section_12.jpg', 'assets/tokens/boss_mask.png', 'assets/tokens/boss_plain.png', 'assets/tokens/cannon_broken.png', 'assets/tokens/cannon_fixed.png'];

self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(caches.open(CACHE).then(async (c) => { await c.addAll(CORE); await Promise.all(ART.map((f) => c.add(f).catch(() => {}))); })); });
self.addEventListener('activate', (e) => e.waitUntil(
  // usuwa tylko własne stare kopie, inne gry pod tym samym adresem zostają nietknięte
  caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  const { request } = e;
  if (request.method !== 'GET' || !request.url.startsWith(self.registration.scope)) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    try {
      const res = await fetch(request.url, { cache: 'no-cache' });
      if (res.ok) e.waitUntil(cache.put(request.url, res.clone()));
      else if (res.status === 404) e.waitUntil(cache.delete(request.url));
      return res;
    } catch {
      return (await cache.match(request.url, { ignoreSearch: true })) || Response.error();
    }
  })());
});
