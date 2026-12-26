// Łączy trzy części: silnik gry (state.js), widok 3D (scene.js) i przyciski na ekranie.
import * as D from '../data/game-data.js';
import { Game, words } from './state.js';
import { BoardScene } from './scene.js';
import { symbolURL, symbolsURL } from './symbols.js';
import { play, soundOn, toggleSound } from './sound.js';
import { PHRASES, GROUPS, bubble, clearBubbles } from './talk.js';
import { turnSignal, turnOver, keepAwake, canNotify, notifyOn, toggleNotify, notifyLabel } from './turn.js';
import { LESSON, practiceState } from './tutorial.js';
import { Room } from './net.js';
import { advise, nextTip, TIPS } from './hints.js';
import { ALL_ASSETS, PATHS, loadImage, status as assetStatus } from './assets.js';

const $ = (id) => document.getElementById(id);
let storage = { getItem: () => null, setItem: () => { throw new Error('brak localStorage'); } };
try { if (window.localStorage) storage = window.localStorage; } catch { /* przeglądarka blokuje zapis */ }

const game = new Game(storage);
let room = null, hosting = false, turnKey = '', wasMine = true, ruleDue = false, aiming = false;   // pokój do gry na kilku telefonach
const INK = '#17303a';
const SHAPES = {
  cone: '<path d="M12 3 21 20H3z"/>', sphere: '<circle cx="12" cy="12" r="9"/>',
  box: '<rect x="4" y="4" width="16" height="16" rx="1.5"/>', octa: '<path d="M12 2 21 12 12 22 3 12z"/>',
};
const shape = (p) => `<svg viewBox="0 0 24 24">${SHAPES[p.shape]}</svg>`;
const say = (t) => {
  const el = $('status'); el.textContent = t; el.classList.remove('small');
  if (el.scrollHeight > el.clientHeight + 2) el.classList.add('small');   // długi komunikat: mniejsza czcionka
};
const pawn = (i) => D.slot_profiles[i];
const upgrade = (id) => D.upgrade_cards.find((u) => u.id === id);
let fixing = false;               // korekta planszy (tylko tryb z pudełkiem)
let chosen = null;                // wrogowie zaznaczeni do pokonania; null = wybór domyślny
const aspect = (id) => D.enemy_aspects.find((a) => a.id === id);
const icon = (token) => {                // 'cloud*3' = symbol z liczbą
  const [id, n] = token.split('*'), x = symbolOf(id);
  return n ? { ...x, name: `${x.name} ×${n}` } : x;
};
const symbolOf = (id) => [...D.card_symbols, ...D.story_symbols].find((x) => x.id === id);

// ---------- okno wyboru: zwraca wybraną wartość albo null ----------
let settle = null;
$('dlg_pick').addEventListener('close', () => {
  if ($('dlg_pick').open) return;  // spóźniony sygnał z poprzedniego wyboru
  const f = settle; settle = null; f?.(null); });
function pick(title, text, options, closeLabel = 'Zamknij') {
  settle?.(null); settle = null;
  $('pick_title').textContent = title; $('pick_text').textContent = text; $('pick_close').textContent = closeLabel;
  $('pick_list').replaceChildren();
  return new Promise((done) => {
    options.forEach((o) => {
      const b = rowButton(o); b.onclick = () => { settle = null; $('dlg_pick').close(); done(o.value); };
      $('pick_list').append(b);
    });
    settle = done;
    if (!$('dlg_pick').open) $('dlg_pick').showModal();
    $('dlg_pick').scrollTop = 0;
  });
}
function rowButton({ title, text = '', symbol, color = INK, art, profile }) {
  const b = document.createElement('button'); b.className = 'row';
  if (profile) { b.innerHTML = shape(profile); b.style.setProperty('--c', profile.accent); b.style.setProperty('--l', profile.line); }
  else if (symbol) {
    const img = document.createElement('img'); img.alt = ''; img.src = symbolURL(symbol, '#ffffff', 96); img.style.background = color; b.append(img);
    if (art) loadImage(art).then((x) => { if (x) { img.src = x.src; img.className = 'art'; } });
  }
  const s = document.createElement('span'), t = document.createElement('b'); t.textContent = title; s.append(t, text); b.append(s);
  return b;
}

// ---------- tory ----------
const TRACKS = { track_progress: 'Postęp', track_threat: 'Zagr.' };
for (const [id, label] of Object.entries(TRACKS)) {
  const long = id === 'track_threat' ? 'Zagrożenie' : label;
  $(id).innerHTML = `<span aria-label="${long}">${label} <b></b></span><button class="step" aria-label="${long}: mniej">−</button><div class="bar"></div><button class="step" aria-label="${long}: więcej">+</button>`;
  const [minus, plus] = $(id).querySelectorAll('button');
  minus.onclick = () => game.fixTrack(id, -1); plus.onclick = () => game.fixTrack(id, 1);
}
const trackMax = (id) => (id === 'track_progress' ? game.adventure.goal : D.track_threat.max);   // tor postępu pokazujemy do celu
const threatBar = $('track_threat').querySelector('.bar');
const marker = document.createElement('div');
marker.className = 'marker'; marker.setAttribute('role', 'slider'); marker.setAttribute('aria-label', 'Próg zagrożenia');
marker.setAttribute('aria-valuemin', 1); marker.setAttribute('aria-valuemax', D.track_threat.max);
const placeMarker = (v) => { marker.style.left = `${(v / D.track_threat.max) * 100}%`; marker.setAttribute('aria-valuenow', v); };
let drag = null;
marker.onpointerdown = (e) => { marker.setPointerCapture(e.pointerId); drag = game.state.threat_marker; };
marker.onpointermove = (e) => {
  if (drag === null) return;
  const b = threatBar.getBoundingClientRect();
  drag = Math.max(1, Math.min(D.track_threat.max, Math.round(((e.clientX - b.left) / b.width) * D.track_threat.max)));
  placeMarker(drag);
};
const setMarker = (v) => { if (!game.fixMarker(v)) placeMarker(game.state.threat_marker); };
marker.onpointerup = () => { if (drag !== null) { const v = drag; drag = null; setMarker(v); } };
marker.onpointercancel = () => { drag = null; placeMarker(game.state.threat_marker); };
marker.onkeydown = (e) => {
  const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
  if (d) { e.preventDefault(); setMarker(game.state.threat_marker + d); }
};
function renderTrack(id, s) {
  const el = $(id), bar = el.querySelector('.bar'), max = trackMax(id);
  if (bar.querySelectorAll('i').length !== max) {
    bar.classList.toggle('dense', max > 24); bar.innerHTML = '<i></i>'.repeat(max); bar.lastChild.classList.add('last');
    if (id === 'track_threat') bar.append(marker);
  }
  const rewards = id === 'track_progress' ? game.rewards : [];
  bar.querySelectorAll('i').forEach((c, i) => {
    const k = rewards.findIndex((r) => r.at === i + 1);
    c.classList.toggle('on', id === 'track_progress' ? !!s.fields[i] : i < s[id]); c.classList.toggle('gate', k >= 0); c.classList.toggle('done', s.claimed.includes(k));
  });
  el.querySelector('b').textContent = `${s[id]}/${id === 'track_progress' ? max : s.threat_marker}`;
  const [minus, plus] = el.querySelectorAll('button'); minus.disabled = s[id] <= 0; plus.disabled = s[id] >= max;
}

