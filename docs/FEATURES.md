# Możliwości Invest Lab

Pełny, aktualny opis funkcji wraz ze statusem (działa / wymaga klucza / częściowo / planowane) jest w aplikacji: **menu → Możliwości**.
Źródłem jest `src/lib/features.ts` (to samo zasila stronę i endpoint `GET /api/features`).

## Smart Money (nowe)
- Portfele funduszy z 13F (SEC EDGAR, bez klucza), zmiany kwartał do kwartału, konsensus funduszy, insiderzy (Form 4) z wykrywaniem klastra zakupów, własne CIK.
- Moduł jest napisany i przetestowany na przykładowych danych w formacie EDGAR (`tests/fixtures/edgar.ts`, dane wymyślone). **Nie był uruchomiony na żywym EDGAR** — pierwsze uruchomienie po wdrożeniu może wymagać poprawek.
- Ustaw `SEC_USER_AGENT="Imię Nazwisko twoj@email.pl"` w Vercel (SEC wymaga identyfikacji).
- 13F nie zawiera wyników inwestycyjnych, więc „ranking najlepszych graczy" jest planowany jako szacunek z cen kwartalnych, a lista startowa jest redakcyjna.

## Invest Score (częściowy)
Trend 25, momentum 20, ryzyko 15, Smart Money 20, fundamenty 20 (niepodłączone). Brak danych nie daje punktów; pokrycie < 50% = brak wyniku.

## AI Analyst
Teza/antyteza, pre-mortem, wyjaśnienie dla początkującego (`POST /api/analyst/ask` z `preset`) — wymagają klucza modelu AI.

## Analiza techniczna (dodane)
- Wskaźniki: Ichimoku, Supertrend, Parabolic SAR, Stochastic, Williams %R, CCI, MFI, OBV, Aroon, Keltner, Donchian, pivoty, EMA, VWAP, ADX/DI, ATR.
- Narzędzia rysowania i Fibonacciego (zniesienia, rozszerzenia, wachlarz, strefy czasowe), pomiar, auto-Fibonacci; rysunki w localStorage per instrument.
- Zakresy 1D/1T/1M/3M/1R/Max. Brak: zlecenia, kolekcje, alerty cenowe, synchronizacja rysunków.

## Dane rynkowe i płynność
- Widok „Dane rynkowe” z zakładkami USA / Europa / Azja / Waluty / Krypto / Stopy / Surowce, sortowaniem i wiadomościami (najnowsze / najważniejsze).
- Wykres: jedna klatka na odświeżenie ekranu, cache warstwy, animowany zoom i bezwładność przesuwania.
- Niezweryfikowane na żywo: symbole nowych indeksów i obligacji.
