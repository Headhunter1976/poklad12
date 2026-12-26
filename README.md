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

## Tura
- **Krok A, karta:** nowi wrogowie na wejściach (chmura, księżyc), ruch wrogów o 1 krok po złotej ścieżce, żetony mistrzostwa (czajnik, komiks). Po 6 kartach rundy odkrywa się kartę przygody.
- **Krok B, ruch:** tyle ruchów, ile tornad. Wróg zatrzymuje ruch i zostaje odkryty.
- **Krok C, oczyszczanie:** wezwanie pionków z odległości 1 ruchu, wspólna siła, wybór wrogów do pokonania. Każdy wróg i każdy żeton mistrzostwa to 1 pole postępu.

W trybie „z pudełkiem na stole” wskazujesz symbole z karty i odkryte żetony, a tory, próg, tornada, karty
i wszystko na planszy (ołówek u góry) możesz poprawić ręcznie.

## Czego nie ma w instrukcji
W `data/game-data.js` znacznik `[PUDEŁKO]` oznacza wartości z instrukcji, a `[ZAŁOŻENIE]` wartości robocze:
- czy przy karcie „Celny rzut” premie za wrogów z sąsiednich pokoi liczą się też pozostałym pionkom,
- jak idą zakryci wrogowie po karcie D w Przygodzie 3 i przy ruchu „kolorami” w Przygodzie 4,
- ile razy można strzelać z armaty po karcie D w Przygodzie 4.

## Co gdzie zmieniać
| Plik | Co zawiera |
|---|---|
| `data/game-data.js` | wszystkie dane: sekcje, drzwi, strony planszy ze ścieżkami, przygody, karty, wrogowie, stanowiska, karty potencjału |
| `assets/` | Twoje grafiki, nazwy plików w `assets/README.md` |
| `js/state.js` | silnik tury A, B, C, siła, ulepszenia, UNDO, zapis |
| `js/scene.js` | widok 3D, kamera, dotyk |
| `js/assets.js` | loader grafik z zastępczymi bryłami |
| `js/tutorial.js` | teksty i kroki samouczka |
| `js/hints.js` | podpowiedzi na żywo: teksty i rada „Co teraz?” |
| `js/gear.js` | wyposażenie, które pionek dostaje z kart potencjału |
| `js/sound.js` | dźwięki tworzone kodem |
| `js/symbols.js` | proste symbole rysowane kodem |
| `js/main.js` | przyciski, tory, okna |
| `css/style.css` | wygląd interfejsu |
| `sw.js`, `manifest.webmanifest` | działanie offline i instalacja (PWA) |

Po zmianie liczby sekcji, żetonów lub kart zwiększ `DATA_VERSION`, wtedy stare zapisy zostaną pominięte.

Three.js: licencja MIT (`js/vendor/three-LICENSE.txt`).