// ---------- stanowiska ----------
D.slot_profiles.forEach((p, i) => {
  const b = document.createElement('button');
  b.style.setProperty('--c', p.accent); b.style.setProperty('--l', p.line);
  b.onclick = () => (coach && !allowed(`slot:${i}`) ? nudge() : fixing ? game.fixActive(i) : game.callable().includes(i) ? call(i) : openStation(i));
  $('slots').append(b);
});
let shown = 0;
function openStation(i) { shown = i; renderStation(); if (!$('dlg_station').open) $('dlg_station').showModal(); }
function renderStation() {
  const p = pawn(shown), s = game.state.slots[shown], dlg = $('dlg_station');
  dlg.style.setProperty('--c', p.accent); dlg.style.setProperty('--l', p.line);
  $('station_name').textContent = p.name; $('rings_label').textContent = `Tornada: ${s.rings}`;
  $('rings_value').innerHTML = Array.from({ length: D.RINGS_MAX }, (_, k) => `<i${k < s.rings ? ' class="on"' : ''}></i>`).join('');
  dlg.querySelectorAll('[data-ring]').forEach((b) => { b.hidden = !game.companion; b.disabled = +b.dataset.ring < 0 ? s.rings <= 0 : s.rings >= D.RINGS_MAX; });
  $('station_hint').textContent = game.companion ? 'Dotknij miejsca, aby wpiąć lub zdjąć kartę.' : 'Karty potencjału dostajecie na progach toru postępu.';
  $('station_slots').replaceChildren(...s.upgrades.map((id, k) => {
    const u = id && upgrade(id);
    const b = rowButton(u ? { title: u.name, text: u.text, symbol: u.symbol, color: u.color, art: PATHS.upgrade(u.id) } : { title: `Miejsce ${k + 1}`, text: 'puste' });
    b.classList.toggle('empty', !u); b.disabled = !game.companion; b.onclick = () => swapUpgrade(shown, k); return b;
  }));
}
document.querySelectorAll('[data-ring]').forEach((b) => { b.onclick = () => { game.fixRings(shown, +b.dataset.ring); renderStation(); }; });
const cardRow = (u) => ({ value: u.id, title: u.name, text: u.text, symbol: u.symbol, color: u.color, art: PATHS.upgrade(u.id) });
async function swapUpgrade(i, k) {
  const has = game.state.slots[i].upgrades;
  // najpierw karty tego pionka, potem pozostałe (gdyby w pudełku było inaczej)
  const own = D.slot_profiles[i].upgrade_set;
  const options = [...D.upgrade_cards].sort((a, b) => own.includes(b.id) - own.includes(a.id)).filter((u) => !has.includes(u.id)).map(cardRow);
  if (has[k]) options.unshift({ value: 'none', title: 'Zdejmij kartę', text: upgrade(has[k]).name, symbol: 'dash', color: '#8a979a' });
  $('dlg_station').close();
  const id = await pick(`${pawn(i).name}: miejsce ${k + 1}`, 'Wybierz kartę ulepszenia.', options);
  if (id) game.fixUpgrade(i, k, id === 'none' ? null : id);
  openStation(i);
}
async function choosePotential() {
  const i = game.state.offers[0], own = game.setOf(i);
  const id = await pick(`${pawn(i).name}: karta potencjału`, `Wybierz jedną ze swoich kart. Działa do końca gry. Potem gra dalej: ${pawn(game.state.active).name}.`, own.map((x) => { const row = cardRow(upgrade(x)); return game.state.slots[i].upgrades.some(Boolean) || D.slot_profiles[i].upgrade_set.indexOf(x) >= D.STARTER_CARDS ? row : { ...row, text: `${row.text}. Dobra na początek.` }; }), 'Później');
  if (!id) return;
  const before = game.state; if (!game.choosePotential(id)) return;
  setTimeout(() => play('support'), 500);
  await scene?.showcase(i, id);
  // z pudełkiem na stole: przypomnienie, żeby złożyć prawdziwe klocki
  if (game.companion && game.state !== before) await new Promise((next) => {
    const u = upgrade(id);
    showCard({ no: pawn(i).name, name: 'Czas składać!', text: `Odwróć swoją kartę (${u.text.toLowerCase()}) i zbuduj wyposażenie z rysunku.`, note: `Postaw figurkę z powrotem w sekcji ${game.state.slots[i].room}.`, image: symbolURL(u.symbol, INK), art: PATHS.upgrade(u.id), button: 'Gotowe', then: next });
  });
  if (game.state.offers.length) choosePotential();      // kolejny pionek
}

// ---------- KROK A ----------
async function stepA() {
  const next = game.nextCard; let symbols;
  // gra z pudełkiem: wskazujesz kartę rundy ze stołu; treść kart przygody aplikacja już zna
  if (game.companion && !next.story) {
    const one = await pick('Co jest na karcie rundy?', 'Dotknij symbolu z karty na stole.', [...D.card_symbols.map((x) => ({ value: x.id, title: x.name, text: x.text, symbol: x.symbol })), { value: 'random', title: 'Niech aplikacja wylosuje', symbol: 'back', color: '#8a979a' }]);
    symbols = one && one !== 'random' ? [one] : one;
    if (!symbols) return;
  }
  if (symbols && symbols !== 'random') return play1(symbols);   // kartę już widać na stole
  // najpierw karta do przeczytania, a po zamknięciu okna wszystko dzieje się na widocznej planszy
  const card = game.peek(), c = game.chapter_counter; if (!card || game.busy) return;
  play('card');
  showCard({ no: card.story ? `${D.chapter_names[c.index + 1]} się zaczyna` : `${D.chapter_names[c.index]}, karta ${c.card + 1} z ${c.per}`, name: card.name, text: card.symbols.map((x) => `${icon(x).name}: ${icon(x).text}`).join('. ') + '.', note: card.rule ? `Nowa zasada: ${card.rule}` : '', image: symbolsURL(card.symbols.map((x) => icon(x).symbol), INK), art: PATHS.card(card.id), button: 'Wykonaj', then: () => play1(undefined, card.symbols) });
}
// Karta „Zatrzymanie”: zanim wrogowie ruszą, gracz wskazuje, który zostaje.
async function play1(symbols, list = symbols) {
  const s = game.state, has = s.slots.some((x) => x.in_play && x.upgrades.includes('upg_freeze')); let hold = null;
  if (has && s.enemies.length > 1 && list.some((x) => x.startsWith('advance'))) {
    const soon = game.threats.map((e) => e.id);
    hold = await pick('Zatrzymanie: kto stoi w miejscu?', 'Pozostali wrogowie idą naprzód.', [...s.enemies].sort((a, b) => soon.includes(b.id) - soon.includes(a.id)).map((e) => ({ ...foeRow(e), value: e.id, text: soon.includes(e.id) ? 'o krok od celu!' : '' })), 'Wybierz za mnie');
  }
  game.stepA(symbols, hold);
}
const foeRow = (e) => (e.open ? { title: `Sekcja ${e.room}: ${aspect(e.aspect).name} ${e.power}`, symbol: aspect(e.aspect).symbol, color: aspect(e.aspect).color } : { title: `Sekcja ${e.room}: zakryty wróg`, symbol: 'foe' });
// ---------- zdolności „raz na turę” ----------
async function useAbility(u) {
  if (u.use === 'trail') {
    const st = game.strength, ids = game.best(), power = sumOf(ids);
    if (await pick(u.name, 'Pokonani wrogowie dają postęp, a potem normalnie się ruszasz.', [{ value: 'yes', title: `Pokonaj ${ids.length}: siła ${power} z ${st.total}`, symbol: u.symbol, color: u.color }], 'Wróć')) game.useCard('trail', { ids });
    return;
  }
  const list = game.options(u.use);
  const rows = list.map((o, k) => {
    if (o.card) return { ...cardRow(upgrade(o.card)), value: k + 1 };
    if (!o.enemy) return { value: k + 1, title: `Sekcja ${o.room}`, text: `zakrytych: ${game.state.enemies.filter((e) => e.room === o.room && !e.open).length}`, symbol: 'eye', color: u.color };
    return { ...foeRow(o.enemy), value: k + 1, text: `${o.dir === 1 ? 'krok w przód: ' : o.dir === -1 ? 'krok w tył: ' : 'trafia '}do sekcji ${o.room}` };
  });
  const k = await pick(u.name, u.text, rows, 'Wróć'); if (!k) return;
  const o = list[k - 1]; game.useCard(u.use, { enemy: o.enemy?.id, room: o.room, card: o.card });
}
function drawAbilities() {
  const list = coach || fixing || playing ? [] : game.abilities();
  $('abilities').replaceChildren(...list.map((u) => {
    const b = document.createElement('button'), img = document.createElement('img'); img.alt = ''; img.src = symbolURL(u.symbol, '#ffffff', 64); img.style.background = u.color;
    b.append(img, u.label); b.onclick = () => useAbility(u); return b;
  }));
}
async function showCard({ no, name, text, note, image, art, button = 'Dalej', then = null }) {
  $('card_btn').textContent = button; $('dlg_card').onclose = () => { $('dlg_card').onclose = null; then?.(); };
  $('card_no').textContent = no; $('card_name').textContent = name; $('card_text').textContent = text; $('card_note').textContent = note;
  $('card_art').src = image; if (!$('dlg_card').open) $('dlg_card').showModal();
  const img = art && await loadImage(art); if (img && $('card_no').textContent === no) $('card_art').src = img.src;
}

