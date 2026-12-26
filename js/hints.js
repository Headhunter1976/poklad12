// Podpowiedzi na żywo: krótkie wyjaśnienia „pierwszy raz” i rada „Co teraz?”.
// Rady nigdy nie zdradzają siły zakrytych wrogów: liczą tylko to, co widać na planszy.
import * as D from '../data/game-data.js';
import { words } from './state.js';

const openFoes = (g) => g.strength.foes.filter((e) => e.open && !e.boss);
// id: zapamiętywane po pokazaniu. when: kiedy pasuje. Kolejność = ważność.
export const TIPS = [
  { id: 'potential', when: (g, s) => s.offers.length > 0, text: 'Próg na torze postępu! Każdy pionek wybiera kartę potencjału, która działa do końca gry. Naciśnij ciemny przycisk na dole.' },
  { id: 'reveal', when: (g) => g.toReveal.length > 0, text: 'Pionek stoi obok zakrytego wroga. Odwróć jego żeton na stole i wskaż w aplikacji, co jest na drugiej stronie.' },
  { id: 'start', when: (g, s) => s.step === 'A', text: 'Każda tura ma 3 kroki: A karta, B ruch, C oczyszczanie. Zacznij od ciemnego przycisku na dole: odkrywa kartę rundy.' },
  { id: 'move', when: (g, s) => s.step === 'B', text: 'Krok B, ruch. Dotknij podświetlonego pokoju. Masz tyle ruchów, ile tornad. Wróg w pokoju zatrzymuje ruch.' },
  { id: 'armored', when: (g, s) => s.enemies.some((e) => g.armored(e)), text: 'Wróg z szarą obwódką ma pancerz. Zwykła siła go nie pokona. Złapią go dopiero klapy, gdy staną się pułapkami.' },
  { id: 'courier', when: (g, s) => !!s.courier, text: 'Pilnujcie paczki. Pionek z jej pokoju może ją nieść ze sobą. Każdy wróg, który do niej dojdzie, podnosi zagrożenie.' },
  { id: 'boss', when: (g, s) => !!s.boss?.mask, text: 'Szef w masce co turę idzie dookoła statku i odpycha pionki. Na razie nie da się go pokonać, więc schodźcie mu z drogi.' },
  { id: 'mask', when: (g, s) => !!s.boss && !s.boss.mask, text: 'Szef stracił maskę! Teraz można go pokonać. Potrzeba siły 12, więc zbierzcie się razem w jego pokoju.' },
  { id: 'repair', when: (g, s) => !!s.cannon && !s.cannon.fixed && g.has('repair'), text: 'Armatę można już naprawić. Niech ktoś skończy turę w sekcji 3, zanim wyjdzie karta D. Inaczej przegracie!' },
  { id: 'cannon', when: (g, s) => !!s.cannon && !s.cannon.fixed, text: 'W sekcji 3 stoi zepsuta armata. Naprawicie ją dopiero po karcie C, ale warto już trzymać kogoś blisko.' },
  { id: 'trap', when: (g, s) => s.hatches?.kind === 'trap', text: 'Klapy w sekcjach 1 i 12 to teraz pułapki. Kto skończy tam turę, więzi wrogów o sile 5 i zdobywa postęp.' },
  { id: 'hatch', when: (g, s) => s.hatches?.kind === 'entry' && s.hatches.rooms.length > 0, text: 'Klapy w podłodze są otwarte i mogą nimi wchodzić wrogowie. Zamkniecie je, kończąc tam turę, ale dopiero po karcie C.' },
  { id: 'item', when: (g, s) => !!s.item && !s.item.holder, text: 'Na planszy leży zwój. Zbierzcie go w kroku C. Jeśli na koniec tury stanie przy nim wróg, zwój przepada.' },
  { id: 'fight', when: (g, s) => s.step === 'C' && !g.busy && openFoes(g).length > 0, text: 'Krok C. Liczba na tarczy to siła wroga. Pokonujecie go, gdy wasza wspólna siła jest równa lub większa.' },
  { id: 'help', when: (g, s) => s.step === 'C' && !g.busy && openFoes(g).length > 0 && g.callable().length > 0, text: 'Żółty przycisk „wezwij” to pomoc kolegi z sąsiedniego pokoju. Przyjdzie do ciebie i dołoży swoją siłę.' },
  { id: 'token', when: (g, s) => s.step === 'C' && !g.busy && g.strength.mastery > 0, text: 'W tym pokoju leży żeton mistrzostwa. Zbierzesz go na koniec tury: to darmowe pole postępu.' },
  { id: 'ability', when: (g) => !g.busy && g.abilities().length > 0, text: 'Żółty przycisk przy planszy to zdolność z twojej karty. Możesz jej użyć raz na turę.' },
  { id: 'threat', when: (g, s) => s.step === 'A' && g.threats.length > 0, text: 'Świecące czerwone pole ostrzega: wróg jest o krok od celu. Gdy tam wejdzie, zagrożenie wzrośnie o 1.' },
  { id: 'hurt', when: (g, s) => s.track_threat > 0, text: 'Zagrożenie wzrosło. Gdy czerwony pasek dojdzie do czarnego znacznika, przegrywacie. Pilnujcie wrogów przy flagach.' },
  { id: 'chapter', when: (g, s) => s.step === 'A' && g.nextCard.story, text: 'Skończyły się karty rundy, więc teraz wyjdzie karta przygody. Przeczytajcie ją dokładnie, bo często dodaje nową zasadę.' },
  { id: 'fix', when: (g) => g.companion && g.history.length > 8, text: 'Na stole jest inaczej niż w telefonie? Dotknij ołówka na górze i popraw planszę. Tory poprawisz plusem i minusem.' },
  { id: 'undo', when: (g) => g.history.length > 12, text: 'Pomyłka? „Cofnij” wraca o jeden krok i możesz go nacisnąć wiele razy.' },
];
export const nextTip = (g, seen) => TIPS.find((t) => !seen.has(t.id) && t.when(g, g.state));

