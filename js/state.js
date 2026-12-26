// Silnik gry: czysta logika, bez grafiki.
// Każda zmiana przechodzi przez commit(), więc UNDO i zapis działają dla wszystkiego.
// Losowość jest zapisana w stanie (seed): po cofnięciu ta sama akcja daje ten sam wynik.
import * as D from '../data/game-data.js';

const KEY = 'deck12_proto_save';
const UNDO_LIMIT = 60;
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const copy = (o) => JSON.parse(JSON.stringify(o));
const by = (list, id) => list.find((x) => x.id === id);
const room = (id) => by(D.deck_rooms, id);
const plural = (n, one, few, many) => (n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many);
export const words = { plural };

function rnd(s) { // mulberry32
  s.seed = (s.seed + 0x6d2b79f5) | 0;
  let t = Math.imul(s.seed ^ (s.seed >>> 15), 1 | s.seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}
function shuffle(s, a) {
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd(s) * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}
const eventPile = (s) => shuffle(s, D.round_cards.map((c) => c.id));

// ---------- pomocnicze zasady (działają na przekazanym stanie s) ----------
const adventureOf = (s) => by(D.adventures, s.adventure);
const playersIn = (s) => s.slots.filter((x) => x.in_play).length;
const layoutOf = (s) => D.layouts[playersIn(s)];
const enemiesIn = (s, r) => s.enemies.filter((e) => e.room === r);
const bonus = (slot, key) => slot.upgrades.reduce((a, id) => a + (id ? by(D.upgrade_cards, id).effect[key] || 0 : 0), 0);
const exits = (slot, from) => (bonus(slot, 'walls') ? room(from).walls : room(from).neighbors);
function distance(slot, a, b) {
  let front = [a], seen = new Set(front), d = 0;
  while (front.length) {
    if (front.includes(b)) return d;
    front = front.flatMap((x) => exits(slot, x)).filter((x) => !seen.has(x) && seen.add(x)); d++;
  }
  return Infinity;
}
const stepsToGoal = (s, r) => { let n = 1; for (let x = r; layoutOf(s).path[x] !== 'goal'; x = layoutOf(s).path[x]) n++; return n; };
// Zakryte żetony wrogów w pokojach, w których stoi pionek: trzeba je odkryć.
const toReveal = (s) => s.enemies.filter((e) => !e.open && (s.scan === e.room || s.slots.some((x) => x.in_play && x.room === e.room)));

function resultOf(s) {
  if (s.lost) return s.lost;
  if (s.fields.slice(0, adventureOf(s).goal).every(Boolean)) return 'win';
  if (s.track_threat >= s.threat_marker) return 'lose';
  return null;
}
// Tor postępu pamięta, co leży na każdym polu: 'rodzaj-siła' wroga albo 'token'.
// list = żetony kładzione na pierwszych wolnych polach.
function addProgress(s, list) {
  list.forEach((what) => {
    const at = s.fields.indexOf(null); if (at < 0) return;
    s.fields[at] = what; s.track_progress = s.fields.filter(Boolean).length;
    D.track_rewards[playersIn(s)].forEach((r, i) => {
      if (r.at !== at + 1 || s.claimed.includes(i)) return;
      s.claimed.push(i);
      if (r.type === 'ring') { s.slots.forEach((x) => { x.rings = clamp(x.rings + 1, 0, D.RINGS_MAX); }); s.log.push('Próg: każdy pionek +1 tornado!'); }
      else { s.slots.forEach((x, k) => { if (x.in_play) s.offers.push(k); }); s.log.push('Próg: każdy pionek dostaje kartę potencjału!'); }
    });
  });
}
// Ostatnio pokonani wrogowie wracają do puli. Żetony na polach z progami zostają.
function recruit(s, n) {
  const keep = D.track_rewards[playersIn(s)].map((r) => r.at - 1); let taken = 0;
  for (let i = s.fields.length - 1; i >= 0 && taken < n; i--) {
    if (!s.fields[i] || s.fields[i] === 'token' || keep.includes(i)) continue;
    s.pool.push(s.fields[i]); s.fields[i] = null; taken++;
  }
  shuffle(s, s.pool); s.track_progress = s.fields.filter(Boolean).length;
  s.log.push(taken ? `Z toru postępu wraca do puli wrogów: ${taken}.` : 'Nie ma kogo zabrać z toru postępu.');
}
function addThreat(s, n) { s.track_threat = clamp(s.track_threat + n, 0, D.track_threat.max); }
function spawnAt(s, r) {
  if (!s.pool.length) return;
  const [aspect, power] = s.pool.pop().split('-');
  s.enemies.push({ id: s.next_id++, room: r, aspect, power: +power, open: false });
}
// Zasady z odkrytych kart przygody obowiązują do końca gry.
const hasRule = (s, name) => adventureOf(s).cards.slice(0, s.chapter + 1).some((c) => c.rules?.includes(name));
const isArmored = (s, e) => !e.boss && hasRule(s, 'armored') && e.open && e.power === D.ARMORED_POWER;
const HATCH_ROOMS = D.deck_rooms.filter((r) => r.hatch).map((r) => r.id);
const hatchHere = (s, r, kind) => s.hatches?.kind === kind && s.hatches.rooms.includes(r);
function cloudRooms(s) { // sekcje na ścieżkach, które zaczynają się od chmury
  const { entries, path } = layoutOf(s), out = new Set();
  entries.filter((e) => e.symbol !== 'moon').forEach((e) => { for (let r = e.room; r !== 'goal'; r = path[r]) out.add(r); });
  return out;
}
function arrive(s, rooms, n) {
  rooms.forEach((r) => { for (let i = 0; i < n; i++) spawnAt(s, r); });
  if (rooms.length) s.log.push(`Nowi wrogowie: ${rooms.length === 1 ? 'sekcja' : 'sekcje'} ${[...new Set(rooms)].join(', ')}${n > 1 ? ` (po ${n})` : ''}.`);
}
function cannonRooms(s) { // sekcje na ścieżce, która przechodzi obok armaty
  const { entries, path } = layoutOf(s), out = new Set();
  entries.forEach((e) => { const way = []; for (let r = e.room; r !== 'goal'; r = path[r]) way.push(r); if (way.includes(D.CANNON_ROOM)) way.forEach((r) => out.add(r)); });
  return out;
}
const MOVERS = {
  advance: () => () => true,
  advance_cloud: (s) => { const on = cloudRooms(s); return (e) => on.has(e.room); },
  advance_cannon: (s) => { const on = cannonRooms(s); return (e) => on.has(e.room); },
  advance_heart: () => (e) => e.open && e.aspect === 'heart',
  advance_mind: () => (e) => e.open && e.aspect === 'mind',
};
const MOVE_TEXT = { advance_cloud: 'Naprzód idą wrogowie od chmur.', advance_cannon: 'Naprzód idą wrogowie na ścieżce z armatą.', advance_heart: 'Naprzód idą czerwoni wrogowie.', advance_mind: 'Naprzód idą fioletowi wrogowie.' };
// Zasady działające natychmiast, gdy ktoś spotka szefa albo paczkę.
// Zwraca wrogów wepchniętych na pole celu.
function settle(s) {
  const reached = [], b = s.boss, c = s.courier;
  if (b) {
    const pushed = enemiesIn(s, b.room);
    pushed.forEach((e) => { e.room = layoutOf(s).path[b.room]; if (e.room === 'goal') reached.push({ id: e.id, room: b.room }); });
    if (pushed.length) s.log.push(`Szef popycha wrogów: ${pushed.length}.`);
    s.enemies = s.enemies.filter((e) => e.room !== 'goal');
    if (reached.length) { addThreat(s, reached.length); s.log.push(`Do celu dotarło: ${reached.length}. Zagrożenie +${reached.length}.`); }
    if (b.mask) s.slots.forEach((x, i) => { if (x.in_play && x.room === b.room) { x.room = b.prev; s.log.push(`Szef odpycha: ${D.slot_profiles[i].name} trafia do sekcji ${b.prev}.`); } });
  }
  if (c) {
    const n = enemiesIn(s, c.room).length;
    if (n) { s.enemies = s.enemies.filter((e) => e.room !== c.room); addThreat(s, n); s.log.push(`Wróg dopadł paczkę! Zagrożenie +${n}.`); }
  }
  return reached;
}
const entryRoom = (s, r) => layoutOf(s).entries.some((e) => e.room === r);
function courierLeaves(s) {
  if (s.courier && hasRule(s, 'courier_exit') && entryRoom(s, s.courier.room)) { s.log.push('Paczka bezpiecznie opuszcza statek!'); s.courier = null; }
}
function moveBoss(s) {
  const loop = D.boss.loop, b = s.boss, reached = [];
  for (let i = 0; i < (hasRule(s, 'boss_fast') ? 2 : 1); i++) { b.prev = b.room; b.room = loop[(loop.indexOf(b.room) + 1) % loop.length]; s.log.push(`Szef idzie do sekcji ${b.room}.`); reached.push(...settle(s)); }
  return reached;
}
// Karty rundy z chmurą i księżycem mogą działać podwójnie (Przygoda 4).
const eventSymbols = (s, list) => (hasRule(s, 'double_event') ? list.map((x) => (x === 'cloud' || x === 'moon' ? `${x}*2` : x)) : list);
// Wykonuje jeden symbol karty. Zwraca wrogów, którzy dotarli do celu, z ostatnią sekcją (do animacji).
// Kładzie żetony mistrzostwa, dopóki są w puli. Leżą na planszy albo na torze postępu.
// Przy grze z pudełkiem nie ma limitu: decyduje to, co leży na stole.
function placeMastery(s, r, n) {
  const board = Object.values(s.mastery).reduce((a, x) => a + x, 0), track = s.fields.filter((f) => f === 'token').length - (s.item?.holder === 'team' ? 1 : 0);
  const put = s.mode === 'companion' ? n : clamp(D.MASTERY_TOKENS - board - track, 0, n);
  if (put) s.mastery[r] = (s.mastery[r] || 0) + put; else s.log.push('Żetony mistrzostwa się skończyły.');
  return put;
}
function runSymbol(s, token) { const reached = applySymbol(s, token); return [...reached, ...settle(s)]; }
function applySymbol(s, token) {
  const [sym, times] = token.split('*'), n = +times || 1;
  if (sym === 'cloud' || sym === 'moon') {
    const at = layoutOf(s).entries.filter((e) => e.symbol === sym || e.symbol === 'double').map((e) => ({ id: e.id, room: e.room }));
    if (sym === 'moon' && s.hatches?.kind === 'entry') s.hatches.rooms.forEach((r) => at.push({ id: `hatch_${r}`, room: r }));
    at.forEach((e) => { if (!s.hot.includes(e.id)) s.hot.push(e.id); });
    arrive(s, at.map((e) => e.room), n);
  } else if (MOVERS[sym]) {
    const movers = s.enemies.filter(MOVERS[sym](s));
    if (!movers.length) return [];
    const stops = s.slots.reduce((a, x) => a + (x.in_play ? bonus(x, 'freeze') : 0), 0);
    const held = stops && movers.some((e) => e.id === s.hold) ? [s.hold] : [...movers].sort((a, b) => stepsToGoal(s, a.room) - stepsToGoal(s, b.room)).slice(0, stops).map((e) => e.id);
    const path = layoutOf(s).path, reached = [];
    movers.forEach((e) => {
      if (held.includes(e.id)) return;
      const steps = hasRule(s, 'rush') && !isArmored(s, e) ? 2 : 1;
      for (let i = 0; i < steps && e.room !== 'goal'; i++) { const from = e.room; e.room = path[from]; if (e.room === 'goal') reached.push({ id: e.id, room: from }); }
    });
    s.enemies = s.enemies.filter((e) => e.room !== 'goal');
    s.log.push(MOVE_TEXT[sym] ? MOVE_TEXT[sym] : hasRule(s, 'rush') ? 'Wrogowie pędzą naprzód.' : 'Wrogowie idą naprzód.');
    if (held.length) s.log.push('Zatrzymanie działa.');
    if (reached.length) { addThreat(s, reached.length); s.log.push(`Do celu dotarło: ${reached.length}. Zagrożenie +${reached.length}.`); }
    return reached;
  } else if (sym === 'hatch_entry' || sym === 'hatch_trap') {
    s.hatches = { kind: sym === 'hatch_trap' ? 'trap' : 'entry', rooms: [...HATCH_ROOMS] };
    s.log.push(sym === 'hatch_trap' ? `Pułapki: sekcje ${HATCH_ROOMS.join(' i ')}.` : `Klapy otwarte: sekcje ${HATCH_ROOMS.join(' i ')}.`);
  } else if (sym === 'cannon') {
    s.cannon = { fixed: false }; s.log.push(`Zepsuta armata: sekcja ${D.CANNON_ROOM}.`);
  } else if (sym === 'boom') {
    if (s.cannon?.fixed) s.log.push('Armata naprawiona: nic nie wybucha.'); else { s.lost = 'lose_boom'; s.log.push('Armata wybuchła!'); }
  } else if (sym === 'courier') {
    s.courier = { room: D.courier.start }; s.log.push(`Paczka czeka w sekcji ${D.courier.start}.`);
  } else if (sym === 'ambush') {
    if (!s.courier) return [];
    const near = shuffle(s, [...room(s.courier.room).neighbors]);
    for (let i = 0; i < n; i++) spawnAt(s, near[i % near.length]);
    s.log.push(`Zasadzka! Nowi wrogowie: sekcje ${[...near].sort((a, b) => a - b).join(', ')}.`);
  } else if (sym === 'delivery') {
    const r = D.courier.target;
    if (s.courier?.room === r) { const k = placeMastery(s, r, n); if (k) s.log.push(`Paczka dostarczona: ${k} ${plural(k, 'żeton', 'żetony', 'żetonów')} mistrzostwa w sekcji ${r}.`); } else s.log.push('Paczka nie dotarła na czas: bez nagrody.');
  } else if (sym === 'boss') {
    const l = D.boss.loop; s.boss = { room: D.boss.start, prev: l[(l.indexOf(D.boss.start) + l.length - 1) % l.length], mask: true }; s.log.push(`Szef w masce: sekcja ${D.boss.start}.`);
  } else if (sym === 'recruit') {
    recruit(s, n);
  } else if (sym === 'hatch_spawn') {
    if (s.hatches?.rooms.length) arrive(s, s.hatches.rooms, n); else s.log.push('Klapy są zamknięte: nikt nie wchodzi.');
  } else if (sym === 'item') {
    const it = adventureOf(s).item; s.item = { room: it.room, holder: null }; s.log.push(`${it.name} leży w sekcji ${it.room}.`);
  } else if (sym === 'reward') {
    const it = adventureOf(s).item, r = D.deck_rooms.find((x) => x.mastery === it.reward.mastery).id;
    if (s.item?.holder === 'team') { const k = placeMastery(s, r, it.reward.count); if (k) s.log.push(`Nagroda za ${it.name.toLowerCase()}: ${k} ${plural(k, 'żeton', 'żetony', 'żetonów')} mistrzostwa w sekcji ${r}.`); }
    else s.log.push(`${it.name} nie jest wasz: bez nagrody.`);
  } else {
    const r = D.deck_rooms.find((x) => x.mastery === sym).id;
    if (placeMastery(s, r, 1)) s.log.push(`Żeton mistrzostwa: sekcja ${r}.`);
  }
  return [];
}
const itemHere = (s, r) => !!s.item && !s.item.holder && s.item.room === r;
function strengthOf(s) {
  const r = s.slots[s.active].room, foes = [...enemiesIn(s, r)];
  if (s.boss && !s.boss.mask && s.boss.room === r) foes.push({ id: 'boss', room: r, power: D.boss.power, open: true, boss: true });
  const me = s.slots[s.active], far = bonus(me, 'throw') ? s.enemies.filter((e) => e.open && room(r).neighbors.includes(e.room)) : [];
  const parts = s.slots.flatMap((x, i) => {
    if (!x.in_play || x.room !== r) return [];
    // [PUDEŁKO] karta potencjału zmienia zasady tylko swojemu właścicielowi, więc premie za wrogów obok liczą się tylko jemu
    const seen = i === s.active ? [...foes, ...far] : foes, is = (a) => seen.some((e) => e.open && (e.boss ? D.boss.aspects.includes(a) : e.aspect === a));
    let value = x.rings + (seen.length >= 2 ? bonus(x, 'crowd') : 0);
    D.enemy_aspects.forEach((a) => { if (is(a.id)) value += bonus(x, a.id); });
    if (is('heart') || is('body')) value += bonus(x, 'duo');
    if (i === s.active && s.step === 'C' && s.turn_start && s.turn_start !== r) value += bonus(x, 'entry');
    return [{ i, value }];
  });
  const done = !!s.glide;               // pokój już oczyszczony, został tylko dodatkowy ruch
  return { foes: [...foes, ...far], parts, total: parts.reduce((a, p) => a + p.value, 0), mastery: done ? 0 : s.mastery[r] || 0, item: !done && itemHere(s, r) ? 1 : 0,
    beatable: done ? [] : [...foes, ...far].filter((e) => e.open && !isArmored(s, e)),
    trapped: hatchHere(s, r, 'trap') && hasRule(s, 'trap') ? foes.filter((e) => e.open && e.power === D.ARMORED_POWER).map((e) => e.id) : [],
    closes: hatchHere(s, r, 'entry') && hasRule(s, 'close_hatch'),
    cannon: !s.cannon || r !== D.CANNON_ROOM ? null : !s.cannon.fixed ? (hasRule(s, 'repair') ? 'repair' : null) : hasRule(s, 'refire') && !s.cannon.done ? 'fire' : null,
    steal: !!s.boss?.mask && hasRule(s, 'steal_mask') && room(r).neighbors.includes(s.boss.room) };
}
// Najlepszy domyślny wybór: jak najwięcej wrogów, bo każdy to jedno pole toru.
function bestPick(foes, total) {
  const ids = []; let sum = 0;
  [...foes].filter((e) => e.open && !e.boss).sort((a, b) => a.power - b.power).forEach((e) => { if (sum + e.power <= total) { sum += e.power; ids.push(e.id); } });
  const boss = foes.find((e) => e.boss); if (boss && sum + boss.power <= total) ids.push('boss');   // szef na końcu: nie daje postępu
  return ids;
}

// Rzeczy, które dzieją się, gdy pionek kończy turę w danym pokoju.
function finishTurn(s, { fire, steal }) {
  const st = strengthOf(s), r = s.slots[s.active].room;
  if (st.trapped.length) {                                             // klapa więzi wrogów w pancerzu
    const caught = s.enemies.filter((e) => st.trapped.includes(e.id)); s.enemies = s.enemies.filter((e) => !st.trapped.includes(e.id));
    s.log.push(`Uwięzieni w klapie: ${caught.length}. Postęp +${caught.length}.`); addProgress(s, caught.map((e) => `${e.aspect}-${e.power}`));
  }
  if (st.closes) { s.hatches.rooms = s.hatches.rooms.filter((x) => x !== r); s.log.push(`Klapa w sekcji ${r} zamknięta!`); }
  if (st.cannon && fire) {
    if (st.cannon === 'repair') { s.cannon.fixed = true; s.log.push('Armata naprawiona!'); } else s.cannon.done = true;   // po karcie D tylko jeden strzał
    const hit = enemiesIn(s, fire); s.enemies = s.enemies.filter((e) => e.room !== fire);
    hit.forEach((e) => s.pool.push(`${e.aspect}-${e.power}`)); shuffle(s, s.pool);
    s.log.push(`Strzał w sekcję ${fire}: znika wrogów ${hit.length}.`);
  }
  if (st.steal && s.boss?.mask) {
    if (steal ?? rnd(s) < 0.5) { s.boss.mask = false; s.log.push(`Maska zabrana! Szefa można pokonać siłą ${D.boss.power}.`); } else s.log.push('Nie udało się zabrać maski.');
  }
  if (s.courier?.room === s.slots[s.active].room) courierLeaves(s);
  // wróg w pokoju z przedmiotem (także zakryty) zabiera go
  if (s.item && !s.item.holder && enemiesIn(s, s.item.room).length) { s.item.holder = 'enemy'; addThreat(s, 1); s.log.push(`Wrogowie zabrali ${adventureOf(s).item.name.toLowerCase()}! Zagrożenie +1.`); }
  s.step = 'A'; s.hot = []; s.glide = 0; s.scan = null; s.used = [];
  do { s.active = (s.active + 1) % s.slots.length; } while (!s.slots[s.active].in_play);
  if (!s.pile.length && !adventureOf(s).cards[s.chapter + 1]) s.pile = eventPile(s);   // po ostatniej karcie przygody tasujemy dalej
}
// Pokonani wrogowie schodzą z planszy na tor postępu.
function defeat(s, ids) {
  const beaten = s.enemies.filter((e) => ids.includes(e.id)); s.enemies = s.enemies.filter((e) => !ids.includes(e.id));
  if (beaten.length) s.log.push(`Pokonani wrogowie: ${beaten.length}.`);
  if (ids.includes('boss')) { s.boss = null; s.log.push('Szef pokonany!'); }
  return beaten.map((e) => `${e.aspect}-${e.power}`);
}
// Cała ścieżka wrogów, która przechodzi przez daną sekcję.
function wayThrough(s, r) {
  const { path } = layoutOf(s), before = (x) => +Object.keys(path).find((k) => path[k] === x) || null, way = [r];
  for (let x = before(r); x; x = before(x)) way.unshift(x);
  for (let x = path[r]; x !== 'goal'; x = path[x]) way.push(x);
  return way;
}

// setup: { mode: 'digital' | 'companion', players: [true/false x4], adventure: id }
export function newState(setup = {}, seed = Math.floor(Math.random() * 2 ** 31)) {
  const { mode = 'digital', players = [true, true, true, true], adventure = D.adventures[0].id, first = players.indexOf(true) } = setup;
  const s = { version: D.DATA_VERSION, seed, mode, adventure };
  Object.assign(s, {
    step: 'A', active: players[first] ? first : players.indexOf(true), moves_left: 0,
    started: false,                      // do pierwszej karty można zmieniać pokoje startowe
    slots: D.slot_profiles.map((p, i) => ({ in_play: !!players[i], room: p.start_room, rings: p.rings, upgrades: p.upgrade_slots.map((u) => u.item) })),
    pool: shuffle(s, D.enemy_aspects.flatMap((a) => D.enemy_powers.flatMap((p) => Array(D.enemy_copies[p]).fill(`${a.id}-${p}`)))),
    enemies: [], next_id: 1,             // { id, room, aspect, power, open }
    fields: Array(D.track_progress.max).fill(null),   // co leży na polach toru postępu
    cannon: null, courier: null, boss: null, lost: null,
    hatches: null,                       // klapy: { kind: 'entry' | 'trap', rooms: [otwarte sekcje] }
    item: null,                          // przedmiot przygody: { room, holder: null | 'team' | 'enemy' }
    mastery: {},                         // sekcja -> liczba żetonów mistrzostwa
    track_progress: D.track_progress.start, track_threat: D.track_threat.start,
    threat_marker: by(D.adventures, adventure).threat_limit,
    claimed: [], offers: [],             // odebrane progi; pionki czekające na wybór karty
    chapter: 0, pile: [], hot: [], log: [],
  });
  s.pile = eventPile(s);
  adventureOf(s).setup.forEach((x) => runSymbol(s, x));
  s.hot = []; s.log = ['Wrogowie czekają na wejściach.'];
  return s;
}

// zapis ze starszej wersji nie pamiętał pól toru
function migrate(s) {
  s?.slots?.forEach((x) => { x.upgrades = x.upgrades.map((id) => (by(D.upgrade_cards, id) ? id : null)); });
  if (s && !s.fields && Number.isFinite(s.track_progress)) s.fields = Array.from({ length: D.track_progress.max }, (_, i) => (i < s.track_progress ? 'token' : null));
  return s;
}
function valid(s) {
  const okRoom = (id) => !!room(id), num = (...a) => a.every(Number.isFinite);
  return !!s && s.version === D.DATA_VERSION && !!by(D.adventures, s.adventure)
    && ['A', 'B', 'C'].includes(s.step) && ['digital', 'companion'].includes(s.mode)
    && Array.isArray(s.slots) && s.slots.length === D.slot_profiles.length && !!D.layouts[playersIn(s)]
    && s.slots.every((x) => okRoom(x.room) && num(x.rings) && Array.isArray(x.upgrades) && x.upgrades.length === D.UPGRADE_SLOTS && x.upgrades.every((u) => u === null || by(D.upgrade_cards, u)))
    && !!s.slots[s.active]?.in_play
    && Array.isArray(s.enemies) && s.enemies.every((e) => okRoom(e.room) && by(D.enemy_aspects, e.aspect) && num(e.id, e.power))
    && [s.pool, s.pile, s.claimed, s.offers, s.hot, s.log].every(Array.isArray) && s.pile.every((c) => by(D.round_cards, c))
    && !!s.mastery && typeof s.mastery === 'object' && s.chapter < adventureOf(s).cards.length
    && Array.isArray(s.fields) && s.fields.length === D.track_progress.max
    && [s.courier, s.boss].every((x) => !x || okRoom(x.room))
    && num(s.seed, s.track_progress, s.track_threat, s.threat_marker, s.chapter, s.moves_left, s.next_id);
}

export class Game {
  constructor(storage) {
    this.storage = storage; this.listeners = []; this.history = []; this.frames = []; this.tag = 'start'; this.practice = null; this.saveOk = true; this.fresh = true;
    this.state = newState();
    this.load();
  }
  onChange(fn) { this.listeners.push(fn); }
  emit() { this.save(); this.listeners.forEach((f) => f(this.state)); }
  load() {
    try {
      const raw = JSON.parse(this.storage.getItem(KEY));
      if (raw) { migrate(raw.state); if (Array.isArray(raw.history)) raw.history.forEach(migrate); }
      if (raw && valid(raw.state)) {
        this.state = raw.state; this.fresh = false;
        this.history = Array.isArray(raw.history) && raw.history.every(valid) ? raw.history : [];
      }
    } catch { /* brak lub uszkodzony zapis: zostaje nowa gra */ }
  }
  save() {
    if (this.practice || this.net) return;            // gra w pokoju zapisuje się na serwerze, a samouczek nie rusza zapisanej gry
    try { this.storage.setItem(KEY, JSON.stringify({ state: this.state, history: this.history })); this.saveOk = true; } catch { this.saveOk = false; }
  }
  // change(s) zmienia kopię stanu i dopisuje komunikaty do s.log
  // tag: rodzaj zdarzenia (dźwięk i animacja); frames: kolejne obrazy planszy przy karcie rundy
  // who: czyj to ruch. 'turn' = gracz, na którego czeka gra, 'any' = każdy przy stole, liczba = konkretny pionek
  commit(change, tag = 'tap', who = 'turn') {
    if (!this.permits(who === 'turn' ? this.waitsFor(this.state) : who)) return false;
    const next = copy(this.state); next.log = []; this.frames = [];
    if (change(next) === false) return false;
    settle(next);
    if (next.mode === 'digital') toReveal(next).forEach((e) => { e.open = true; next.log.push(`Odkryty wróg: siła ${e.power}.`); });
    this.history.push(this.state);
    if (this.history.length > UNDO_LIMIT) this.history.shift();
    this.state = next; this.tag = tag; this.share({ tag, frames: this.frames }); this.emit();
    return true;
  }
  get canUndo() { const h = this.history; return h.length > 0 && (!this.net || !!this.practice || this.net.may(this.waitsFor(h[h.length - 1]))); }
  undo() {
    if (!this.canUndo) return false;
    this.state = this.history.pop(); this.frames = []; this.tag = 'tap'; this.share({ tag: 'tap', undo: true }); this.emit(); return true;
  }
  // ---------- gra na kilku telefonach ----------
  waitsFor(s) { return s.offers.length ? s.offers[0] : s.active; }
  permits(who) { return !this.net || !!this.practice || this.net.may(who) || (this.net.denied(who), false); }
  share(extra) { if (this.net && !this.practice) this.net.send(this.state, extra); }
  get myTurn() { return !this.net || !!this.practice || this.net.may(this.waitsFor(this.state)); }
  // net: { may(kto), denied(kto), send(stan, dodatki) }. Gra z tego telefonu czeka w spokoju na powrót.
  enterRoom(net, state) {
    if (!this.net) this.offline = { state: this.state, history: this.history, fresh: this.fresh };
    this.net = net; this.fresh = false; this.history = []; this.receive(state, { tag: 'start' }, true);
  }
  leaveRoom() { if (!this.net) return; this.net = null; ({ state: this.state, history: this.history, fresh: this.fresh } = this.offline); this.frames = []; this.tag = 'start'; this.emit(); }
  receive(state, extra = {}, first = false) {
    migrate(state); if (!valid(state)) return false;
    if (extra.undo) this.history.pop(); else if (!first) { this.history.push(this.state); if (this.history.length > UNDO_LIMIT) this.history.shift(); }
    this.state = state; this.frames = Array.isArray(extra.frames) ? extra.frames : []; this.tag = extra.tag || 'tap'; this.emit(); return true;
  }
  beginPractice(state) { this.practice = { state: this.state, history: this.history }; this.state = state; this.history = []; this.frames = []; this.tag = 'start'; this.emit(); }
  endPractice() {
    if (!this.practice) return;
    ({ state: this.state, history: this.history } = this.practice); this.practice = null; this.frames = []; this.tag = 'start'; this.emit();
  }
  restart(setup) { this.commit((s) => { const n = newState(setup); Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, n); }, 'start', 'any'); }
  // przed pierwszą kartą: pionek wybiera jeden z dwóch centralnych pokoi
  get choosingStart() { return this.state.started === false && this.state.step === 'A'; }
  switchStart(i) {
    const rooms = D.deck_rooms.filter((r) => r.start).map((r) => r.id);
    return this.choosingStart && this.commit((s) => { const x = s.slots[i]; x.room = rooms[(rooms.indexOf(x.room) + 1) % rooms.length]; s.log.push(`${D.slot_profiles[i].name} startuje w sekcji ${x.room}.`); }, 'move', i);
  }

  // ---------- odczyt ----------
  get me() { return this.state.slots[this.state.active]; }
  get adventure() { return adventureOf(this.state); }
  get rewards() { return D.track_rewards[playersIn(this.state)]; }
  get layout() { return layoutOf(this.state); }
  get result() { return resultOf(this.state); }
  get companion() { return this.state.mode === 'companion'; }
  get strength() { return strengthOf(this.state); }
  get toReveal() { return toReveal(this.state); }
  // sprawy do załatwienia przed kolejnym krokiem
  get busy() { return !!this.result || this.state.offers.length > 0 || this.toReveal.length > 0; }
  get chapter_counter() { return { index: this.state.chapter, card: D.CARDS_PER_CHAPTER - this.state.pile.length, per: D.CARDS_PER_CHAPTER }; }
  // co teraz odkrywa gracz: kartę rundy czy kartę przygody
  get nextCard() {
    const s = this.state, story = adventureOf(s).cards[s.chapter + 1];
    return !s.pile.length && story ? { ...story, story: true } : { story: false };
  }
  // podgląd karty, która zaraz wyjdzie (gracz najpierw ją czyta, potem wykonuje)
  peek() {
    const next = this.nextCard; if (next.story) return next;
    const id = this.state.pile[this.state.pile.length - 1];
    return id ? { ...by(D.round_cards, id), symbols: eventSymbols(this.state, by(D.round_cards, id).symbols), story: false } : null;
  }
  // wrogowie, którzy przy następnym ruchu dojdą do celu
  get threats() { return this.state.enemies.filter((e) => stepsToGoal(this.state, e.room) <= (this.has('rush') && !this.armored(e) ? 2 : 1) || (!!this.state.courier && this.layout.path[e.room] === this.state.courier.room)); }
  best() { const st = this.strength; return bestPick(st.beatable, st.total); }
  // ---------- „a co, gdyby?”: tylko do podpowiedzi, niczego nie zmienia ----------
  bestOf(foes, total) { return bestPick(foes, total); }
  distanceTo(a, b) { return distance(this.me, a, b); }
  // siła i wrogowie, gdyby aktywny pionek (i pomocnicy) stał w sekcji r
  preview(r, helpers = []) { const s = copy(this.state); s.slots[s.active].room = r; helpers.forEach((i) => { s.slots[i].room = r; }); s.step = 'C'; s.glide = 0; return strengthOf(s); }
  helpersFor(r) {
    const s = this.state, range = 1 + bonus(this.me, 'range');
    return s.slots.flatMap((x, i) => { const d = distance(x, x.room, r); return x.in_play && i !== s.active && d >= 1 && d <= range ? [i] : []; });
  }
  // dokąd da się dojść w tej turze: sekcja -> { steps, first }
  walks() {
    const s = this.state, start = this.me.room, out = new Map([[start, { steps: 0, first: null }]]), left = s.glide ? 1 : s.moves_left;
    let front = [start];
    for (let n = 1; n <= left; n++) {
      const next = [];
      front.forEach((a) => {
        if (n > 1 && enemiesIn(s, a).length) return;             // wróg zatrzymuje ruch
        exits(this.me, a).forEach((b) => { if (out.has(b) || (s.boss?.mask && s.boss.room === b)) return; out.set(b, { steps: n, first: n === 1 ? b : out.get(a).first }); next.push(b); });
      });
      front = next;
    }
    return out;
  }
  has(rule) { return hasRule(this.state, rule); }
  armored(e) { return isArmored(this.state, e); }
  get activeRules() { return this.adventure.cards.slice(0, this.state.chapter + 1).flatMap((c) => (c.rule ? [c.rule] : [])); }
  reachable() { const s = this.state; return this.myTurn && ((s.step === 'B' && s.moves_left > 0) || s.glide === 1) && !this.busy ? exits(this.me, this.me.room) : []; }
  callable() {
    const s = this.state; if (s.step !== 'C' || this.busy || s.glide || !this.myTurn) return [];
    const range = 1 + bonus(this.me, 'range');
    return s.slots.flatMap((x, i) => { const d = distance(x, x.room, this.me.room); return x.in_play && i !== s.active && d >= 1 && d <= range ? [i] : []; });
  }

  // ---------- KROK A: karta rundy albo karta przygody ----------
  // symbols: przy grze z pudełkiem lista symboli z karty na stole, w kolejności wykonywania
  // hold = wróg wskazany kartą „Zatrzymanie”
  stepA(symbols, hold = null) {
    if (this.state.step !== 'A' || this.busy) return null;
    let card;
    this.commit((s) => {
      const story = adventureOf(s).cards[s.chapter + 1];
      if (!s.pile.length && story) { card = { ...story, story: true }; s.chapter++; s.pile = eventPile(s); }
      else { if (!s.pile.length) s.pile = eventPile(s); card = { ...by(D.round_cards, s.pile.pop()) }; }
      card.symbols = symbols || card.symbols;
      if (!card.story) card.symbols = eventSymbols(s, card.symbols);
      s.hot = []; s.started = true; s.hold = hold;
      const play = (symbol, run) => {     // jeden obraz planszy na każdy symbol
        const n = s.log.length, reached = run();
        this.frames.push({ symbol, text: s.log.slice(n).join(' '), reached, board: copy({ enemies: s.enemies, mastery: s.mastery, item: s.item ?? null, hatches: s.hatches ?? null, hot: s.hot, slots: s.slots, cannon: s.cannon ?? null, courier: s.courier ?? null, boss: s.boss ?? null }) });
      };
      if (s.boss) play('boss_move', () => moveBoss(s));
      card.symbols.forEach((x) => play(x, () => runSymbol(s, x)));
      if (!card.symbols.length) s.log.push('Bez zmian na pokładzie.');
      s.hold = null; s.used = []; s.moved = 0; s.glide = 0; s.scan = null; s.turn_start = s.slots[s.active].room;
      s.step = 'B'; s.moves_left = s.slots[s.active].rings + bonus(s.slots[s.active], 'moves');
    }, 'card');
    return card;
  }
  // ---------- KROK B: tyle ruchów, ile tornad; wróg zatrzymuje ----------
  // carry: pionek zabiera ze sobą paczkę
  stepB(r, carry = false) {
    if (!this.reachable().includes(r)) return false;
    return this.commit((s) => {
      const me = s.slots[s.active], from = me.room; me.room = r; s.moves_left--; s.moved = (s.moved || 0) + 1;
      if (carry && s.courier?.room === from) { s.courier.room = r; settle(s); courierLeaves(s); }
      settle(s);
      if (s.glide) { s.glide = 2; s.moves_left = 0; return; }        // dodatkowy ruch po oczyszczeniu
      if (enemiesIn(s, me.room).length && s.moves_left && !bonus(me, 'jet')) { s.moves_left = 0; s.log.push('Wróg zatrzymuje ruch.'); }
      if (!s.moves_left) s.step = 'C';
    }, 'move');
  }
  endMove() { return this.state.step === 'B' && !this.busy && this.commit((s) => { s.step = 'C'; s.moves_left = 0; }); }
  // ---------- KROK C: wsparcie, wspólna siła, oczyszczenie pokoju ----------
  callSupport(i, carry = false) {
    if (!this.callable().includes(i)) return false;
    return this.commit((s) => { const to = s.slots[s.active].room; if (carry && s.courier?.room === s.slots[i].room) { s.courier.room = to; settle(s); courierLeaves(s); } s.slots[i].room = to; s.log.push(`${D.slot_profiles[i].name} przychodzi ze wsparciem.`); }, 'support');
  }
  // extra: fire = sekcja, w którą strzela armata; steal = wynik rzutu o maskę (gra z pudełkiem)
  stepC(ids = this.best(), extra = {}) {
    if (this.state.step !== 'C' || this.busy) return false;
    const st = this.strength, chosen = st.beatable.filter((e) => ids.includes(e.id));
    if (chosen.length !== ids.length || chosen.reduce((a, e) => a + e.power, 0) > st.total) return false;
    return this.commit((s) => {
      if (s.glide) return finishTurn(s, extra);
      const r = s.slots[s.active].room, won = [...defeat(s, ids), ...Array(st.mastery + st.item).fill('token')]; delete s.mastery[r];
      if (st.mastery) s.log.push(`Zebrane żetony mistrzostwa: ${st.mastery}.`);
      if (st.item) { s.item.holder = 'team'; s.log.push(`${adventureOf(s).item.name} jest wasz!`); }
      if (won.length) { s.log.push(`Postęp +${won.length}.`); addProgress(s, won); }
      if (bonus(s.slots[s.active], 'glide')) { s.glide = 1; s.log.push('Poślizg: możesz zrobić jeszcze 1 ruch.'); return; }
      if (!s.log.length) s.log.push('Koniec tury.');
      finishTurn(s, extra);
    }, st.mastery || st.item || st.closes || st.trapped.length || chosen.length ? 'clear' : 'tap');
  }

  // ---------- zdolności z kart potencjału aktywnego pionka ----------
  // Zwraca listę możliwych użyć: [{ enemy, room }] albo [{ room }] albo [{ card }].
  options(use) {
    const s = this.state, r = this.me.room, near = room(r).neighbors;
    if (!['B', 'C'].includes(s.step) || this.busy || s.glide || s.used?.includes(use)) return [];
    if (!this.me.upgrades.some((id) => id && by(D.upgrade_cards, id).use === use)) return [];
    if (use === 'swap') return this.setOf(s.active).map((card) => ({ card }));
    if (use === 'trail') return s.step === 'B' && !s.moved && this.strength.beatable.some((e) => e.power <= this.strength.total) ? [{}] : [];
    if (s.step === 'B' && s.moved) return [];                          // tylko przed ruchem albo po nim
    if (use === 'pull') return s.enemies.filter((e) => near.includes(e.room)).map((e) => ({ enemy: e, room: r }));
    if (use === 'hammer') return enemiesIn(s, r).flatMap((e) => near.map((to) => ({ enemy: e, room: to })));
    if (use === 'bird') return [...new Set(s.enemies.filter((e) => !e.open).map((e) => e.room))].sort((a, b) => a - b).map((x) => ({ room: x }));
    if (use === 'decoy') {
      const way = wayThrough(s, r);
      return s.enemies.filter((e) => way.includes(e.room)).flatMap((e) => { const k = way.indexOf(e.room); return [[way[k + 1], 1], [way[k - 1], -1]].filter(([x]) => x).map(([x, dir]) => ({ enemy: e, room: x, dir })); });
    }
    return [];
  }
  abilities() { return !this.myTurn ? [] : this.me.upgrades.filter(Boolean).map((id) => by(D.upgrade_cards, id)).filter((u) => u.use && this.options(u.use).length); }
  useCard(use, { enemy, room: to, card, ids } = {}) {
    const list = this.options(use); if (!list.length) return false;
    if (enemy !== undefined && !list.some((o) => o.enemy?.id === enemy && o.room === to)) return false;
    if (use === 'bird' && !list.some((o) => o.room === to)) return false;
    if (use === 'swap' && !list.some((o) => o.card === card)) return false;
    const st = this.strength; ids ||= this.best();
    if (use === 'trail' && (!ids.length || ids.some((x) => !st.beatable.some((e) => e.id === x)) || st.beatable.filter((e) => ids.includes(e.id)).reduce((a, e) => a + e.power, 0) > st.total)) return false;
    return this.commit((s) => {
      const u = D.upgrade_cards.find((x) => x.use === use); s.used = [...(s.used || []), use]; s.log.push(`${u.name}!`);
      if (use === 'swap') { const list2 = s.slots[s.active].upgrades; list2[list2.indexOf(u.id)] = card; s.log.push(`Nowa karta: ${by(D.upgrade_cards, card).name}.`); return; }
      if (use === 'trail') { const won = defeat(s, ids); if (won.length) { s.log.push(`Postęp +${won.length}.`); addProgress(s, won); } return; }
      if (use === 'bird') { s.scan = to; s.log.push(`Odkrywacie sekcję ${to}.`); return; }
      const e = by(s.enemies, enemy); s.log.push(`Wróg z sekcji ${e.room} trafia do sekcji ${to}.`); e.room = to;
    }, use === 'trail' ? 'clear' : 'move');
  }
  // ---------- karty potencjału: każdy pionek wybiera ze swoich ----------
  setOf(i) { return D.slot_profiles[i].upgrade_set.filter((id) => !this.state.slots[i].upgrades.includes(id)); }
  choosePotential(id) {
    const i = this.state.offers[0];
    if (i === undefined || !this.setOf(i).includes(id)) return false;
    return this.commit((s) => { const u = s.slots[i].upgrades; u[u.indexOf(null)] = id; s.offers.shift(); s.log.push(`${D.slot_profiles[i].name}: ${by(D.upgrade_cards, id).name}.`); }, 'reward');
  }

  // ---------- ręczna korekta (tylko tryb z pudełkiem) ----------
  fix(change) { return this.companion && this.commit(change, 'tap', 'any'); }
  // wskazanie, co jest na odkrytym żetonie; bez parametrów zostaje wylosowany
  revealEnemy(id, aspect, power) { return this.fix((s) => { const e = by(s.enemies, id); if (!e) return false; if (aspect) { e.aspect = aspect; e.power = power; } e.open = true; s.log.push(`Odkryty wróg: siła ${e.power}.`); }); }
  // figurki i żetony przygód: kind = 'courier' | 'boss', r = sekcja albo null (zdjęcie z planszy)
  fixFigure(kind, r) { return this.fix((s) => { const l = D.boss.loop; s[kind] = r === null ? null : kind === 'boss' ? { room: r, prev: l[(Math.max(0, l.indexOf(r)) + l.length - 1) % l.length], mask: s.boss?.mask ?? true } : { room: r }; s.log.push(`${kind === 'boss' ? 'Szef' : 'Paczka'}: ${r === null ? (kind === 'boss' ? 'zdjęty z planszy' : 'zdjęta z planszy') : `sekcja ${r}`}.`); }); }
  fixMask() { return this.fix((s) => { if (!s.boss) return false; s.boss.mask = !s.boss.mask; s.log.push(s.boss.mask ? 'Szef ma maskę.' : 'Szef nie ma maski.'); }); }
  fixCannon() { return this.fix((s) => { if (!s.cannon) return false; s.cannon.fixed = !s.cannon.fixed; s.cannon.done = false; s.log.push(s.cannon.fixed ? 'Armata naprawiona.' : 'Armata zepsuta.'); }); }
  setMode(mode) { return this.commit((s) => { if (s.mode === mode) return false; s.mode = mode; s.log.push(mode === 'companion' ? 'Tryb z pudełkiem: możesz wszystko poprawiać ręcznie.' : 'Tryb cyfrowy.'); }, 'tap', 'any'); }
  fixTrack(id, d) { return this.fix((s) => { const n = s[id] + d; if (n < 0 || n > D[id].max) return false; s.log.push(id === 'track_progress' ? `Postęp: ${n}.` : `Zagrożenie: ${n}.`); if (id === 'track_threat') addThreat(s, d); else if (d > 0) addProgress(s, ['token']); else { s.fields[s.fields.findLastIndex(Boolean)] = null; s.track_progress = n; } }); }
  fixMarker(v) { return this.fix((s) => { const n = clamp(Math.round(v), 1, D.track_threat.max); if (n === s.threat_marker) return false; s.threat_marker = n; s.log.push(`Próg zagrożenia: ${n}.`); }); }
  fixRings(i, d) { return this.fix((s) => { const n = clamp(s.slots[i].rings + d, 0, D.RINGS_MAX); if (n === s.slots[i].rings) return false; s.slots[i].rings = n; s.log.push(`${D.slot_profiles[i].name}: tornada ${n}.`); }); }
  fixUpgrade(i, k, id) { return this.fix((s) => { if (id && s.slots[i].upgrades.includes(id)) return false; s.slots[i].upgrades[k] = id; s.log.push(`${D.slot_profiles[i].name}: zmienione karty.`); }); }
  fixActive(i) { return this.fix((s) => { if (!s.slots[i].in_play || s.active === i) return false; s.active = i; s.log.push(`Aktywny: ${D.slot_profiles[i].name}.`); }); }
  fixRoom(r) { return this.fix((s) => { if (s.slots[s.active].room === r) return false; s.slots[s.active].room = r; s.log.push(`${D.slot_profiles[s.active].name} przestawiony: sekcja ${r}.`); }); }
  fixAddEnemy(r) { return this.fix((s) => { if (!s.pool.length) return false; spawnAt(s, r); s.log.push(`Dodany wróg: sekcja ${r}.`); }); }
  fixRemoveEnemy(id) { return this.fix((s) => { const e = by(s.enemies, id); if (!e) return false; s.enemies = s.enemies.filter((x) => x.id !== id); s.log.push(`Zdjęty wróg: sekcja ${e.room}.`); }); }
  fixMoveEnemy(id, r) { return this.fix((s) => { const e = by(s.enemies, id); if (!e || e.room === r) return false; e.room = r; s.log.push(`Wróg przestawiony: sekcja ${r}.`); }); }
  fixItem(r) { return this.fix((s) => { const it = adventureOf(s).item; if (!it) return false; s.item = r ? { room: r, holder: null } : null; s.log.push(r ? `${it.name}: sekcja ${r}.` : `${it.name} zdjęty z planszy.`); }); }
  fixHatch(r) { return this.fix((s) => { if (!s.hatches) return false; const on = s.hatches.rooms.includes(r); s.hatches.rooms = on ? s.hatches.rooms.filter((x) => x !== r) : [...s.hatches.rooms, r].sort((a, b) => a - b); s.log.push(`Klapa w sekcji ${r}: ${on ? 'zdjęta' : 'położona'}.`); }); }
  fixMastery(r, d) { return this.fix((s) => { const n = (s.mastery[r] || 0) + d; if (n < 0) return false; if (n) s.mastery[r] = n; else delete s.mastery[r]; s.log.push(`Żetony mistrzostwa w sekcji ${r}: ${n}.`); }); }
}
