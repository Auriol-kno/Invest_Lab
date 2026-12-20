# Architektura Invest Lab

## Dlaczego nie Next.js (odstępstwo od preferowanego stosu)
Środowisko budowy nie miało dostępu do rejestru npm (instalacja pakietów zablokowana), więc Next.js, React, Tailwind i Lightweight Charts **nie mogły zostać zainstalowane ani przetestowane**. Zamiast dostarczać niesprawdzony kod, rdzeń napisano w TypeScript **bez zależności uruchomieniowych**, a interfejs w czystym JS + canvas. Rdzeń (`src/lib`) jest niezależny od frameworka i może zostać przeniesiony do tras API Next.js; migracja UI do React/Tailwind to zadanie na kolejny etap.

## Warstwy
```
public/            PWA (vanilla JS): app.js (widoki), chart.js (świece na canvas), sw.js, manifest
api/[...path].ts   funkcja Vercel → src/server/node-adapter.ts → router.ts
src/server/        router.ts (trasy /api/*), dev.ts (serwer lokalny + statyki), node-adapter.ts
src/lib/           indicators (TA), portfolio (silnik, funkcje czyste), providers/*, news, analyst, llm, http, catalog, config
supabase/          schemat bazy (przygotowany, nieużywany przez MVP)
```

## Zasady
- **Uczciwość danych:** dane DEMO są syntetyczne, zawsze oznaczone `mode:'demo'`, i nigdy nie podstawiane po cichu pod dane LIVE. W trybie `auto` demo jest używane tylko, gdy żaden dostawca nie jest skonfigurowany. Błędy dostawców są zwracane jako błędy.
- **Wskaźniki techniczne liczy kod** (deterministycznie, z testami), nie model językowy. Model dostaje skrót kontekstu i może dodać wyłącznie komentarz oznaczony jako interpretacja.
- **Brak danych ≠ wynik pozytywny** (np. fundamenty: sekcja „BRAK DANYCH").
- **Klucze API tylko po stronie serwera** (`process.env`); `/api/health` zwraca wyłącznie flagi true/false.
- **Portfel bezstanowy po stronie serwera:** klient trzyma stan w localStorage, wysyła go z zleceniem, serwer waliduje i zwraca nowy stan. Wada: dane żyją w jednej przeglądarce (do czasu Supabase + Auth).
- **Koszty:** cache TTL z deduplikacją zapytań, limiter zapytań per dostawca, budżet miesięczny AI (`AI_MONTHLY_BUDGET_USD`), tani model do klasyfikacji, brak wysyłania historii do AI.

## Baza danych
`supabase/migrations/0001_init.sql`: portfele, transakcje, historia kapitału, dziennik, eksperymenty, watchlista, wiadomości, zużycie AI, alerty — z RLS (każdy widzi własne dane). Nie uruchamiaj na istniejących bazach produkcyjnych.

## Plan etapów
1. **MVP (ten commit):** dashboard, watchlista, kwotowania/wykresy, TA, wiadomości RSS, wirtualny portfel, AI Analyst (14 sekcji), UI responsywne/PWA.
2. Skaner + Invest Score (wymaga fundamentów FMP), mapa sektorów/powiązań, alerty (serwer + Web Push), kalendarz.
3. Smart Money (13F/Form 4/EDINET), backtesting, Akademia (quizy), migracja do Next.js + Supabase Auth.