// ---------- odkrywanie wroga (gra z pudełkiem) ----------
function askEnemy(id, title) {
  const list = $('foe_list'); $('foe_title').textContent = title;
  return new Promise((done) => {
    let result = null;
    list.replaceChildren(...D.enemy_aspects.flatMap((a) => D.enemy_powers.map((p) => {
      const b = document.createElement('button'); b.type = 'button'; b.style.background = a.color; b.setAttribute('aria-label', `${a.name}, siła ${p}`);
      const img = document.createElement('img'); img.alt = ''; img.src = symbolURL(a.symbol, '#ffe2a0', 64); b.append(img, String(p));
      b.onclick = () => { result = [a.id, p]; $('dlg_foe').close(); }; return b;
    })));
    $('foe_random').onclick = () => { result = []; $('dlg_foe').close(); };
    $('dlg_foe').onclose = () => { if (result) game.revealEnemy(id, ...result); done(!!result); };
    $('dlg_foe').showModal();
  });
}
async function revealNext() {
  const e = game.toReveal[0]; if (!e) return;
  if (await askEnemy(e.id, `Sekcja ${e.room}: odkryj żeton wroga`) && game.toReveal.length) revealNext();
}

// ---------- KROK C: których wrogów pokonać ----------
const picked = () => (game.state.step === 'C' && !game.busy ? (chosen || game.best()) : []);
const sumOf = (ids) => game.strength.foes.filter((e) => ids.includes(e.id)).reduce((a, e) => a + e.power, 0);
function toggleEnemy(e) {
  if (game.armored(e)) return say(game.has('trap') ? 'Ten wróg ma pancerz. Złapie go tylko klapa w sekcji 1 lub 12.' : 'Ten wróg ma pancerz. Teraz nie da się go pokonać.');
  const now = picked(), total = game.strength.total, next = now.includes(e.id) ? now.filter((x) => x !== e.id) : [...now, e.id];
  if (sumOf(next) > total) { return say(e.power > total ? `Za mało siły: ${total} na ${e.power}.${game.callable().length ? ' Wezwij wsparcie.' : ''}` : `Razem to ${sumOf(next)}, a macie siłę ${total}. Odznacz innego wroga.`); }
  chosen = next; render(game.state);
}

// ---------- paczka: idzie z pionkiem, dopóki nie każesz jej zostawić ----------
let escort = true;
async function go(r) {
  const s = game.state; let carry = escort && s.courier?.room === game.me.room;
  const foes = s.enemies.filter((e) => e.room === r).length;
  if (carry && foes) {
    const a = await pick(`Zabrać paczkę do sekcji ${r}?`, 'Stoją tam wrogowie. Od razu trafią na tor zagrożenia.', [
      { value: 'no', title: 'Paczka zostaje', symbol: 'shield', color: '#56707a' }, { value: 'yes', title: `Zabieram: zagrożenie +${foes}`, symbol: 'warn', color: '#b5442f' }], 'Wróć');
    if (!a) return; carry = a === 'yes';
  }
  game.stepB(r, carry);
}
async function call(i) {
  const s = game.state; let carry = false;
  if (s.courier?.room === s.slots[i].room) {
    const a = await pick(`${pawn(i).name} stoi przy paczce`, 'Czy ma ją przynieść?', [{ value: 'yes', title: 'Tak, przynosi paczkę', symbol: 'parcel' }, { value: 'no', title: 'Nie, paczka zostaje', symbol: 'shield', color: '#56707a' }], 'Wróć');
    if (!a) return; carry = a === 'yes';
  }
  game.callSupport(i, carry);
}
// ---------- koniec tury: strzał z armaty i próba zabrania maski ----------
async function finishTurn(ids) {
  const s = game.state, st = game.strength, extra = {};
  if (!s.glide && game.me.upgrades.includes('upg_glide')) return game.stepC(ids);   // najpierw oczyszczanie, potem dodatkowy ruch
  if (st.cannon === 'repair' || (st.cannon && s.enemies.some((e) => !ids.includes(e.id)))) {
    const left = s.enemies.filter((e) => !ids.includes(e.id)), rooms = [...new Set(left.map((e) => e.room))].sort((a, b) => a - b);
    const options = rooms.map((r) => { const n = left.filter((e) => e.room === r).length; return { value: r, title: `Sekcja ${r}`, text: `znika wrogów: ${n}`, symbol: 'cannon', color: '#b5301f' }; });
    if (st.cannon === 'repair' && !rooms.length) options.push({ value: D.CANNON_ROOM, title: 'Napraw i strzel na wiwat', symbol: 'cannon' });
    options.push({ value: 'no', title: 'Bez strzału', text: st.cannon === 'repair' ? 'armata zostaje zepsuta' : '', symbol: 'dash', color: '#8a979a' });
    const a = await pick(st.cannon === 'repair' ? 'Naprawiasz armatę! Gdzie strzelić?' : 'Gdzie strzelić z armaty?', 'Trafieni wrogowie wracają do puli, bez postępu.', options, 'Wróć');
    if (!a) return; if (a !== 'no') extra.fire = a;
  }
  if (st.steal && game.companion) {
    const a = await pick('Rzuć żetonem szefa', 'Co wypadło?', [{ value: 'win', title: 'Bez maski', text: 'maska zabrana', symbol: 'medal', color: '#b07f1f' }, { value: 'lose', title: 'Z maską', text: 'nie udało się', symbol: 'mask', color: '#7a1f2b' }, { value: 'random', title: 'Niech aplikacja rzuci', symbol: 'back', color: '#8a979a' }], 'Wróć');
    if (!a) return; if (a !== 'random') extra.steal = a === 'win';
  }
  game.stepC(ids, extra);
}

