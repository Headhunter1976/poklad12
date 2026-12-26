// ============================================================
//  MODEL DANYCH - tu zmieniasz liczby, nazwy, kolory i układ.
//  Reszta kodu tylko czyta ten plik.
//  [PUDEŁKO]   = zgodne z instrukcją z pudełka
//  [ZAŁOŻENIE] = tego nie ma w instrukcji (trzeba zajrzeć na karty lub żetony)
// ============================================================

export const DATA_VERSION = 3;
export const CARDS_PER_CHAPTER = 6;                 // [PUDEŁKO] 6 kart rundy na rozdział

// ---------- POKŁAD ---------- [PUDEŁKO] siatka 3 kolumny x 4 rzędy, dziób u góry
//  poly   = narożniki [x, z] zgodnie z ruchem wskazówek zegara, od lewego górnego
//  start  = centralny pokój startowy
//  hatch  = klapa w podłodze [przesunięcie x, z], używana w przygodach 2 i 3
//  mastery = pokój, w którym pojawiają się żetony mistrzostwa: 'tea' (czajnik) albo 'book' (komiks)
const X = [-4.8, -1.6, 1.6, 4.8], Z = [-3.6, -0.3, 3, 6.3];
const box = (c, r) => [[X[c], Z[r - 1]], [X[c + 1], Z[r - 1]], [X[c + 1], Z[r]], [X[c], Z[r]]];
export const deck_rooms = [
  { id: 1,  name: 'Sekcja 1',  tone: '#c99b62', poly: [[-4.8, -6.1], [-1.6, -7.3], [-1.6, -3.6], [-4.8, -3.6]], center: [-3.2, -4.85], hatch: [-1.02, 0] },
  { id: 2,  name: 'Sekcja 2',  tone: '#d9cdb8', poly: [[-1.6, -7.3], [0, -8.2], [1.6, -7.3], [1.6, -3.6], [-1.6, -3.6]], center: [0, -5.35], mastery: 'tea' },
  { id: 3,  name: 'Sekcja 3',  tone: '#c4955c', poly: [[1.6, -7.3], [4.8, -6.1], [4.8, -3.6], [1.6, -3.6]], center: [3.2, -4.85] },
  { id: 4,  name: 'Sekcja 4',  tone: '#b98a55', poly: box(0, 1) },
  { id: 5,  name: 'Sekcja 5',  tone: '#dcbc8a', poly: box(1, 1), start: true },
  { id: 6,  name: 'Sekcja 6',  tone: '#c99b62', poly: box(2, 1) },
  { id: 7,  name: 'Sekcja 7',  tone: '#a9a9b4', poly: box(0, 2) },
  { id: 8,  name: 'Sekcja 8',  tone: '#dcbc8a', poly: box(1, 2), start: true },
  { id: 9,  name: 'Sekcja 9',  tone: '#a8ad98', poly: box(2, 2) },
  { id: 10, name: 'Sekcja 10', tone: '#a8ad98', poly: box(0, 3) },
  { id: 11, name: 'Sekcja 11', tone: '#b9ad9c', poly: box(1, 3), mastery: 'book' },
  { id: 12, name: 'Sekcja 12', tone: '#a9a9b4', poly: box(2, 3), hatch: [-1.02, 0] },
];
// Drzwi. [PUDEŁKO] Pełna ściana (brak pary na liście) jest między 2-5, 7-8 i 8-11.
export const deck_doors = [
  [1, 2], [2, 3], [1, 4], [3, 6], [4, 5], [5, 6], [4, 7], [5, 8], [6, 9], [8, 9], [7, 10], [9, 12], [10, 11], [11, 12],
].map((between) => ({ between, open: true }));

const adjacent = (a, b) => { const [p, q] = [a - 1, b - 1], dx = Math.abs(p % 3 - q % 3), dy = Math.abs(Math.floor(p / 3) - Math.floor(q / 3)); return dx + dy === 1; };
deck_rooms.forEach((r) => {
  r.center ||= [(r.poly[0][0] + r.poly[1][0]) / 2, (r.poly[0][1] + r.poly[2][1]) / 2];
  r.neighbors = deck_doors.filter((d) => d.open && d.between.includes(r.id)).map((d) => d.between.find((x) => x !== r.id)).sort((a, b) => a - b);
  r.walls = deck_rooms.filter((x) => adjacent(r.id, x.id)).map((x) => x.id);   // także przez ścianę (karta ulepszenia)
});

