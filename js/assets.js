// Loader grafik z katalogu assets/.
// Dla każdej nazwy próbuje .png, potem .jpg. Gdy pliku nie ma, zwraca null
// i zostaje kolorowa bryła. Żadnej listy nie trzeba uzupełniać.
import * as THREE from 'three';
import * as D from '../data/game-data.js';

const two = (n) => String(n).padStart(2, '0');
// Karty, które dzielą jeden obrazek. Usuń wpis, gdy dodasz karcie własny plik.
const SHARED = { card_4: 'card_3', ...Object.fromEntries([2, 3, 4, 5, 6].map((n) => [`adventure_${n}_a`, 'adventure_1_a'])) };
export const PATHS = {
  section: (id) => `sections/section_${two(id)}`,
  pawn: (i) => `pawns/slot_${i + 1}`,
  station: (i) => `stations/station_${i + 1}`,
  item: (id) => `tokens/${id}`,
  mastery: () => 'tokens/mastery',
  goal: () => 'tokens/goal',
  mark: (symbol) => `tokens/mark_${symbol}`,
  entry: (symbol) => `entries/entry_${symbol}`,
  enemy: (id) => `enemies/${id}`,
  upgrade: (id) => `upgrades/${id}`,
  card: (id) => `cards/${SHARED[id] || id}`,
};
export const ALL_ASSETS = [...new Set([
  ...D.deck_rooms.map((r) => PATHS.section(r.id)),
  ...D.slot_profiles.map((_, i) => PATHS.pawn(i)),
  ...D.slot_profiles.map((_, i) => PATHS.station(i)),
  PATHS.mastery(), PATHS.goal(), PATHS.mark('tea'), PATHS.mark('book'), PATHS.item('hatch_closed'), PATHS.item('hatch_entry'), PATHS.item('hatch_trap'), ...['cannon_broken', 'cannon_fixed', 'courier', 'boss_mask', 'boss_plain'].map(PATHS.item), ...D.adventures.filter((a) => a.item).map((a) => PATHS.item(a.item.id)),
  ...['cloud', 'moon', 'double'].map(PATHS.entry),
  PATHS.enemy('enemy_back'), ...D.enemy_aspects.map((a) => PATHS.enemy(`enemy_${a.id}`)),
  ...D.upgrade_cards.map((u) => PATHS.upgrade(u.id)),
  ...D.round_cards.map((c) => PATHS.card(c.id)), ...D.adventures.flatMap((a) => a.cards.map((c) => PATHS.card(c.id))), PATHS.card('end_win'), PATHS.card('end_lose'),
])];

export const status = new Map(); // ścieżka -> adres pliku albo null
const cache = new Map();
const canLoad = /^https?:$/.test(location.protocol);

const tryImage = (url) => new Promise((ok) => {
  const img = new Image();
  img.onload = () => ok(img); img.onerror = () => ok(null);
  img.src = url;
});
export function loadImage(path) {
  if (!cache.has(path)) cache.set(path, (async () => {
    const inside = globalThis.__ASSETS?.[path];          // wersja jednoplikowa ma grafiki w środku
    let found = inside ? await tryImage(inside) : null;
    if (!found && canLoad) for (const ext of ['png', 'jpg']) {
      const img = await tryImage(`assets/${path}.${ext}`);
      if (img) { found = img; break; }
    }
    status.set(path, found ? found.src : null);
    return found;
  })());
  return cache.get(path);
}
export async function loadTexture(path) {
  const img = await loadImage(path);
  if (!img) return null;
  const t = new THREE.Texture(img);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true;
  return t;
}
