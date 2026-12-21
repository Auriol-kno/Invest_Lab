# Dostawcy danych

## Bez klucza — działają od razu (sprawdzone na Vercelu 21.12.2026)
| Źródło | Co daje | Częstotliwość | Uwagi |
|---|---|---|---|
| NBP (api.nbp.pl) | USD/PLN, EUR/PLN, złoto | raz dziennie | złoto przeliczone z PLN/g na USD/uncję — wartość przybliżona; dłuższa historia walut z EBC |
| EBC przez Frankfurter | USD/JPY, USD/HKD, USD/KRW; zapas dla kursów PLN | raz dziennie | kursy referencyjne |
| Cboe (pliki historyczne) | S&P 500, VIX | raz dziennie, po sesji | używamy kursów zamknięcia |
| Departament Skarbu USA | rentowność 10L | raz dziennie | |
| Coinbase Exchange | BTC/USD ze świecami, także śróddziennymi | na żywo | zmiana liczona z 24 h |
| gold-api.com | cena srebra | na bieżąco | bez historii i bez zmiany dziennej |

## Z darmowym kluczem
| Zmienna | Źródło | Co daje | Status |
|---|---|---|---|
| `FINNHUB_API_KEY` | Finnhub | kursy akcji i ETF-ów USA, wiadomości o spółkach | adapter niezweryfikowany na żywo |
| `TWELVEDATA_API_KEY` | Twelve Data | świece akcji USA (8 zapytań/min, 800/dzień) | adapter niezweryfikowany na żywo |
| `EODHD_API_KEY` | EODHD | GPW, WIG20, DAX, SAP, Tencent, Samsung (20 zapytań/dzień, 1 rok historii) | adapter niezweryfikowany na żywo; jedno pobranie na instrument na dobę dzięki Vercel Runtime Cache |
| `STOOQ_API_KEY` | Stooq | GPW, Xetra, Tokio, Hongkong, DAX, WIG20, metale | serwer Vercela dostaje 403; klucz prawdopodobnie tego nie zmieni |
| `FRED_API_KEY` | FRED | Nasdaq, Dow Jones, Nikkei 225, ropa WTI | adapter niezweryfikowany na żywo |

## Zasady wyboru źródła
- Kolejność: `ORDER_US` i `ORDER_OTHER` w `src/lib/providers/index.ts`. Gdy źródło zawiedzie, próbowane jest następne **prawdziwe** źródło; danych syntetycznych nie podstawiamy nigdy.
- Odmowa „poza planem” jest pamiętana 6 godzin, żeby nie zużywać limitu.
- Odpowiedzi API z danymi rynkowymi są trzymane 1–5 min w cache CDN Vercela.
- Dla źródeł bez O/H/L nie liczymy ATR, ADX, luk ani formacji świecowych.

## Sprawdzone i odrzucone
- **FRED bez klucza (`fredgraph.csv`)** — odrzuca zapytania z Vercela (403).
- **Nikkei (plik CSV)** — zastrzeżenie zabrania kopiowania bez zgody.
- **Kanał RSS NBP** — 403.
- **Stooq bez klucza** — działa w przeglądarce domowej, ale odrzuca serwer Vercela (403). Zastępuje go EODHD; bez źródła zostają Toyota i Sony (Tokio).
- **SEC EDGAR** — bywa, że odpowiada 403, dopóki `SEC_USER_AGENT` nie zawiera kontaktowego adresu e-mail.

Darmowe plany są zwykle do użytku osobistego. Przed udostępnieniem aplikacji szerzej sprawdź licencje dostawców.