// ---------- dotyk planszy ----------
// pokój, w którym stoi dotknięta rzecz (null: stanowisko obok pokładu)
function roomOf({ type, index }) {
  const s = game.state; if (type === 'station') return null;
  return (type === 'enemy' ? s.enemies.find((e) => e.id === index)?.room : type === 'pawn' ? s.slots[index].room : type === 'item' ? s.item?.room : type === 'courier' ? s.courier?.room : type === 'boss' ? s.boss?.room : type === 'cannon' ? D.CANNON_ROOM : D.deck_rooms[index]?.id) ?? null;
}
function onPick({ type, index }, floor) {
  if (aiming) { if (!pointAt({ type, index })) say(AIM_TEXT); return; }
  const s = game.state, foe = type === 'enemy' && s.enemies.find((e) => e.id === index);
  if ((type === 'boss' && !s.boss) || (type === 'courier' && !s.courier)) return;
  if (type === 'station' && coach) return nudge();
  if (type === 'station') return fixing ? game.fixActive(index) : openStation(index);
  if (type === 'enemy' && !foe) return;
  const r = foe ? foe.room : type === 'pawn' ? s.slots[index].room : type === 'item' ? s.item.room : type === 'courier' ? s.courier?.room : type === 'boss' ? s.boss?.room : type === 'cannon' ? D.CANNON_ROOM : D.deck_rooms[index].id;
  if (coach && !allowed(type === 'pawn' && coachAllow().startsWith('slot') ? `slot:${index}` : `room:${r}`)) return nudge();
  if (type === 'pawn' && !fixing && game.choosingStart) return game.switchStart(index);
  if (fixing) return { room: () => game.fixRoom(r), mastery: () => addToRoom(r), item: () => addToRoom(r), courier: () => addToRoom(r), boss: () => addToRoom(r), cannon: () => addToRoom(r), enemy: () => editEnemy(foe), pawn: () => game.fixActive(index) }[type]();
  if (type === 'pawn' && game.callable().includes(index)) return call(index);
  if (type === 'courier' && s.step === 'B' && r === game.me.room && !game.busy) { escort = !escort; return say(escort ? 'Zabierasz paczkę ze sobą.' : 'Paczka zostaje w tym pokoju. Dotknij jej, by ją zabrać.'); }
  if (game.reachable().includes(r)) return go(r);
  const under = floor && D.deck_rooms[floor.index].id;
  if (type === 'pawn' && game.reachable().includes(under)) return go(under);
  if (foe && s.step === 'C' && !game.busy && !s.glide && game.strength.foes.some((e) => e.id === foe.id)) return toggleEnemy(foe);
  if (type === 'pawn') return say(`${pawn(index).name}: tornada ${s.slots[index].rings}, sekcja ${r}.`);
  if (foe) return say(foe.open ? `${aspect(foe.aspect).name}, siła ${foe.power}. Potrzeba wspólnej siły co najmniej ${foe.power}.` : `Sekcja ${r}: zakryty wróg. Odkryje go pionek, który tu wejdzie.`);
  if (type === 'boss' && !s.boss.mask && s.step === 'C' && r === game.me.room && !game.busy) return toggleEnemy({ id: 'boss', power: D.boss.power, boss: true });
  if (type === 'boss') return say(s.boss.mask ? `Szef w masce, sekcja ${r}. Nie da się go pokonać.` : `Szef bez maski, sekcja ${r}. Potrzeba siły ${D.boss.power}.`);
  if (type === 'courier') return say(`Paczka w sekcji ${r}. Pionek z tego pokoju może ją zabrać.`);
  if (type === 'cannon') return say(s.cannon?.fixed ? 'Armata naprawiona.' : 'Armata jest zepsuta! Zakończ turę w sekcji 3 po karcie C, by ją naprawić.');
  if (type === 'item') return say(`${game.adventure.item.name} w sekcji ${r}. Zbierzcie go w kroku C, zanim na koniec tury stanie tu wróg.`);
  if (type === 'mastery') return say(`Sekcja ${r}: żetony mistrzostwa ${s.mastery[r]}. Zbiera je pionek w kroku C.`);
  if (game.busy) return;
  if (s.step === 'A') return say('Najpierw krok A: karta rundy.');
  if (s.step === 'C') return say('Ruch zakończony. Teraz krok C: wsparcie i oczyszczenie pokoju.');
  if (r !== game.me.room) say(`Sekcja ${r}: brak bezpośredniego przejścia. Można iść do: ${game.reachable().join(', ')}.`);
}
async function editEnemy(e) {
  const next = game.layout.path[e.room];
  const what = await pick(`Wróg w sekcji ${e.room}`, 'Co poprawić?', [
    { value: 'type', title: 'Zmień żeton', text: 'rodzaj i siła', symbol: 'foe' },
    ...(next === 'goal' ? [] : [{ value: 'move', title: `Przesuń do sekcji ${next}`, text: 'o 1 krok po ścieżce', symbol: 'step' }]),
    { value: 'remove', title: 'Zdejmij z planszy', symbol: 'dash', color: '#8a979a' }]);
  if (what === 'type') askEnemy(e.id, `Sekcja ${e.room}: jaki to wróg?`);
  if (what === 'move') game.fixMoveEnemy(e.id, next);
  if (what === 'remove') game.fixRemoveEnemy(e.id);
}
async function addToRoom(r) {
  const n = game.state.mastery[r] || 0, it = game.adventure.item, here = game.state.item && !game.state.item.holder && game.state.item.room === r;
  const { courier: cu, boss: bo, cannon: ca } = game.state, id = game.adventure.id, grey = '#8a979a';
  const extra = [
    ...(id === 'adventure_5' ? [cu?.room === r ? { value: 'courier-', title: 'Zdejmij paczkę', symbol: 'dash', color: grey } : { value: 'courier+', title: 'Połóż tu paczkę', symbol: 'parcel' }] : []),
    ...(id === 'adventure_6' ? [bo?.room === r ? { value: 'boss-', title: 'Zdejmij szefa', symbol: 'dash', color: grey } : { value: 'boss+', title: 'Postaw tu szefa', symbol: 'mask' }] : []),
    ...(bo ? [{ value: 'mask', title: bo.mask ? 'Zabierz szefowi maskę' : 'Oddaj szefowi maskę', symbol: 'mask', color: '#7a1f2b' }] : []),
    ...(ca && r === D.CANNON_ROOM ? [{ value: 'cannon', title: ca.fixed ? 'Armata: zepsuta' : 'Armata: naprawiona', symbol: 'cannon' }] : [])];
  const what = await pick(`Sekcja ${r}`, 'Co dołożyć lub zdjąć?', [...extra,
    { value: 'foe', title: 'Dodaj zakrytego wroga', symbol: 'foe' },
    ...(D.deck_rooms[r - 1].mastery ? [{ value: 'plus', title: 'Dodaj żeton mistrzostwa', text: `teraz: ${n}`, symbol: 'medal', color: '#b07f1f' }] : []),
    ...(n ? [{ value: 'minus', title: 'Zdejmij żeton mistrzostwa', text: `teraz: ${n}`, symbol: 'dash', color: '#8a979a' }] : []),
    ...(it ? [here ? { value: 'noitem', title: `Zdejmij: ${it.name.toLowerCase()}`, symbol: 'dash', color: '#8a979a' } : { value: 'item', title: `Połóż tutaj: ${it.name.toLowerCase()}`, symbol: it.symbol, color: '#b5301f' }] : []),
    ...(D.deck_rooms[r - 1].hatch && game.state.hatches ? [{ value: 'hatch', title: game.state.hatches.rooms.includes(r) ? 'Zdejmij żeton klapy' : 'Połóż żeton klapy', symbol: 'hatch' }] : [])]);
  if (what === 'hatch') game.fixHatch(r);
  if (/^(courier|boss)[+-]$/.test(what || '')) game.fixFigure(what.slice(0, -1), what.endsWith('+') ? r : null);
  if (what === 'mask') game.fixMask();
  if (what === 'cannon') game.fixCannon();
  if (what === 'item') game.fixItem(r);
  if (what === 'noitem') game.fixItem(null);
  if (what === 'foe') game.fixAddEnemy(r);
  if (what === 'plus') game.fixMastery(r, 1);
  if (what === 'minus') game.fixMastery(r, -1);
}

// ---------- główny przycisk: zawsze następna rzecz do zrobienia ----------
function mainAction() {
  const s = game.state;
  if (game.result) return ['Nowa gra', openSetup];
  if (!fixing && !game.myTurn) return [s.offers.length ? `${turnName()} wybiera kartę` : `Teraz gra: ${turnName()}`, () => say(waitText())];
  if (s.offers.length) return [`${pawn(s.offers[0]).name}: karta potencjału`, choosePotential];
  if (fixing) return [`Sekcja ${game.me.room}: dodaj…`, () => addToRoom(game.me.room)];
  if (game.toReveal.length) return ['Odkryj żeton wroga', revealNext];
  if (s.step === 'A') return [game.nextCard.story ? `${pawn(s.active).name}: ${game.nextCard.name.toLowerCase().replace(/ (.)$/, (x) => x.toUpperCase())}` : `${pawn(s.active).name}: karta rundy`, stepA];
  if (s.step === 'B') return ['Zakończ ruch', () => game.endMove()];
  if (s.glide === 1) return ['Zostań i zakończ turę', () => finishTurn([])];
  const st = game.strength, ids = picked(), caught = st.trapped.filter((x) => !ids.includes(x)).length, gain = ids.filter((x) => x !== 'boss').length + caught + st.mastery + st.item;
  return [ids.length ? `Pokonaj ${ids.length === 1 && ids[0] === 'boss' ? 'szefa' : ids.length}: siła ${sumOf(ids)} z ${st.total}` : caught ? `Uwięź ${caught}: postęp +${gain}` : gain ? `${st.item ? `Weź ${game.adventure.item.name.toLowerCase()}` : 'Zbierz żetony'}: postęp +${gain}` : st.cannon === 'repair' ? 'Napraw armatę i strzel' : st.cannon && s.enemies.length ? 'Strzel z armaty' : st.closes ? 'Zamknij klapę' : st.steal ? 'Zabierz maskę szefowi' : 'Zakończ turę', () => finishTurn(ids)];
}
function hint() {
  const s = game.state;
  if (fixing) return 'Korekta: dotknij sekcji, wroga lub pionka.';
  if (!game.myTurn) return game.result ? '' : waitText();
  if (game.busy) return '';
  if (s.step === 'A') {
    if (game.choosingStart) return 'Dotknij pionka, by zmienić jego pokój startowy, albo odkryj kartę.';
    const n = game.threats.length;
    return n ? `Uwaga: ${n} ${words.plural(n, 'wróg', 'wrogowie', 'wrogów')} o krok od celu!` : '';
  }
  if (s.step === 'B' && s.courier?.room === game.me.room) return escort ? 'Zabierasz paczkę. Dotknij jej, by została.' : 'Paczka zostaje. Dotknij jej, by ją zabrać.';
  if (s.step === 'B') return `Wybierz sekcję z ramką.${s.item && !s.item.holder && !s.log.some((x) => x.includes('leży w sekcji')) ? ` ${game.adventure.item.name} leży w sekcji ${s.item.room}.` : ''}`;
  if (s.step !== 'C') return '';
  if (s.glide) return s.glide === 1 ? 'Wybierz sekcję z ramką albo zostań.' : 'Zakończ turę.';
  const st = game.strength, need = st.beatable.reduce((a, e) => a + e.power, 0), c = game.callable();
  const parts = [];
  if (st.foes.some((e) => game.armored(e)) && !st.trapped.length) parts.push('Wróg w pancerzu jest nie do pokonania.');
  if (st.beatable.length) parts.push(`Wasza siła: ${st.total}, wrogowie razem: ${need}.`);
  if (st.steal) parts.push('Szef jest obok: na koniec tury spróbujesz zabrać mu maskę.');
  if (c.length) parts.push(`Możesz wezwać pionek ${c.map((i) => i + 1).join(', ')}.`);
  return parts.join(' ');
}

