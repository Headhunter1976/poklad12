# Pokład 12: prototyp cyfrowej planszówki 3D (Etap 3)

Strona w czystym HTML/JS z Three.js. Nie wymaga instalacji ani budowania.
Plik `index.html` działa dopiero z serwera (np. GitHub Pages), nie po dwukrotnym kliknięciu.

## Publikacja na GitHub Pages
1. Utwórz na GitHubie puste repozytorium, np. `poklad12`.
2. W rozpakowanym folderze wklej jedną linię:

   ```
   git init -b main && git add -A && git commit -m "Nowa wersja" && git remote add origin https://github.com/Headhunter1976/poklad12.git && git push -u origin main
   ```
3. W repozytorium: Settings > Pages > Deploy from a branch > `main` / `(root)` > Save.
4. Po chwili gra jest pod `https://headhunter1976.github.io/poklad12/`. W menu przeglądarki wybierz „Dodaj do ekranu głównego”.

## Aktualizacja istniejącego repozytorium
Podmień pliki w folderze projektu na nowe (swoje grafiki w `assets/` zostaw) i wklej:

```
git add -A && git commit -m "Nowa wersja" && git push
```

## Gra na kilku telefonach
Potrzebny jest mały darmowy serwer w Cloudflare. Bez niego gra działa jak zwykle, na jednym telefonie.
1. Cloudflare > Workers & Pages: utwórz Workera „Hello World” o nazwie `poklad12`.
2. Cloudflare > D1 SQL database > Create Database: utwórz bazę `poklad12`.
3. Worker `poklad12` > Bindings > Add binding > D1 database: nazwa zmiennej `DB`, baza `poklad12`.
4. Worker > Edit code: skasuj wszystko, wklej cały plik `server/worker.js`, naciśnij Deploy.
5. Otwórz adres Workera. Powinno być „Serwer gry działa (wersja 2)”.
6. Wpisz ten adres w `data/server.js` i zaktualizuj repozytorium.

W grze: menu > „Gra na kilku telefonach”. Pokój nieużywany przez 14 dni znika.

## Tura
- **Krok A, karta:** nowi wrogowie na wejściach (chmura, księżyc), ruch wrogów o 1 krok po złotej ścieżce, żetony mistrzostwa (czajnik, komiks). Po 6 kartach rundy odkrywa się kartę przygody.
- **Krok B, ruch:** tyle ruchów, ile tornad. Wróg zatrzymuje ruch i zostaje odkryty.
- **Krok C, oczyszczanie:** wezwanie pionków z odległości 1 ruchu, wspólna siła, wybór wrogów do pokonania. Każdy wróg i każdy żeton mistrzostwa to 1 pole postępu.

W trybie „z pudełkiem na stole” wskazujesz symbole z karty i odkryte żetony, a tory, próg, tornada, karty
i wszystko na planszy (ołówek u góry) możesz poprawić ręcznie.

## Co gdzie zmieniać
| Plik | Co zawiera |
|---|---|
| `data/game-data.js` | wszystkie dane: sekcje, drzwi, strony planszy ze ścieżkami, przygody, karty, wrogowie, stanowiska, karty potencjału |
| `assets/` | Twoje grafiki, nazwy plików w `assets/README.md` |
| `data/server.js` | adres serwera do gry na kilku telefonach |
| `server/worker.js` | serwer pokoi (Cloudflare Worker + D1) |
| `js/net.js` | łączność z pokojem |
| `js/talk.js` | szybkie dymki: lista haseł, dymek nad pionkiem i nad wskazanym pokojem |
| `js/turn.js` | sygnał „Twoja tura”, przypomnienie, powiadomienia, niegasnący ekran |
| `js/state.js` | silnik tury A, B, C, siła, ulepszenia, UNDO, zapis |
| `js/scene.js` | widok 3D, kamera, dotyk |
| `js/assets.js` | loader grafik z zastępczymi bryłami |
| `js/tutorial.js` | teksty i kroki samouczka |
| `js/hints.js` | podpowiedzi na żywo: teksty i rada „Co teraz?” |
| `js/sky.js` | niebo, chmury i skrzydła |
| `js/gear.js` | wyposażenie, które pionek dostaje z kart potencjału |
| `js/sound.js` | dźwięki tworzone kodem |
| `js/symbols.js` | proste symbole rysowane kodem |
| `js/main.js` | przyciski, tory, okna |
| `css/style.css` | wygląd interfejsu |
| `sw.js`, `manifest.webmanifest` | działanie offline i instalacja (PWA) |

Po zmianie liczby sekcji, żetonów lub kart zwiększ `DATA_VERSION`, wtedy stare zapisy zostaną pominięte.

Three.js: licencja MIT (`js/vendor/three-LICENSE.txt`).
