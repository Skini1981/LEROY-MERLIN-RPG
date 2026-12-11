# Leroy Merlin RPG 0.2 — przeglądarkowy prototyp 3D

Wersja 0.2 przebudowuje market na hybrydową mapę: otwartą halę sprzedaży oraz osobne pokoje zaplecza. Kamera działa w trybie third-person (zza pleców postaci). Multiplayer WebSocket obsługuje maksymalnie 4 osoby.

## Nowy układ sklepu
- Otwarta hala: kuchnie, łazienki, glazura, oświetlenie, farby, dywany i kasy.
- Osobne pomieszczenia zaplecza: reklamacje, montaże, projektowanie i magazyn.
- Główna aleja łączy strefy.
- Interaktywne stanowiska: podejdź do markera i naciśnij `E`.

## Sterowanie
- `W` — idź do przodu względem kierunku postaci.
- `S` — idź do tyłu.
- `A` / `D` — ruch w bok.
- `E` — interakcja ze stanowiskiem.
- `I` — podgląd ekwipunku.
- Kamera automatycznie podąża za postacią z perspektywy third-person.

## Uruchomienie lokalne
Wymagany Node.js 18+.

```bash
npm install
npm start
```
Otwórz `http://localhost:3000`. Test serwera: `http://localhost:3000/health`.

## Wdrożenie na Render
- Typ usługi: Web Service
- Runtime: Node
- Build Command: `npm install`
- Start Command: `npm start`
- Root Directory: puste (package.json i server.js muszą być w katalogu głównym repozytorium)

Po aktualizacji plików w GitHubie Render może automatycznie wykonać kolejny deploy.

## Multiplayer
Wszyscy gracze otwierają ten sam adres. Serwer synchronizuje pozycje, kierunek postaci, poziomy, EXP i wspólny postęp zadań. Maksymalnie 4 osoby.

## Ograniczenia prototypu 0.2
- Geometria działów i ekspozycji jest generowana z prostych brył Three.js — to szarybox/prototyp, nie finalne realistyczne modele.
- Kamera third-person podąża automatycznie; nie ma jeszcze swobodnego obracania myszą.
- Kolizje postaci z wyposażeniem i ścianami nie są jeszcze pełne; serwer ogranicza ruch do granic mapy.
- Stan świata jest przechowywany w RAM i resetuje się po restarcie serwera.
- Brak trwałych kont, zapisów, animacji pracy i zaawansowanego pathfindingu NPC.
- Three.js jest ładowany z CDN jsDelivr.

## Co dalej — wersja 0.3
1. Kolizje z regałami, ścianami i ladami.
2. Sterowanie kamerą myszą oraz płynniejsze animacje postaci.
3. NPC klienci i pracownicy z dialogami.
4. Questy przypisane do konkretnych działów.
5. Zapisy profili i świata w bazie danych.