// ---------- pozostałe przyciski ----------
$('btn_main').onclick = () => (coach && !allowed('main') ? nudge() : mainAction()[1]());
$('btn_undo').onclick = () => { if (coach) nudge(); else game.undo(); };
$('btn_camera').onclick = () => scene?.home();
$('btn_fix').onclick = () => { fixing = !fixing; render(game.state); };
// lot nad chmurami: można zatrzymać, żeby oszczędzać baterię
const FLY_KEY = 'deck12_fly', flyLabel = () => { $('btn_fly').textContent = `Ruch chmur: ${scene?.flying ? 'włączony' : 'wyłączony'}`; };
$('btn_fly').onclick = () => { if (!scene) return; scene.flying = !scene.flying; scene.lastSky = performance.now(); try { storage.setItem(FLY_KEY, scene.flying ? '1' : '0'); } catch { /* bez zapisu */ } flyLabel(); };
$('btn_notify').onclick = async () => { await toggleNotify(); room.eager = notifyOn(); $('btn_notify').textContent = notifyLabel(); };
$('btn_sound').onclick = () => { toggleSound(); soundLabel(); };
const soundLabel = () => { $('btn_sound').textContent = `Dźwięki: ${soundOn() ? 'włączone' : 'wyłączone'}`; };
$('btn_menu').onclick = async () => {
  if (coach) return nudge();
  tipsLabel(); flyLabel(); $('btn_phones').hidden = !room?.available; $('btn_learn2').hidden = !!game.net;
  $('rules_story').innerHTML = [`<p><b>${game.adventure.name}:</b> cel ${game.adventure.goal}, próg zagrożenia ${game.adventure.threat_limit}.</p>`, ...game.activeRules.map((t) => `<p>${t}</p>`)].join('');
  soundLabel(); $('btn_notify').hidden = !game.net || !canNotify(); $('btn_notify').textContent = notifyLabel();
  $('save_info').textContent = game.saveOk ? game.net ? `Gra zapisuje się w pokoju ${room.code}.` : 'Stan gry zapisuje się sam na tym urządzeniu.' : 'Uwaga: ta przeglądarka nie pozwala na zapis. Po zamknięciu strony gra zniknie.';
  $('btn_mode').textContent = game.companion ? 'Przełącz: tylko w telefonie' : 'Przełącz: z pudełkiem na stole';
  $('assets_sum').textContent = 'sprawdzam…'; $('dlg_menu').showModal();
  await Promise.all(ALL_ASSETS.map(loadImage));
  $('assets_sum').textContent = `${ALL_ASSETS.filter((p) => assetStatus.get(p)).length} z ${ALL_ASSETS.length}`;
  $('assets_list').innerHTML = ALL_ASSETS.map((p) => `<li${assetStatus.get(p) ? '' : ' class="no"'}><span>${p}</span><span>${assetStatus.get(p) ? 'jest' : 'zastępczy'}</span></li>`).join('');
};
$('btn_mode').onclick = () => { fixing = false; game.setMode(game.companion ? 'digital' : 'companion'); $('dlg_menu').close(); };
$('rules_text').innerHTML = [
  '<b>Cel:</b> zapełnić tor postępu do celu, zanim wrogowie zapełnią tor zagrożenia do progu.',
  '<b>Krok A, karta:</b> wykonaj symbole. Chmura i księżyc: nowi zakryci wrogowie na tych wejściach. Naprzód: wszyscy wrogowie idą o krok złotą ścieżką. Kto dojdzie do pola celu, zajmuje pole toru zagrożenia. Czajnik i komiks: żeton mistrzostwa w tym pokoju.',
  '<b>Krok B, ruch:</b> najwyżej tyle ruchów, ile pionek ma tornad, tylko przez drzwi. Wróg w pokoju zatrzymuje ruch.',
  '<b>Krok C, oczyszczanie:</b> wezwij dowolnych kolegów z odległości 1 ruchu. Siła to suma tornad i kart. Pokonujecie dowolnych wrogów, których łączna siła nie jest większa od waszej. Każdy pokonany wróg i każdy żeton mistrzostwa to 1 pole postępu.',
  '<b>Progi:</b> karta potencjału albo tornado dla każdego pionka.',
  `<b>Rozdziały:</b> po ${D.CARDS_PER_CHAPTER} kartach rundy następny gracz odkrywa kartę przygody, a karty rundy tasuje się od nowa.`,
].map((t) => `<p>${t}</p>`).join('');

let players = [true, true, true, true];
D.slot_profiles.forEach((p, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.innerHTML = shape(p); b.setAttribute('aria-label', p.name);
  b.style.setProperty('--c', p.accent); b.style.setProperty('--l', p.line);
  b.onclick = () => { players[i] = !players[i]; if (players.filter(Boolean).length < 2) players[i] = true; renderSetup(); };
  $('setup_players').append(b);
});
let first = 0, adventure = game.state.adventure;
D.slot_profiles.forEach((p, i) => {
  const b = document.createElement('button'); b.type = 'button'; b.innerHTML = shape(p); b.setAttribute('aria-label', `Zaczyna ${p.name}`);
  b.style.setProperty('--c', p.accent); b.style.setProperty('--l', p.line);
  b.onclick = () => { first = i; renderSetup(); };
  $('setup_first').append(b);
});
function renderSetup() {
  $('setup_adventure').replaceChildren(...D.adventures.map((a) => {
    const b = document.createElement('button'); b.type = 'button'; b.setAttribute('aria-pressed', a.id === adventure);
    const t = document.createElement('b'), u = document.createElement('small'); t.textContent = a.name; u.textContent = `cel ${a.goal}, próg ${a.threat_limit}`;
    b.append(t, u); b.onclick = () => { adventure = a.id; renderSetup(); }; return b;
  }));
  if (!players[first]) first = players.indexOf(true);
  [...$('setup_players').children].forEach((b, i) => b.setAttribute('aria-pressed', players[i]));
  [...$('setup_first').children].forEach((b, i) => { b.hidden = !players[i]; b.setAttribute('aria-pressed', i === first); });
}
function openSetup() {
  adventure = game.state.adventure; players = game.state.slots.map((x) => x.in_play);
  $('setup_cancel').hidden = game.fresh; document.querySelector(`[name=mode][value=${game.state.mode}]`).checked = true;
  renderSetup(); $('dlg_menu').close(); $('btn_learn').hidden = $('btn_phones2').hidden = !!game.net || hosting; $('btn_phones2').hidden ||= !room?.available;
  if (!$('dlg_setup').open) $('dlg_setup').showModal();
}
$('btn_restart').onclick = openSetup;
$('btn_start').onclick = () => {
  const setup = { mode: document.querySelector('[name=mode]:checked').value, players: [...players], first, adventure };
  if (hosting) { const g = new Game({ getItem: () => null, setItem() {} }); g.restart(setup); $('dlg_setup').close(); return hostRoom(g.state); }   // gra z tego telefonu zostaje nietknięta
  fixing = false; game.fresh = false; game.restart(setup); $('dlg_setup').close(); scene?.flyIn(); startRule();
};
const startRule = () => { ruleDue = false; const a = game.adventure.cards[0]; if (a.rule && game.state.chapter === 0) showCard({ no: game.adventure.name, name: a.name, text: a.rule, note: '', image: symbolURL({ adventure_4: 'foe', adventure_5: 'parcel', adventure_6: 'mask' }[game.adventure.id] || 'goal', INK), art: PATHS.card(a.id) });
};
$('btn_learn').onclick = $('btn_learn2').onclick = startLesson;
// zwykłe przyciski zamiast formularzy: podgląd pliku w aplikacjach blokuje formularze
document.querySelectorAll('[data-close]').forEach((b) => b.addEventListener('click', () => b.closest('dialog').close()));
document.querySelectorAll('dialog').forEach((d) => d.addEventListener('click', (e) => { if (e.target === d) d.close(); }));

