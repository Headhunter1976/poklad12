// Najpierw sieć, a bez internetu ostatnia zapisana kopia.
// Dzięki temu podmienione grafiki i kod widać od razu, bez zmiany numeru wersji.
const PREFIX = 'deck12-', CACHE = PREFIX + 'v2';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'css/style.css', 'data/game-data.js',
  'js/main.js', 'js/state.js', 'js/scene.js', 'js/symbols.js', 'js/assets.js', 'js/sound.js', 'js/tutorial.js', 'js/gear.js', 'js/sky.js', 'js/net.js', 'js/turn.js', 'js/talk.js', 'data/server.js', 'js/hints.js',
  'js/vendor/three.module.min.js', 'js/vendor/OrbitControls.js', 'icons/icon-192.png', 'icons/icon-512.png'];
// Grafiki pobierane od razu, żeby gra działała bez internetu już po pierwszym otwarciu. Brak którejś nie przeszkadza.
const ART = ['assets/cards/adventure_1_a.jpg', 'assets/cards/adventure_1_b.jpg', 'assets/cards/adventure_1_c.jpg', 'assets/cards/adventure_2_b.jpg', 'assets/cards/adventure_2_c.jpg', 'assets/cards/adventure_2_d.jpg', 'assets/cards/adventure_3_b.jpg', 'assets/cards/adventure_3_c.jpg', 'assets/cards/adventure_3_d.jpg', 'assets/cards/adventure_4_b.jpg', 'assets/cards/adventure_4_c.jpg', 'assets/cards/adventure_4_d.jpg', 'assets/cards/adventure_5_b.jpg', 'assets/cards/adventure_5_c.jpg', 'assets/cards/adventure_5_d.jpg', 'assets/cards/adventure_6_b.jpg', 'assets/cards/adventure_6_c.jpg', 'assets/cards/adventure_6_d.jpg', 'assets/cards/adventure_6_e.jpg', 'assets/cards/card_1.jpg', 'assets/cards/card_2.jpg', 'assets/cards/card_3.jpg', 'assets/cards/card_5.jpg', 'assets/cards/card_6.jpg', 'assets/cards/end_lose.jpg', 'assets/cards/end_win.jpg', 'assets/enemies/enemy_back.png', 'assets/enemies/enemy_body.png', 'assets/enemies/enemy_heart.png', 'assets/enemies/enemy_mind.png', 'assets/entries/entry_cloud.png', 'assets/entries/entry_double.png', 'assets/entries/entry_moon.png', 'assets/pawns/slot_1.png', 'assets/pawns/slot_2.png', 'assets/pawns/slot_3.png', 'assets/pawns/slot_4.png', 'assets/sections/section_01.jpg', 'assets/sections/section_02.jpg', 'assets/sections/section_03.jpg', 'assets/sections/section_04.jpg', 'assets/sections/section_05.jpg', 'assets/sections/section_06.jpg', 'assets/sections/section_07.jpg', 'assets/sections/section_08.jpg', 'assets/sections/section_09.jpg', 'assets/sections/section_10.jpg', 'assets/sections/section_11.jpg', 'assets/sections/section_12.jpg', 'assets/stations/station_1.jpg', 'assets/stations/station_2.jpg', 'assets/stations/station_3.jpg', 'assets/stations/station_4.jpg', 'assets/tokens/boss_mask.png', 'assets/tokens/boss_plain.png', 'assets/tokens/cannon_broken.png', 'assets/tokens/cannon_fixed.png', 'assets/tokens/courier.png', 'assets/tokens/goal.png', 'assets/tokens/hatch_closed.jpg', 'assets/tokens/hatch_entry.png', 'assets/tokens/hatch_trap.png', 'assets/tokens/item_scroll.png', 'assets/tokens/mark_book.png', 'assets/tokens/mark_tea.png', 'assets/tokens/mastery.png', 'assets/upgrades/upg_bird.jpg', 'assets/upgrades/upg_body.jpg', 'assets/upgrades/upg_crowd.jpg', 'assets/upgrades/upg_decoy.jpg', 'assets/upgrades/upg_duo.jpg', 'assets/upgrades/upg_entry.jpg', 'assets/upgrades/upg_freeze.jpg', 'assets/upgrades/upg_glide.jpg', 'assets/upgrades/upg_hammer.jpg', 'assets/upgrades/upg_heart.jpg', 'assets/upgrades/upg_jet.jpg', 'assets/upgrades/upg_mind.jpg', 'assets/upgrades/upg_moves.jpg', 'assets/upgrades/upg_pull.jpg', 'assets/upgrades/upg_range.jpg', 'assets/upgrades/upg_swap.jpg', 'assets/upgrades/upg_throw.jpg', 'assets/upgrades/upg_trail.jpg', 'assets/upgrades/upg_walls.jpg'];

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
// dotknięcie powiadomienia „Twoja tura” wraca do gry
self.addEventListener('notificationclick', (e) => { e.notification.close(); e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => { const c = cs.find((x) => x.url.startsWith(self.registration.scope)); return c ? c.focus() : self.clients.openWindow(self.registration.scope); })); });