// ---------- STRONY PLANSZY: wejścia i złote ścieżki wrogów ----------
//  entries: edge = krawędź sekcji (0 góra, 1 prawa, 2 dół, 3 lewa), symbol 'cloud' | 'moon' | 'double'
//  path:    z której sekcji do której idzie wróg; 'goal' = dociera do celu
//  goals:   gdzie w sekcji leży pole celu [przesunięcie x, z]
const small = {                                     // [PUDEŁKO] strona na 2-3 graczy
  entries: [
    { id: 'entry_1', room: 3, edge: 1, symbol: 'cloud' },
    { id: 'entry_2', room: 4, edge: 3, symbol: 'moon' },
    { id: 'entry_3', room: 9, edge: 1, symbol: 'double' },
  ],
  path: { 3: 6, 6: 5, 5: 8, 8: 'goal', 7: 4, 4: 1, 1: 2, 2: 'goal', 9: 12, 12: 11, 11: 10, 10: 'goal' },
  goals: { 2: [0, -1.45], 8: [-1.22, 0], 10: [-1.22, 0] },
};
const large = {                                     // [PUDEŁKO] strona na 4 graczy
  entries: [
    { id: 'entry_1', room: 3, edge: 1, symbol: 'cloud' },
    { id: 'entry_2', room: 4, edge: 3, symbol: 'moon' },
    { id: 'entry_3', room: 11, edge: 2, symbol: 'cloud' },
    { id: 'entry_4', room: 12, edge: 1, symbol: 'moon' },
  ],
  path: { 3: 6, 6: 5, 5: 'goal', 4: 1, 1: 2, 2: 'goal', 11: 10, 10: 7, 7: 'goal', 12: 9, 9: 8, 8: 'goal' },
  goals: { 2: [0, -1.45], 5: [0, -1.22], 7: [-1.22, 0], 8: [-1.22, 0] },
};
export const layouts = { 2: small, 3: small, 4: large };   // [PUDEŁKO] ścieżki dla 2 i 3 graczy są takie same