// ---------- podpowiedzi na żywo ----------
const TIPS_KEY = 'deck12_tips';
let tipsOn = true, seen = new Set(), tipState = null, tipOpen = null, tipSince = 0;
try { const t = JSON.parse(storage.getItem(TIPS_KEY) || '{}'); tipsOn = t.on !== false; seen = new Set(t.seen || []); } catch { /* zaczynamy od nowa */ }
function saveTips() { try { storage.setItem(TIPS_KEY, JSON.stringify({ on: tipsOn, seen: [...seen] })); } catch { /* bez zapisu */ } }
const tipsLabel = () => { $('btn_tips').textContent = `Podpowiedzi: ${tipsOn ? 'włączone' : 'wyłączone'}`; };
function closeTip(read = Date.now() - tipSince > 2500) {      // szybko zamknięta zmianą na planszy pokaże się jeszcze raz
  if (tipOpen && tipOpen !== 'advice' && read) { seen.add(tipOpen); saveTips(); }
  tipOpen = null; $('tip').hidden = true; document.body.style.setProperty('--tip', '0px'); scene?.point(null);
  if (!coach) document.querySelectorAll('.marked').forEach((x) => x.classList.remove('marked'));
}
function openTip(id, { text, room = null, mark = null }) {
  closeTip(true); tipOpen = id; tipSince = Date.now(); tipState = game.state;
  $('tip_text').textContent = text; $('tip').hidden = false; document.body.style.setProperty('--tip', `${$('tip').offsetHeight + 8}px`);
  if (mark) document.querySelector(mark)?.classList.add('marked');
  scene?.point(room);
}
function drawTips(s) {
  const off = !tipsOn || !!coach || fixing || !!playing || game.fresh || !game.myTurn;   // fresh: czeka okno Nowa gra
  $('btn_hint').hidden = off || !!game.result; if (off) return closeTip(false);
  if (tipOpen && tipState === s) return;
  tipState = s; const t = !game.result && nextTip(game, seen); if (t) openTip(t.id, t);
}
$('btn_hint').onclick = () => { if (!playing) openTip('advice', advise(game)); };
$('tip_ok').onclick = () => closeTip(true);
$('btn_tips').onclick = () => { tipsOn = !tipsOn; if (tipsOn) seen.clear(); tipState = null; saveTips(); tipsLabel(); render(game.state, false); };

// ---------- samouczek ----------
let resultBefore = null;
let coach = null;                 // numer kroku + 1 albo null
const coachAllow = () => LESSON[coach - 1].allow || '';
const allowed = (what) => !playing && coachAllow() === what;
function nudge() { const c = $('coach'); c.classList.remove('nudge'); void c.offsetWidth; c.classList.add('nudge'); }
function startLesson() {
  document.querySelectorAll('dialog[open]').forEach((d) => d.close());
  fixing = false; resultBefore = game.result; lastResult = null; coach = 1; drawCoach(); game.beginPractice(practiceState()); scene?.home();
}
function drawCoach() {
  document.querySelectorAll('.marked').forEach((x) => x.classList.remove('marked'));
  $('coach').hidden = !coach; document.body.classList.toggle('coaching', !!coach);
  if (!coach) return fit();
  const l = LESSON[coach - 1], last = coach === LESSON.length;
  $('coach_text').textContent = l.text; $('coach_no').textContent = `Samouczek ${coach} z ${LESSON.length}`;
  $('coach_next').hidden = !!l.until; $('coach_next').textContent = last ? 'Koniec' : 'Dalej'; $('coach_skip').hidden = last;
  if (l.mark) document.querySelector(l.mark)?.classList.add('marked');
  fit();
}
function endLesson() { coach = null; ['start', 'move', 'fight', 'help', 'threat'].forEach((x) => seen.add(x)); saveTips(); drawCoach(); lastResult = resultBefore; game.endPractice(); scene?.home(); if (game.fresh) openSetup(); }
$('coach_next').onclick = () => { if (coach === LESSON.length) endLesson(); else { coach++; drawCoach(); } };
$('coach_skip').onclick = endLesson;
function coachProgress() { if (coach && LESSON[coach - 1].until?.(game.state)) coach++; drawCoach(); }

