# Leroy Merlin RPG 0.1 – wersja przeglądarkowa

Izometryczne RPG 3D w przeglądarce, z serwerem Node.js i multiplayerem WebSocket (maks. 4 osoby).

## Wymagania
- Node.js 18 lub nowszy
- Przeglądarka Chrome, Edge lub Firefox z WebGL
- Dostęp do internetu dla modułu Three.js z CDN (jsDelivr)

## Uruchomienie lokalne
1. Rozpakuj archiwum.
2. Otwórz terminal w katalogu projektu.
3. Uruchom `npm install`.
4. Uruchom `npm start`.
5. Otwórz `http://localhost:3000`.

## Uruchomienie na serwerze
1. Skopiuj cały katalog na serwer z Node.js.
2. W katalogu projektu wykonaj `npm install`.
3. Ustaw zmienną `PORT` (domyślnie 3000).
4. Uruchom `npm start` lub skonfiguruj usługę systemową / process manager.
5. Skieruj domenę na aplikację i skonfiguruj reverse proxy z obsługą WebSocket.
6. W produkcji używaj HTTPS/WSS.

Przykładowy test zdrowia: `https://twoja-domena/health`.

## Multiplayer
- Serwer przyjmuje do 4 połączeń jednocześnie.
- Gracze wchodzą pod tym samym adresem URL.
- Stan graczy i wspólny postęp questów są rozsyłane przez WebSocket.
- Serwer utrzymuje pozycje i weryfikuje odległość od obiektów interaktywnych.

## Sterowanie
- WASD – poruszanie się
- E – interakcja
- I – podgląd ekwipunku

## Zawartość 0.1
- Izometryczna scena 3D w Three.js.
- Market z regałami, produktami, punktem obsługi i wejściem do magazynu.
- Postacie 3D generowane z prostych geometrii.
- Dołączanie do sesji i lista drużyny.
- 3 questy demonstracyjne.
- EXP, poziomy i wspólny ekwipunek questowy.
- Interfejs HUD i komunikaty.

## Ograniczenia prototypu
- Modele są proceduralnymi obiektami zastępczymi, nie finalnymi realistycznymi assetami.
- Stan gry jest przechowywany w pamięci serwera; restart serwera resetuje kampanię.
- Brak kont użytkowników i trwałych zapisów.
- Ruch jest celowo prosty; przed większym wydaniem należy dodać kolizje postaci, predykcję i interpolację sieciową.
- Three.js ładowany jest z CDN; można go później spakować lokalnie.
- Nie zawiera jeszcze pełnego systemu klas, drzewka umiejętności, dialogów z wyborami ani craftingu.

## Następny etap 0.2
- kolizje i pathfinding;
- dialogi NPC z wyborami;
- zapis świata i profili w SQLite;
- indywidualny ekwipunek gracza;
- osobne questy drużynowe i indywidualne;
- bardziej szczegółowe modele i animacje.