// ---------- PRZYGODY ----------
//  goal = cel na torze postępu, threat_limit = pole przegranej
//  cards: karta A to przygotowanie; B i C odkrywa się zamiast karty rundy, co 6 kart
export const adventures = [
  {
    id: 'adventure_1', name: 'Przygoda 1',
    goal: 20, threat_limit: 9,                      // [PUDEŁKO]
    setup: ['cloud', 'moon'],                       // [PUDEŁKO] po 1 zakrytym wrogu na wejściach (podwójne: 2)
    // [PUDEŁKO] przedmiot przygody: pionek zbiera go w kroku C (postęp +1),
    // a wróg stojący w tym samym pokoju na koniec tury zabiera go (zagrożenie +1)
    item: { id: 'item_scroll', name: 'Zwój', symbol: 'scroll', room: 11, reward: { mastery: 'tea', count: 2 } },
    cards: [
      { id: 'adventure_1_a', name: 'Karta przygody A', symbols: [] },
      { id: 'adventure_1_b', name: 'Karta przygody B', symbols: ['cloud', 'moon', 'advance', 'item'],
        rule: 'Zwój zbieracie jak żeton mistrzostwa. Jeśli na koniec tury stoi przy nim wróg, zwój przepada, a zagrożenie rośnie o 1.' }, // [PUDEŁKO]
      { id: 'adventure_1_c', name: 'Karta przygody C', symbols: ['cloud', 'moon', 'reward'] },          // [PUDEŁKO]
    ],
  },
  // Znaczniki w cards: symbols = co się dzieje po odkryciu ('cloud*3' = po 3 na każde wejście),
  // rules = zasady włączone do końca gry: 'close_hatch', 'armored' (siła 5), 'trap', 'rush'
  {
    id: 'adventure_2', name: 'Przygoda 2',
    goal: 26, threat_limit: 9,                      // [PUDEŁKO]
    setup: ['cloud', 'moon'],
    cards: [                                        // [PUDEŁKO]
      { id: 'adventure_2_a', name: 'Karta przygody A', symbols: [] },
      { id: 'adventure_2_b', name: 'Karta przygody B', symbols: ['advance', 'hatch_entry'],
        rule: 'Otwarte klapy (sekcje 1 i 12) działają jak wejścia z księżycem.' },
      { id: 'adventure_2_c', name: 'Karta przygody C', symbols: ['hatch_spawn', 'advance_cloud'], rules: ['close_hatch'],
        rule: 'Pionek, który kończy turę w pokoju z otwartą klapą, zamyka ją na stałe.' },
      { id: 'adventure_2_d', name: 'Karta przygody D', symbols: ['hatch_spawn*3'] },
    ],
  },
  {
    id: 'adventure_3', name: 'Przygoda 3',
    goal: 30, threat_limit: 8,                      // [PUDEŁKO]
    setup: ['cloud', 'moon', 'advance_cloud'],
    cards: [                                        // [PUDEŁKO]
      { id: 'adventure_3_a', name: 'Karta przygody A', symbols: [] },
      { id: 'adventure_3_b', name: 'Karta przygody B', symbols: ['moon', 'advance', 'cloud', 'moon*2'], rules: ['armored'],
        rule: 'Wrogowie o sile 5 mają pancerz. Nie da się ich pokonać.' },
      { id: 'adventure_3_c', name: 'Karta przygody C', symbols: ['cloud*3', 'moon', 'hatch_trap'], rules: ['trap'],
        rule: 'Pionek, który kończy turę w pokoju z klapą, więzi tam wszystkich wrogów o sile 5. Każdy to 1 pole postępu.' },
      // [ZAŁOŻENIE] zakryci wrogowie idą szybciej jak reszta, bo ich siły jeszcze nie widać
      { id: 'adventure_3_d', name: 'Karta przygody D', symbols: ['cloud*2', 'moon*2'], rules: ['rush'],
        rule: 'Przy symbolu „naprzód” wrogowie idą o 2 kroki, a odkryci wrogowie o sile 5 o 1.' },
    ],
  },
  {
    id: 'adventure_4', name: 'Przygoda 4',
    goal: 36, threat_limit: 7,                      // [PUDEŁKO]
    setup: ['cloud', 'moon'],
    cards: [                                        // [PUDEŁKO]
      { id: 'adventure_4_a', name: 'Karta przygody A', symbols: [], rules: ['double_event'],
        rule: 'Karty rundy z chmurą i księżycem wprowadzają podwójną liczbę wrogów.' },
      // [ZAŁOŻENIE] kolor widać tylko na odkrytych żetonach, więc zakryte wtedy stoją
      { id: 'adventure_4_b', name: 'Karta przygody B', symbols: ['cloud*3', 'moon', 'advance_heart', 'cannon', 'advance_cannon'] },
      { id: 'adventure_4_c', name: 'Karta przygody C', symbols: ['cloud*2', 'moon*2', 'advance_mind'], rules: ['repair'],
        rule: 'Kto pierwszy zakończy turę przy armacie (sekcja 3), naprawia ją i strzela: z wybranej sekcji znikają wszyscy wrogowie, ale bez postępu. Jeśli nie zdążycie przed kartą D, przegrywacie!' },
      // [ZAŁOŻENIE] po karcie D można strzelać za każdym razem, gdy ktoś kończy turę przy armacie
      { id: 'adventure_4_d', name: 'Karta przygody D', symbols: ['advance', 'boom'], rules: ['refire'],
        rule: 'Naprawiona armata strzela, gdy ktoś kończy turę w jej pokoju.' },
    ],
  },
  {
    id: 'adventure_5', name: 'Przygoda 5',
    goal: 29, threat_limit: 7,                      // [PUDEŁKO]
    setup: ['cloud', 'moon', 'courier'],
    cards: [                                        // [PUDEŁKO]
      { id: 'adventure_5_a', name: 'Karta przygody A', symbols: [],
        rule: 'Chrońcie paczkę. Pionek z jej pokoju może zabierać ją ze sobą, gdy idzie. Każdy wróg, który znajdzie się w pokoju z paczką, od razu trafia na tor zagrożenia.' },
      { id: 'adventure_5_b', name: 'Karta przygody B', symbols: ['cloud', 'moon'],
        rule: 'Misja: zanieście paczkę do pokoju z komiksem (sekcja 11), zanim wyjdzie karta C.' },
      { id: 'adventure_5_c', name: 'Karta przygody C', symbols: ['ambush*6', 'delivery*3'] },
      { id: 'adventure_5_d', name: 'Karta przygody D', symbols: ['cloud', 'moon*2', 'advance'], rules: ['courier_exit'],
        rule: 'Zanieście paczkę do pokoju z wejściem (chmura lub księżyc). Tam bezpiecznie opuszcza statek.' },
    ],
  },
  {
    id: 'adventure_6', name: 'Przygoda 6',
    goal: 36, threat_limit: 11,                     // [PUDEŁKO]
    setup: ['cloud*2', 'moon*2', 'boss'],
    cards: [                                        // [PUDEŁKO]
      { id: 'adventure_6_a', name: 'Karta przygody A', symbols: [],
        rule: 'Szef w masce co turę idzie o 1 pokój dookoła statku. Wrogów ze swojego pokoju popycha o krok do przodu, a pionki do pokoju, z którego wyszedł. Nie da się go pokonać.' },
      { id: 'adventure_6_b', name: 'Karta przygody B', symbols: ['advance', 'cloud', 'moon*3'] },
      { id: 'adventure_6_c', name: 'Karta przygody C', symbols: ['recruit*8', 'cloud', 'moon'] },
      { id: 'adventure_6_d', name: 'Karta przygody D', symbols: ['cloud*2', 'moon*2', 'advance'], rules: ['steal_mask'],
        rule: 'Kto kończy turę w pokoju obok szefa, próbuje zabrać mu maskę (rzut żetonem). Szef bez maski nie odpycha pionków i można go pokonać: siła 12, typy Serce i Umysł.' },
      { id: 'adventure_6_e', name: 'Karta przygody E', symbols: ['recruit*4', 'cloud', 'moon', 'advance', 'cloud', 'moon'], rules: ['boss_fast'],
        rule: 'Jeśli szef jest jeszcze na statku, co turę idzie o 2 pokoje.' },
    ],
  },
];
export const ARMORED_POWER = 5;                     // [PUDEŁKO]
export const CANNON_ROOM = 3;                       // [PUDEŁKO]
export const courier = { start: 6, target: 11 };    // [PUDEŁKO] beczki, pokój z komiksem
// [PUDEŁKO] start przy kotwicy; loop = droga zgodnie z ruchem wskazówek zegara
export const boss = { start: 1, power: 12, aspects: ['heart', 'mind'], loop: [1, 2, 3, 6, 9, 12, 11, 10, 7, 4] };
// 'potential' = każdy pionek dostaje kartę potencjału, 'ring' = każdy dostaje tornado
// Progi na torze postępu zależą od liczby graczy. [PUDEŁKO] odczytane z obu stron planszy
//  Kolejność wpisów jest ważna dla zapisanych gier: nowe dopisuj na końcu.
const rewards_large = [
  { at: 4, type: 'potential' }, { at: 11, type: 'potential' }, { at: 14, type: 'ring' },
  { at: 21, type: 'potential' }, { at: 27, type: 'ring' },
];
const rewards_two = [
  { at: 4, type: 'potential' }, { at: 11, type: 'potential' }, { at: 7, type: 'ring' },
  { at: 17, type: 'potential' }, { at: 24, type: 'ring' },
];
export const track_rewards = { 2: rewards_two, 3: rewards_large, 4: rewards_large };
export const chapter_names = ['Rozdział A', 'Rozdział B', 'Rozdział C', 'Rozdział D', 'Rozdział E'];
export const track_progress = { min: 0, max: 36, start: 0 };  // [PUDEŁKO]
export const MASTERY_TOKENS = 16;                   // [PUDEŁKO] tyle żetonów mistrzostwa jest w pudełku
export const track_threat = { min: 0, max: 11, start: 0 };    // [PUDEŁKO]

