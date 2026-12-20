# INVEST LAB — AI Market Intelligence (MVP)

Polskojęzyczna aplikacja do monitorowania rynków, analizy instrumentów i wirtualnego portfela. **Materiał edukacyjny — nie jest doradztwem inwestycyjnym. Aplikacja nie składa żadnych zleceń.**

## Stan projektu (uczciwie)
| Działa i jest przetestowane | Napisane, **niezweryfikowane na żywo** | Jeszcze nie ma |
|---|---|---|
| Wskaźniki TA (RSI, MACD, SMA/EMA, Bollinger, ATR, ADX, VWAP, S/R, luki, wybicia, formacje) — 14 testów | Adaptery Twelve Data, Finnhub, Massive (brak kluczy/sieci przy budowie) | Fundamenty, Invest Score, skaner pełny |
| Wirtualny portfel (ułamki, koszty, FX, limity, scenariusze) — 15 testów | Kanały RSS (Fed, EZB, BoJ, SEC 8-K) i adaptery LLM | Smart Money, backtesting, alerty push/e-mail |
| API + raport 14 sekcji + UI (desktop/mobile, zrzuty sprawdzone) — 8 testów | Wdrożenie na Vercel | Supabase Auth, Next.js |

**Tryb DEMO:** bez kluczy API dane są syntetyczne i wyraźnie oznaczone — nie są notowaniami.

## Uruchomienie lokalne
```bash
npm install            # tylko devDependencies (tsx, typescript, @types/node)
cp .env.example .env   # opcjonalnie: wpisz klucze
npm run dev            # http://localhost:3000   (DATA_MODE=demo wymusza dane demo)
npm test && npm run typecheck
```
Zmienne środowiskowe wczytuj do procesu (np. `node --env-file=.env`/ustawienia Vercel). Klucze nigdy nie trafiają do przeglądarki.

## Wdrożenie na Vercel
1. Utwórz **nowy** projekt Vercel z tego repo (nie nadpisuj istniejących).
2. Ustaw zmienne z `.env.example` w ustawieniach projektu (Environment Variables).
3. `vercel.json` kieruje `/api/*` do funkcji `api/[...path].ts`, statyki z `public/`. Konfiguracja nie była uruchomiona na Vercel w trakcie budowy.

## Koszty
Na dziś: **0 zł** — nic nie zostało wykupione. Darmowe plany dostawców mają ograniczenia (zob. `docs/DATA_PROVIDERS.md`). AI: tylko jeśli ustawisz klucz; budżet `AI_MONTHLY_BUDGET_USD` (domyślnie 5) blokuje wywołania po jego przekroczeniu.

## Dokumentacja
`docs/ARCHITECTURE.md`, `docs/DATA_PROVIDERS.md`, `supabase/migrations/0001_init.sql`.
