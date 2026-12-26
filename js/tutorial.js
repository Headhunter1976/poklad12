// Samouczek: jedna prawdziwa tura na planszy ćwiczebnej. Twoja gra czeka w tym czasie nietknięta.
import { newState } from './state.js';

export function practiceState() {
  const s = newState({ mode: 'digital', players: [true, true, true, true] }, 7);
  s.enemies = [
    { id: 1, room: 3, aspect: 'heart', power: 4, open: false },
    { id: 2, room: 1, aspect: 'body', power: 3, open: false },
  ];
  s.next_id = 3; s.started = true; s.pile[s.pile.length - 1] = 'card_3'; // naprzód
  s.log = ['Plansza ćwiczebna.'];
  return s;
}

// until: krok kończy się sam, gdy gracz zrobi to, o co prosi tekst; bez until czeka na „Dalej”.
// allow: co wolno dotknąć: 'main', 'room:6', 'slot:2'
export const LESSON = [
  { text: 'Bronicie statku razem. Wrogowie idą złotymi ścieżkami do czerwonych pól z flagą.', mark: null },
  { text: 'Niebieski tor to wasz postęp. Czerwony to zagrożenie. Zapełnijcie postęp, zanim zagrożenie dojdzie do znacznika.', mark: '#top' },
  { text: 'Krok A: odkryj kartę rundy i patrz, co się stanie na planszy.', allow: 'main', mark: '#btn_main', until: (s) => s.step === 'B' },
  { text: 'Wróg stoi w sekcji 6. Masz 2 tornada, czyli 2 ruchy. Krok B: dotknij sekcji 6 na planszy.', allow: 'room:6', mark: '#view', until: (s) => s.step === 'C' },
  { text: 'Wróg ma siłę 4, a ty 2. Krok C: wezwij kolegę z sąsiedniego pokoju, dotknij żółtego przycisku.', allow: 'slot:2', mark: '#slots button:nth-child(3)', until: (s) => s.slots[2].room === 6 },
  { text: 'Razem macie siłę 4. To wystarczy! Pokonajcie wroga.', allow: 'main', mark: '#btn_main', until: (s) => s.track_progress > 0 },
  { text: 'Udało się: postęp +1. Uwaga na świecące pole z flagą: tam wróg jest o krok od celu. Teraz kolej następnego gracza.', mark: null },
];