// ---------- KARTY RUNDY ---------- [PUDEŁKO] 6 kart z tymi pięcioma symbolami
export const card_symbols = [
  { id: 'cloud',   name: 'Chmura',   text: 'nowi wrogowie na wejściach z chmurą',   symbol: 'cloud' },
  { id: 'moon',    name: 'Księżyc',  text: 'nowi wrogowie na wejściach z księżycem', symbol: 'moon' },
  { id: 'advance', name: 'Naprzód',  text: 'wszyscy wrogowie idą o 1 krok',         symbol: 'step' },
  { id: 'tea',     name: 'Czajnik',  text: 'żeton mistrzostwa w pokoju z czajnikiem', symbol: 'tea' },
  { id: 'book',    name: 'Komiks',   text: 'żeton mistrzostwa w pokoju z komiksem', symbol: 'book' },
];
// dodatkowe symbole, które występują tylko na kartach przygód
export const story_symbols = [
  { id: 'item',   name: 'Zwój',    text: 'zwój pojawia się w pokoju z komiksem', symbol: 'scroll' },
  { id: 'reward', name: 'Nagroda', text: 'jeśli macie zwój, 2 żetony mistrzostwa w pokoju z czajnikiem', symbol: 'tea' },
  { id: 'advance_cloud', name: 'Naprzód od chmur', text: 'krok robią tylko wrogowie na ścieżkach od chmury', symbol: 'step' },
  { id: 'hatch_entry', name: 'Klapy',       text: 'obie klapy w podłodze otwierają się', symbol: 'hatch' },
  { id: 'hatch_spawn', name: 'Wrogowie z klap', text: 'nowi wrogowie przy każdej otwartej klapie', symbol: 'hatch' },
  { id: 'hatch_trap',  name: 'Pułapki',     text: 'obie klapy stają się pułapkami', symbol: 'hatch' },
  { id: 'advance_heart',  name: 'Naprzód: Serce', text: 'krok robią tylko odkryci czerwoni wrogowie', symbol: 'heart' },
  { id: 'advance_mind',   name: 'Naprzód: Umysł', text: 'krok robią tylko odkryci fioletowi wrogowie', symbol: 'star' },
  { id: 'advance_cannon', name: 'Naprzód od armaty', text: 'krok robią wrogowie na ścieżce z armatą', symbol: 'step' },
  { id: 'cannon',   name: 'Armata',    text: 'w sekcji 3 stoi zepsuta armata', symbol: 'cannon' },
  { id: 'boom',     name: 'Armata',    text: 'jeśli nadal jest zepsuta, wybucha', symbol: 'cannon' },
  { id: 'courier',  name: 'Paczka',    text: 'paczka czeka w sekcji 6', symbol: 'parcel' },
  { id: 'ambush',   name: 'Zasadzka',  text: 'nowi wrogowie w pokojach obok paczki, po równo', symbol: 'parcel' },
  { id: 'delivery', name: 'Nagroda',   text: 'jeśli paczka jest w pokoju z komiksem, pojawiają się tam żetony mistrzostwa', symbol: 'medal' },
  { id: 'boss',     name: 'Szef',      text: 'szef staje w sekcji 1', symbol: 'mask' },
  { id: 'boss_move', name: 'Szef',     text: 'szef idzie dalej', symbol: 'mask' },
  { id: 'recruit',  name: 'Powrót wrogów', text: 'ostatnio pokonani wrogowie wracają z toru postępu do puli (progi zostają)', symbol: 'foe' },
];
// [PUDEŁKO] na każdej karcie jest jeden symbol, a „naprzód” występuje dwa razy
export const round_cards = [
  { id: 'card_1', name: 'Nowi wrogowie: chmura',  symbols: ['cloud'] },
  { id: 'card_2', name: 'Nowi wrogowie: księżyc', symbols: ['moon'] },
  { id: 'card_3', name: 'Wrogowie idą naprzód',   symbols: ['advance'] },
  { id: 'card_4', name: 'Wrogowie idą naprzód',   symbols: ['advance'] },
  { id: 'card_5', name: 'Chwila na herbatę',      symbols: ['tea'] },
  { id: 'card_6', name: 'Przerwa na komiks',      symbols: ['book'] },
];