const CHANCE = { 0: 0, 1: 0, 2: 0.2, 3: 0.5, 4: 0.8 };      // szansa, że zakryty wróg ma siłę nie większą niż wasza
const chance = (n) => (n >= 5 ? 1 : CHANCE[n] ?? 0);
const foesWord = (n) => `${n} ${words.plural(n, 'wroga', 'wrogów', 'wrogów')}`;
const pawnName = (i) => D.slot_profiles[i].name.toLowerCase();

// Dokąd nieść paczkę: do pokoju z komiksem przed kartą C, a po karcie D do dowolnego wejścia.
function parcelGoals(g) {
  if (!g.state.courier) return [];
  if (g.has('courier_exit')) return g.layout.entries.map((e) => e.room);
  return g.state.chapter < 2 ? [D.courier.target] : [];
}
function rate(g, r, steps, near) {
  const s = g.state, helpers = g.helpersFor(r), alone = g.preview(r), all = g.preview(r, helpers), power = all.total;
  const beat = g.bestOf(all.beatable, power), hot = new Set(g.threats.map((e) => e.id)), hidden = alone.foes.filter((e) => !e.open);
  const urgent = beat.filter((id) => hot.has(id)).length, scared = hidden.filter((e) => hot.has(e.id)).length;
  let score = 10 * beat.length + 7 * urgent + 8 * alone.mastery + 9 * alone.item + 10 * alone.trapped.length + (alone.closes ? 6 : 0) + (alone.steal ? 12 : 0) + (alone.cannon === 'repair' ? 40 : alone.cannon === 'fire' && s.enemies.length ? 9 : 0);
  if (hidden.length) score += chance(power) * (10 + 7 * Math.min(1, scared));
  if (beat.includes('boss')) score += 25;
  score -= steps * 0.2 + near(r) * 1.4;
  const to = parcelGoals(g), carry = s.courier?.room === g.me.room, far = (x) => Math.min(...to.map((t) => g.distanceTo(x, t)));
  const closer = carry && to.length ? far(g.me.room) - far(r) : 0;
  if (closer) score += closer * 7;
  if (carry && r !== g.me.room) score -= alone.foes.length * 9;             // paczka nie powinna trafić między wrogów
  if (s.courier && !carry && to.length) score -= g.distanceTo(r, s.courier.room) * 1.5;
  const help = beat.length > g.bestOf(alone.beatable, alone.total).length && helpers.length;
  const why = alone.cannon === 'repair' ? 'naprawisz tam armatę, a to pilne'
    : alone.trapped.length ? 'pułapka uwięzi wroga w pancerzu'
    : alone.cannon === 'fire' && s.enemies.length && !beat.length ? 'oddasz stamtąd ostatni strzał z armaty'
    : beat.includes('boss') ? 'razem pokonacie szefa'
    : closer > 0 && !beat.length ? 'zaniesiesz paczkę bliżej celu'
    : beat.length ? `${help ? 'z pomocą kolegów pokonasz' : 'pokonasz'} tam ${foesWord(beat.length)}${urgent ? ', który jest o krok od celu' : ''}`.replace(/(\d+ wrogów), który jest/, '$1, a ktoś z nich jest')
    : alone.item ? 'leży tam zwój'
    : alone.mastery ? 'leży tam żeton mistrzostwa, czyli darmowy postęp'
    : hidden.length ? (scared ? 'zakryty wróg jest tam o krok od celu' : 'stoi tam zakryty wróg, którego odkryjesz')
    : alone.steal ? 'jest obok szefa i możesz spróbować zabrać mu maskę'
    : alone.closes ? 'zamkniesz tam klapę' : 'będziesz bliżej wrogów w następnej turze';
  return { r, score, why };
}