// ---------- karta rundy odgrywana na planszy symbol po symbolu ----------
let playing = 0, playId = 0;
const FRAME_SOUND = { cloud: 'spawn', moon: 'spawn', advance: 'advance', tea: 'token', book: 'token', item: 'reward', reward: 'token', advance_cloud: 'advance', hatch_entry: 'spawn', hatch_spawn: 'spawn', hatch_trap: 'reward', advance_heart: 'advance', advance_mind: 'advance', advance_cannon: 'advance', cannon: 'spawn', boom: 'goal', courier: 'support', ambush: 'spawn', delivery: 'token', boss: 'spawn', boss_move: 'advance', recruit: 'spawn' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
async function playFrames(s, frames, view, finish) {
  const id = ++playId; playing = id; $('btn_hint').hidden = true;
  for (const f of frames) {
    say(f.text || `${icon(f.symbol).name}: bez zmian.`); play(FRAME_SOUND[f.symbol.split('*')[0]]);
    if (f.reached.length) { setTimeout(() => { if (playId === id) { play('goal'); try { navigator.vibrate?.(120); } catch { /* brak wibracji */ } } }, 380); }
    scene.sync({ ...s, ...f.board }, { ...view, reached: f.reached });
    await wait(f.reached.length ? 1150 : 800);
    if (playId !== id) return;      // gracz zrobił już coś innego: pomijamy resztę
  }
  playing = 0; finish();
}

// ---------- odświeżanie ekranu ----------
const STEP_NAMES = { A: () => 'Karta', B: () => `Ruchy: ${game.state.moves_left}`, C: () => `Siła: ${game.strength.total}` };
const ENDINGS = {
  win: ['Cel osiągnięty!', 'Drużyna wygrywa tę przygodę.', 'up'],
  lose_boom: ['Bum!', 'Nikt nie naprawił armaty na czas. Spróbujcie jeszcze raz!', 'cannon'],
  lose: ['Tym razem górą wrogowie', 'Tor zagrożenia dotarł do progu. Spróbujcie jeszcze raz!', 'warn'],
};
let lastResult = game.result, lastState = null;
function render(s, animate = true) {
  if (s !== lastState) { chosen = null; if (lastState && (lastState.active !== s.active || s.step === 'A')) escort = true; lastState = s; }     // nowy stan: wracamy do wyboru domyślnego
  document.body.classList.toggle('companion', game.companion); if (!game.companion) fixing = false;
  $('btn_fix').setAttribute('aria-pressed', fixing); marker.tabIndex = game.companion ? 0 : -1;
  renderTrack('track_progress', s); renderTrack('track_threat', s); placeMarker(s.threat_marker);
  $('track_threat').classList.toggle('hit', s.track_threat >= s.threat_marker - 2);

  const callable = game.callable();
  [...$('slots').children].forEach((b, i) => {
    const x = s.slots[i], n = x.upgrades.filter(Boolean).length;
    b.hidden = !x.in_play; b.setAttribute('aria-pressed', i === s.active); b.classList.toggle('call', callable.includes(i));
    b.innerHTML = `${shape(pawn(i))}<span>${x.rings}${callable.includes(i) ? ' <small>wezwij</small>' : n ? ` <small>+${n}</small>` : ''}${game.net && room.who(i) ? `<small class="name"></small>` : ''}</span>`;
    const tagName = b.querySelector('.name'); if (tagName) tagName.textContent = room.who(i);
    b.setAttribute('aria-label', `${pawn(i).name}, tornada ${x.rings}, ulepszenia ${n}${callable.includes(i) ? ', wezwij wsparcie' : ''}`);
  });
  $('slots').style.gridTemplateColumns = `repeat(${s.slots.filter((x) => x.in_play).length}, 1fr)`;

  [...$('step_pills').children].forEach((p, i) => p.classList.toggle('on', 'ABC'[i] === s.step && !game.result));
  $('step_name').textContent = game.result ? 'Koniec gry' : STEP_NAMES[s.step]();
  const c = game.chapter_counter;
  $('chapter_name').textContent = D.chapter_names[c.index];
  $('chapter_pips').innerHTML = Array.from({ length: c.per }, (_, i) => `<i${i < c.card ? ' class="on"' : ''}></i>`).join('');
  $('chapter_pips').setAttribute('aria-label', `Karty w rozdziale: ${c.card} z ${c.per}`);
  $('btn_main').textContent = mainAction()[0]; $('btn_undo').disabled = !game.canUndo;
  const view = { layout: game.layout, armored: game.has('armored') }, frames = animate ? game.frames : [];
  const finish = () => {
    say([...s.log, hint()].filter(Boolean).join(' '));
    scene?.sync(s, { ...view, reachable: fixing ? [] : game.reachable(), callable, picked: picked() }, animate);
    drawAbilities(); ending(s); if (coach) coachProgress(); drawTips(s); roomTurn(s);
  };
  playId++; playing = 0; game.frames = []; $('abilities').replaceChildren(); if (s !== tipState) closeTip();
  const tag = game.tag; game.tag = null;
  if (scene && frames.length) return playFrames(s, frames, { ...view, reachable: [], callable: [] }, finish);
  if (animate && tag && tag !== 'start' && tag !== 'card') play(tag);
  if (tag === 'clear' && game.history.length) {                 // wirują pionki stojące w oczyszczonym pokoju
    const before = game.history[game.history.length - 1]; if (before) { const r = before.slots[before.active].room; scene?.whirl(before.slots.flatMap((x, i) => (x.in_play && x.room === r ? [i] : []))); }
    if (s.offers.length || s.slots.some((x, i) => before && x.rings > before.slots[i].rings)) setTimeout(() => play('reward'), 450);
  }
  finish();
}
function ending(s) {
  const res = game.result;
  if (res && res !== lastResult) {
    play(res === 'win' ? 'win' : 'lose'); const [name, text, symbol] = ENDINGS[res]; showCard({ no: game.adventure.name, name, text, note: `Postęp ${s.track_progress} z ${game.adventure.goal}, zagrożenie ${s.track_threat} z ${s.threat_marker}.`, image: symbolURL(symbol, INK), art: PATHS.card(res === 'win' ? 'end_win' : res === 'lose_boom' ? 'adventure_4_b' : 'end_lose') });
  }
  lastResult = res;
}

let scene = null;
try { scene = new BoardScene($('view'), { onPick, onHold: (hit) => pointAt(hit) }); } catch (e) { console.error(e); $('fatal').hidden = false; }
if (scene) { let off = location.hash === '#test'; try { off ||= storage.getItem(FLY_KEY) === '0'; } catch { /* zostaje włączony */ } if (off) scene.flying = false; }
game.onChange((s) => render(s));
render(game.state, false);
const fit = () => { document.body.style.setProperty('--foot', `${$('bottom').offsetHeight}px`); document.body.style.setProperty('--head', `${$('top').offsetHeight}px`);
  // w samouczku plansza przesuwa się nad okienko z podpowiedzią
  const extra = coach && innerHeight > innerWidth ? $('coach').offsetHeight + 14 : 0;
  if (scene) scene.deckOnly = extra > 0;
  scene?.resize({ top: $('top').offsetHeight, bottom: $('bottom').offsetHeight + extra }); };
addEventListener('resize', fit); new ResizeObserver(fit).observe($('bottom')); new ResizeObserver(fit).observe($('top')); fit();

// ---------- gra na kilku telefonach ----------
const turnSeat = () => game.waitsFor(game.state);
const turnName = () => room?.who(turnSeat()) || pawn(turnSeat()).name;
const waitText = () => (!room?.mine.length ? 'Wybierz postać, żeby grać: dotknij kodu pokoju.' : game.state.offers.length ? `${turnName()} wybiera kartę potencjału.` : `Teraz gra: ${turnName()}. Możesz oglądać planszę i podpowiadać.`);
let seatKey = '';
const toast = (t) => { say(t); setTimeout(() => { if ($('status').textContent === t) render(game.state, false); }, 3500); };
room = new Room(storage, {
  state(state, extra) {
    const was = game.state, chapter = was.chapter; fixing = false;
    if ($('dlg_pick').open) $('dlg_pick').close(); if ($('dlg_foe')?.open) $('dlg_foe').close();
    if (!game.receive(state, extra)) return roomGone('Ten pokój używa innej wersji gry. Odświeżcie stronę na wszystkich telefonach.');
    // ktoś odkrył kartę przygody: nową zasadę musi przeczytać każdy
    const c = state.chapter > chapter && state.adventure === was.adventure && game.adventure.cards[state.chapter];
    if (extra.tag === 'start') startRule();
    if (c?.rule) showCard({ no: `${D.chapter_names[state.chapter]} się zaczyna`, name: c.name, text: c.rule, note: '', image: symbolURL('goal', INK), art: PATHS.card(c.id) });
  },
  seats() { const k = JSON.stringify(room.seats); if (k === seatKey) return drawRoomPill(); seatKey = k; if (!playing) render(game.state, false); if ($('dlg_room').open) renderRoom(); },
  status() { drawRoomPill(); if ($('dlg_room').open) renderRoom(); },
  gone() { roomGone('Tego pokoju już nie ma. Wracasz do gry na tym telefonie.'); },
  talk(m) { if (m.kind === 'say' && PHRASES[m.x]) { showSay(m.seat, m.name, m.x); play('say'); } if (m.kind === 'point') { showPoint(m.seat, m.name, m.x); play('point'); } },
  clash() { toast('Ktoś był szybszy, więc pokazuję aktualny stan gry.'); },
});
const net = { may: (who) => (who === 'any' ? room.mine.length > 0 : room.may(who)), denied: () => toast(waitText()), send: (state, extra) => room.send(state, extra) };
function roomGone(text) { if ($('dlg_say').open) $('dlg_say').close(); room.leave(); game.leaveRoom(); if ($('dlg_room').open) $('dlg_room').close(); toast(text); if (game.fresh) openSetup(); }
function drawRoomPill() {
  const b = $('btn_room'); b.hidden = !game.net; if (!game.net) return;
  const mine = game.myTurn && room.mine.includes(turnSeat()) && !game.result;
  b.className = !room.online ? 'lost' : mine ? 'mine' : ''; b.textContent = !room.online ? 'Brak połączenia…' : !room.mine.length ? `${room.code}: wybierz postać` : mine ? `${room.code}: twoja tura` : room.code;
}
function roomTurn(s) {
  drawRoomPill(); $('btn_say').hidden = $('btn_point').hidden = !game.net || !room.mine.length || !!coach; if ($('btn_point').hidden) setAim(false); if (!game.net) clearBubbles(); keepAwake(!!game.net); if (!game.net) { if (turnKey) turnOver(); turnKey = ''; return; }
  room.eager = notifyOn();
  const key = `${turnSeat()}|${s.offers.length}|${s.step === 'A'}`, mine = room.mine.includes(turnSeat());
  if (turnKey && key !== turnKey && mine && !wasMine && !game.result) {
    turnSignal(`Twoja tura, ${room.name || 'graczu'}!`, s.offers.length ? 'Wybierz kartę potencjału.' : `${pawn(turnSeat()).name}: ${s.step === 'A' ? 'odkryj kartę rundy' : 'grasz dalej'}.`); say(`Twoja tura, ${room.name || 'graczu'}! ${$('status').textContent}`); }
  if (!mine || game.result) turnOver();
  turnKey = key; wasMine = mine;
}
// ---------- szybkie dymki ----------
const showSay = (seat, name, x) => bubble($('talk'), () => scene?.above(seat), { key: `s${seat}`, name, text: PHRASES[x], color: pawn(seat).line });
const talkSeat = () => (room.mine.includes(turnSeat()) ? turnSeat() : room.mine[0]);      // mówi postać, która ma turę, albo pierwsza z twoich
let saidAt = 0;
async function sayIt(x) {
  $('dlg_say').close(); const seat = talkSeat(); if (seat === undefined || Date.now() - saidAt < 1200) return; saidAt = Date.now();
  showSay(seat, room.name, x); play('say');
  const ok = await room.talk(seat, 'say', x).catch(() => null);
  if (!ok) toast(ok === false ? 'Dymki potrzebują nowej wersji serwera (plik poklad12-serwer.js).' : 'Dymek nie doszedł. Sprawdź internet i spróbuj ponownie.');
}
$('say_list').replaceChildren(...GROUPS.flatMap(([title, list]) => {
  const h = document.createElement('h3'); h.textContent = title;
  return [h, ...list.map((x) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = PHRASES[x]; b.onclick = () => sayIt(x); return b; })];
}));
// ---------- wskazywanie pokoju ----------
const AIM_TEXT = 'Dotknij pokoju, który chcesz pokazać drużynie.';
function setAim(on) { aiming = on; $('btn_point').setAttribute('aria-pressed', on); }
function showPoint(seat, name, id) {
  if (!D.deck_rooms.some((r) => r.id === id)) return;
  bubble($('talk'), () => scene?.aboveRoom(id), { key: `p${seat}`, name, text: `Tutaj! (${id})`, color: pawn(seat).line }); scene?.beacon(seat, id, pawn(seat).accent, 5000);
}
let pointedAt = 0;
function pointAt(hit) {
  const id = roomOf(hit); if (!game.net || !room.mine.length || !id) return false;
  if (aiming) { setAim(false); render(game.state, false); } if (Date.now() - pointedAt < 1200) return true; pointedAt = Date.now();
  const seat = talkSeat(); showPoint(seat, room.name, id); play('point'); try { navigator.vibrate?.(30); } catch { /* brak wibracji */ }
  room.talk(seat, 'point', id).catch(() => null).then((ok) => { if (!ok) toast(ok === false ? 'Wskazywanie potrzebuje nowej wersji serwera (plik poklad12-serwer.js).' : 'Wskazanie nie doszło. Sprawdź internet i spróbuj ponownie.'); });
  return true;
}
$('btn_point').onclick = () => { setAim(!aiming); if (aiming) say(AIM_TEXT); else render(game.state, false); };
$('btn_say').onclick = () => $('dlg_say').showModal();
function renderRoom() {
  const on = !!game.net; $('room_out').hidden = on; $('room_in').hidden = !on; $('room_close').textContent = on ? (room.mine.length ? 'Gramy' : 'Tylko oglądam') : 'Zamknij'; $('room_close').className = on ? 'main' : '';
  $('room_info').textContent = !on ? 'Każdy gra swoją postacią na własnym telefonie, także na odległość.' : room.online ? 'Pokój gotowy. Podaj innym ten kod:' : 'Brak połączenia z internetem. Próbuję ponownie…';
  if (!on) return; $('room_big').textContent = room.code;
  $('room_seats').replaceChildren(...D.slot_profiles.flatMap((p, i) => {
    if (!game.state.slots[i].in_play) return [];
    const x = room.seats[i], b = rowButton({ title: p.name, text: x ? (x.me ? 'grasz ty (dotknij, by zwolnić)' : `gra: ${x.name}`) : 'wolna', profile: p }); b.classList.toggle('mine', !!x?.me);
    b.onclick = () => takeSeat(i); return [b];
  }));
}
async function takeSeat(i) {
  const x = room.seats[i]; room.setName($('room_name').value);
  if (!room.name) { $('room_info').textContent = 'Najpierw wpisz swoje imię.'; return $('room_name').focus(); }
  if (x && !x.me) {                 // np. komuś padł telefon
    const a = await pick(`${pawn(i).name}: gra ${x.name}`, 'Przejąć tę postać? Zrób to tylko za zgodą tej osoby.', [{ value: 'yes', title: 'Przejmij postać', symbol: 'arrows', color: INK }], 'Zostaw'); if (!a) return;
  }
  try { if (!await room.seat(i, !x?.me, !!x && !x.me)) $('room_info').textContent = 'Ktoś właśnie wziął tę postać.'; } catch { $('room_info').textContent = 'Nie udało się. Sprawdź internet i spróbuj ponownie.'; }
}
function openRoom() { for (const d of ['dlg_menu', 'dlg_setup']) if ($(d).open) $(d).close(); $('room_name').value = room.name; renderRoom(); if (!$('dlg_room').open) $('dlg_room').showModal(); }
async function hostRoom(start) {
  hosting = false; openRoom(); $('room_info').textContent = 'Zakładam pokój…'; $('btn_host').disabled = true;
  try { await room.create(start); ruleDue = true; game.enterRoom(net, start); renderRoom(); } catch { $('room_info').textContent = 'Nie udało się założyć pokoju. Sprawdź internet i spróbuj ponownie.'; }
  $('btn_host').disabled = false;
}
async function joinRoom(code) {
  code = code.trim().toUpperCase(); if (!/^[A-Z]{5}$/.test(code)) { $('room_info').textContent = 'Kod ma 5 liter, np. KARTA.'; return; }
  $('room_info').textContent = 'Szukam pokoju…';
  try { const state = await room.join(code); if (!state) { $('room_info').textContent = `Nie ma pokoju ${code}. Sprawdź litery.`; return false; } ruleDue = state.chapter === 0 && !state.started; game.enterRoom(net, state); renderRoom(); return true; }
  catch { $('room_info').textContent = 'Brak połączenia. Spróbuj ponownie.'; }
}
$('dlg_room').addEventListener('close', () => { if (ruleDue && game.net) { scene?.flyIn(); startRule(); } });
$('btn_phones').onclick = $('btn_phones2').onclick = $('btn_room').onclick = openRoom;
$('btn_host').onclick = () => { room.setName($('room_name').value); if (!room.name) { $('room_info').textContent = 'Najpierw wpisz swoje imię.'; return $('room_name').focus(); } hosting = true; $('dlg_room').close(); openSetup(); };
$('dlg_setup').addEventListener('close', () => setTimeout(() => { if (!$('dlg_setup').open) hosting = false; }, 50));
$('btn_join').onclick = () => { room.setName($('room_name').value); joinRoom($('room_code').value); };
$('room_code').onkeydown = $('room_name').onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); if (e.target.id === 'room_code') $('btn_join').click(); else e.target.blur(); } };
$('room_name').onchange = () => { room.setName($('room_name').value); if (game.net && room.name) room.mine.forEach((i) => room.seat(i, true).catch(() => {})); };
$('btn_leave').onclick = async () => {
  if (!await pick('Wyjść z pokoju?', 'Możesz wrócić tym samym kodem. Twoje postacie będą wolne.', [{ value: 'yes', title: 'Wychodzę', symbol: 'back', color: INK }], 'Zostaję')) return;
  await Promise.all(room.mine.map((i) => room.seat(i, false).catch(() => {}))); room.leave(); game.leaveRoom(); $('dlg_room').close(); if (game.fresh) openSetup();
};
const roomLink = () => `${location.origin}${location.pathname}?pokoj=${room.code}`;
$('btn_invite').onclick = async () => {
  const text = `Dołącz do gry, kod pokoju: ${room.code}`;
  try { if (navigator.share) return await navigator.share({ title: 'Pokład 12', text, url: roomLink() }); await navigator.clipboard.writeText(`${text}\n${roomLink()}`); $('room_info').textContent = 'Zaproszenie skopiowane. Wklej je w wiadomości.'; }
  catch (e) { if (e?.name !== 'AbortError') $('room_info').textContent = `Wyślij ten adres: ${roomLink()}`; }
};
// wejście z zaproszenia albo powrót do pokoju po zamknięciu gry
const invited = (new URLSearchParams(location.search).get('pokoj') || '').toUpperCase();
if (invited) history.replaceState(null, '', location.pathname + location.hash);
if (room.available && (invited || room.last)) {
  const code = invited || room.last; openRoom(); $('room_code').value = code;
  joinRoom(code).then((ok) => { if (ok && room.mine.length) $('dlg_room').close(); if (ok === false && !invited) { room.keep('deck12_room', null); $('dlg_room').close(); if (game.fresh) openSetup(); } });
} else if (game.fresh) openSetup();

if (location.protocol === 'https:' && document.querySelector('link[rel=manifest]')) navigator.serviceWorker?.register('sw.js').catch(() => {});
window.__proto = { game, get scene() { return scene; }, get playing() { return playing; } }; // do podglądu w konsoli
// obrazki kart wczytane zawczasu, żeby nie migały przy odkrywaniu
setTimeout(() => ALL_ASSETS.filter((x) => /^(cards|upgrades)/.test(x)).forEach((x) => loadImage(x)), 1500);