// ---------- WROGOWIE ---------- [PUDEŁKO] 60 żetonów, siła 2-5, trzy rodzaje
export const enemy_aspects = [
  { id: 'body',  name: 'Ciało', symbol: 'body',  color: '#1f8f86' },
  { id: 'heart', name: 'Serce', symbol: 'heart', color: '#c73535' },
  { id: 'mind',  name: 'Umysł', symbol: 'star',  color: '#7d4596' },
];
export const enemy_powers = [2, 3, 4, 5];
export const enemy_copies = { 2: 4, 3: 6, 4: 6, 5: 4 };  // [PUDEŁKO] siła: ile żetonów w każdym z 3 kolorów (razem 60)

// ---------- STANOWISKA ----------
export const RINGS_START = 2;                       // [PUDEŁKO] siła i liczba ruchów na start
export const RINGS_MAX = 4;                         // [PUDEŁKO] 4 tornada na pionek
export const UPGRADE_SLOTS = 6;                     // [PUDEŁKO] 6 kart potencjału na pionek
//  accent = kolor pionka, line = ciemniejszy kolor obrysów; upgrade_set = jego 6 własnych kart
const slots = () => Array.from({ length: UPGRADE_SLOTS }, (_, i) => ({ id: `upgrade_${i + 1}`, item: null }));
export const slot_profiles = [
  { id: 'slot_1', name: 'Pionek 1', accent: '#d6402f', line: '#b5301f', shape: 'cone',   start_room: 5, rings: RINGS_START, upgrade_slots: slots(),
    upgrade_set: ['upg_range', 'upg_crowd', 'upg_heart', 'upg_duo', 'upg_body', 'upg_trail'] },
  { id: 'slot_2', name: 'Pionek 2', accent: '#2f6fd0', line: '#2459ac', shape: 'sphere', start_room: 8, rings: RINGS_START, upgrade_slots: slots(),
    upgrade_set: ['upg_body', 'upg_jet', 'upg_moves', 'upg_mind', 'upg_decoy', 'upg_pull'] },
  { id: 'slot_3', name: 'Pionek 3', accent: '#f08a1c', line: '#c96a08', shape: 'box',    start_room: 5, rings: RINGS_START, upgrade_slots: slots(),
    upgrade_set: ['upg_walls', 'upg_heart', 'upg_body', 'upg_hammer', 'upg_entry', 'upg_crowd'] },
  { id: 'slot_4', name: 'Pionek 4', accent: '#f7f8f6', line: '#6d7f86', shape: 'octa',   start_room: 8, rings: RINGS_START, upgrade_slots: slots(),
    upgrade_set: ['upg_freeze', 'upg_bird', 'upg_mind', 'upg_swap', 'upg_glide', 'upg_throw'] },
];