// Zwraca { text, room?, mark? }: treść rady, pokój do wskazania na planszy, przycisk do podświetlenia.
export function advise(g) {
  const s = g.state, main = '#btn_main';
  if (g.result) return { text: 'Gra skończona. Możecie zacząć nową ciemnym przyciskiem.', mark: main };
  if (s.offers.length) return { text: `${D.slot_profiles[s.offers[0]].name} wybiera kartę potencjału. Na początek dobre są te z dopiskiem „Dobra na początek”.`, mark: main };
  if (g.toReveal.length) return { text: `Odwróć na stole zakryty żeton wroga w sekcji ${g.toReveal[0].room}, a potem naciśnij ciemny przycisk i wskaż go.`, mark: main, room: g.toReveal[0].room };
  if (s.step === 'A') {
    const n = g.threats.length, t = g.threats[0];
    return { text: g.nextCard.story ? 'Odkryj kartę przygody i przeczytajcie ją razem.' : n ? `Odkryj kartę. Potem pamiętaj o sekcji ${t.room}: wróg jest tam o krok od celu.` : 'Odkryj kartę rundy. Zobaczysz na planszy, co zrobią wrogowie.', mark: main, room: n ? t.room : null };
  }
  const goals = g.threats.length ? g.threats : s.enemies;
  const near = (r) => (goals.length ? Math.min(9, ...goals.map((e) => g.distanceTo(r, e.room))) : 0);
  if (s.step === 'B' || s.glide === 1) {
    const ways = g.walks(), here = g.me.room;
    // przy dodatkowym ruchu po oczyszczeniu pokój już nic nie daje, liczy się tylko ustawienie
    const list = [...ways].map(([r, w]) => (s.glide ? { r, score: -near(r) * 1.4 - w.steps * 0.2, why: 'będziesz bliżej wrogów w następnej turze' } : rate(g, r, w.steps, near))).sort((a, b) => b.score - a.score), top = list[0];
    if (top.r === here) return { text: s.glide ? 'Zostań tutaj i zakończ turę.' : `Zostań w sekcji ${here} i naciśnij „Zakończ ruch”${top.why.startsWith('będziesz') ? ': stąd masz najlepszą pozycję.' : `: ${top.why}.`}`, mark: main };
    const w = ways.get(top.r);
    return { text: `Idź do sekcji ${top.r}${w.steps > 1 ? `, najpierw przez sekcję ${w.first}` : ''}: ${top.why}.`, room: top.r };
  }
  // krok C
  const st = g.strength, now = g.best().length, call = g.callable();
  const gain = (ids) => { const v = g.preview(g.me.room, ids); return g.bestOf(v.beatable, v.total).length; };
  if (call.length && !s.glide) {
    const guards = (i) => g.threats.some((e) => e.room === s.slots[i].room) ? 1 : 0;
    const best = call.map((i) => ({ i, n: gain([i]) })).sort((a, b) => b.n - a.n || guards(a.i) - guards(b.i))[0];
    if (best.n > now) return { text: `Wezwij ${pawnName(best.i)}: dotknij żółtego przycisku na dole. Razem pokonacie ${foesWord(best.n)}.`, mark: `#slots button:nth-child(${best.i + 1})`, room: s.slots[best.i].room };
    if (gain(call) > now) return { text: `Sam nie dasz rady, ale razem tak. Wezwij po kolei wszystkich z żółtym przyciskiem, zacznij od pionka ${call[0] + 1}.`, mark: `#slots button:nth-child(${call[0] + 1})` };
  }
  if (now) return { text: 'Macie dość siły. Naciśnij ciemny przycisk, a pokonani wrogowie dadzą wam postęp.', mark: main };
  if (st.trapped.length || st.mastery || st.item || st.cannon || st.closes || st.steal) return { text: 'Naciśnij ciemny przycisk: na koniec tury coś tu zyskacie.', mark: main };
  if (st.foes.some((e) => e.open)) return { text: `Za mało siły: macie ${st.total}. Zakończ turę, a następny gracz może tu przyjść i pomóc.`, mark: main };
  return { text: 'Tu nie ma już nic do zrobienia. Zakończ turę.', mark: main };
}
