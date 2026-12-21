# INVEST LAB — AI Market Intelligence (MVP)

Polskojęzyczna aplikacja do monitorowania rynków, analizy instrumentów i wirtualnego portfela. **Materiał edukacyjny — nie jest doradztwem inwestycyjnym. Aplikacja nie składa żadnych zleceń.**

## Stan projektu
| Działa na prawdziwych danych (sprawdzone na Vercelu 21.12.2026) | Gotowe, czeka na darmowy klucz | Jeszcze nie ma |
|---|---|---|
| Waluty, złoto, srebro, Bitcoin, S&P 500, VIX, rentowność USA 10L — bez żadnego klucza | Akcje i ETF-y USA (Finnhub, Twelve Data) | Fundamenty, Invest Score |
| Wskaźnik ryzyka, analiza techniczna, raport 14 sekcji | Nasdaq, Dow, Nikkei, ropa WTI (FRED) | Tokio (Toyota, Sony) |
| Wiadomości: Fed, EBC, BoJ, SEC, EIA, MarketWatch, CNBC, Bankier | GPW, WIG20, DAX, SAP, Tencent, Samsung (EODHD) | Powiązania, Smart Money, backtesting, alerty, konta |

**Bez danych syntetycznych:** gdy źródło czegoś nie poda, aplikacja pokazuje „brak danych”. Generator DEMO działa tylko w testach (`DATA_MODE=demo`).

## Uruchomienie lokalne
```bash
npm install            # tylko devDependencies (tsx, typescript, @types/node)
cp .env.example .env   # opcjonalnie: wpisz klucze
npm run dev            # http://localhost:3000   (DATA_MODE=demo = dane syntetyczne do testów)
npm test && npm run typecheck
```
Zmienne środowiskowe wczytuj do procesu (np. `node --env-file=.env`/ustawienia Vercel). Klucze nigdy nie trafiają do przeglądarki.

## Wdrożenie na Vercel
1. Utwórz **nowy** projekt Vercel z tego repo (nie nadpisuj istniejących).
2. Ustaw zmienne z `.env.example` w ustawieniach projektu (Environment Variables).
3. `vercel.json` kieruje `/api/*` do funkcji `api/[...path].ts`, statyki z `public/`.

## Koszty
Na dziś: **0 zł** — nic nie zostało wykupione. Darmowe plany dostawców mają ograniczenia (zob. `docs/DATA_PROVIDERS.md`). AI: tylko jeśli ustawisz klucz; budżet `AI_MONTHLY_BUDGET_USD` (domyślnie 5) blokuje wywołania po jego przekroczeniu.

## Dokumentacja
`docs/ARCHITECTURE.md`, `docs/DATA_PROVIDERS.md`, `supabase/migrations/0001_init.sql`.