// ---------- KARTY POTENCJAŁU ---------- [PUDEŁKO] działanie wszystkich 24 kart; nazwy i teksty własne
//  Każdy pionek ma 6 kart (upgrade_set). Pierwsze trzy są polecane na pierwszą grę.
//  Stałe efekty:  body/heart/mind (siła, gdy jest wróg tego rodzaju), duo (Serce albo Ciało), crowd (2+ wrogów),
//                 entry (siła po zmianie pokoju), moves, walls, range, jet (wróg nie zatrzymuje), freeze, glide, throw
//  Zdolności (use): 'decoy', 'pull', 'hammer', 'bird' raz na turę przed ruchem albo po nim; 'trail' przed ruchem; 'swap' kiedykolwiek
export const STARTER_CARDS = 3;
export const upgrade_cards = [
  { id: 'upg_body',   name: 'Sposób na ciało',   text: '+2 siły w pokoju z wrogiem typu Ciało', symbol: 'body',  color: '#1f8f86', effect: { body: 2 } },
  { id: 'upg_heart',  name: 'Sposób na serce',   text: '+2 siły w pokoju z wrogiem typu Serce', symbol: 'heart', color: '#c73535', effect: { heart: 2 } },
  { id: 'upg_mind',   name: 'Sposób na umysł',   text: '+2 siły w pokoju z wrogiem typu Umysł', symbol: 'star',  color: '#7d4596', effect: { mind: 2 } },
  { id: 'upg_duo',    name: 'Podwójny sposób',   text: '+1 siły w pokoju z wrogiem typu Serce lub Ciało', symbol: 'heart', color: '#a8612f', effect: { duo: 1 } },
  { id: 'upg_crowd',  name: 'Kontra w tłumie',   text: '+2 siły, gdy w pokoju jest 2 lub więcej wrogów', symbol: 'team', color: '#7a5aa8', effect: { crowd: 2 } },
  { id: 'upg_entry',  name: 'Mocne wejście',     text: '+1 siły w swojej turze, jeśli kończysz ruch w innym pokoju, niż zaczynasz', symbol: 'goal', color: '#b0822a', effect: { entry: 1 } },
  { id: 'upg_range',  name: 'Donośny sygnał',    text: 'Możesz wezwać wsparcie z odległości do 2 ruchów', symbol: 'wave', color: '#3a78b0', effect: { range: 1 } },
  { id: 'upg_moves',  name: 'Szybkie nogi',      text: '+2 ruchy', symbol: 'step', color: '#2f8f83', effect: { moves: 2 } },
  { id: 'upg_jet',    name: 'Nad głowami',       text: 'Nie musisz się zatrzymywać w pokoju z wrogiem', symbol: 'up', color: '#c96a08', effect: { jet: 1 } },
  { id: 'upg_walls',  name: 'Przez ściany',      text: 'Możesz przechodzić przez ściany', symbol: 'wall', color: '#56707a', effect: { walls: 1 } },
  { id: 'upg_freeze', name: 'Zatrzymanie',       text: 'Gdy wrogowie idą naprzód, wybierasz jednego, który stoi', symbol: 'shield', color: '#4d8fb3', effect: { freeze: 1 } },
  { id: 'upg_glide',  name: 'Poślizg',           text: 'W swojej turze możesz zrobić 1 ruch po oczyszczeniu pokoju', symbol: 'step', color: '#4d8fb3', effect: { glide: 1 } },
  { id: 'upg_throw',  name: 'Celny rzut',        text: 'Możesz pokonać odkrytych wrogów w sąsiednich pokojach, jakby stali obok ciebie', symbol: 'star', color: '#b0822a', effect: { throw: 1 } },
  { id: 'upg_trail',  name: 'Gorący start',      text: 'Możesz pokonać wrogów w pokoju przed ruchem i jeszcze raz po ruchu', symbol: 'flame', color: '#c8501e', effect: {}, use: 'trail', label: 'Walcz przed ruchem' },
  { id: 'upg_decoy',  name: 'Fałszywy trop',     text: 'Raz na turę: przesuń wroga o 1 krok w przód lub w tył na ścieżce, która biegnie przez twój pokój', symbol: 'arrows', color: '#8a3f8f', effect: {}, use: 'decoy', label: 'Przesuń wroga' },
  { id: 'upg_pull',   name: 'Hak na łańcuchu',   text: 'Raz na turę: przyciągnij wroga z sąsiedniego pokoju do swojego', symbol: 'hook', color: '#b0822a', effect: {}, use: 'pull', label: 'Przyciągnij wroga' },
  { id: 'upg_hammer', name: 'Wymach',            text: 'Raz na turę: wyrzuć 1 wroga ze swojego pokoju do sąsiedniego', symbol: 'hammer', color: '#5b4a3a', effect: {}, use: 'hammer', label: 'Wyrzuć wroga' },
  { id: 'upg_bird',   name: 'Zwiad z góry',      text: 'Raz na turę: odkryj wszystkich wrogów w dowolnym pokoju', symbol: 'eye', color: '#33566b', effect: {}, use: 'bird', label: 'Odkryj wrogów' },
  { id: 'upg_swap',   name: 'Przebudowa',        text: '+1 siły w pokoju z wrogiem typu Ciało. W swojej turze możesz wymienić tę kartę na inną swoją', symbol: 'arrows', color: '#1f8f86', effect: { body: 1 }, use: 'swap', label: 'Wymień kartę' },
];
