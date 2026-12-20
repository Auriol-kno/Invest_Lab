# Dostawcy danych — weryfikacja (20.12.2026)

Źródło: wyszukiwanie w sieci przy budowie projektu. **Ceny i limity zmieniają się — zweryfikuj na stronie dostawcy przed zakupem.** Żadna usługa płatna nie została wykupiona.

| Dostawca | Plan darmowy | Uwagi licencyjne | Status adaptera w Invest Lab |
|---|---|---|---|
| Twelve Data | Basic: 8 kredytów/min, 800/dzień | „nie do użytku komercyjnego"; płatne od ok. 29 USD/mies. | napisany, **niezweryfikowany na żywo** (brak klucza) |
| Finnhub | ok. 60 zapytań/min | licencja osobista; **świece akcji USA są premium** (403 na darmowym) | kwotowania + newsy spółek; świece zgłaszają błąd „plan" |
| Massive (dawniej Polygon.io) | Stocks Basic: 5 zapytań/min, EOD, 2 lata | wyświetlanie/redystrybucja wymaga osobnej licencji; Starter ok. 29 USD (15 min opóźnienia) | napisany, niezweryfikowany na żywo |
| Financial Modeling Prep | 250 zapytań/dzień, EOD | licencja osobista | **brak adaptera** (fundamenty — Etap 2) |
| Alpha Vantage | 25 zapytań/dzień | płatne od ok. 50 USD/mies. | brak adaptera |
| FRED | darmowy klucz | dane makro | brak adaptera (Etap 2) |
| SEC EDGAR | bez klucza, wymagany nagłówek User-Agent z kontaktem | limit ok. 10 zapytań/s | tylko kanał RSS 8-K; 13F/Form 4 — Etap 3 |
| EDINET (Japonia) | klucz | — | brak adaptera |

## Co to znaczy w praktyce
- **Darmowy Twelve Data nie wypełni całego dashboardu** (15 instrumentów przy 8 kredytach/min). Aplikacja pokazuje częściowe dane i oznacza braki („brak danych") zamiast je zmyślać.
- Mapowania symboli (indeksy, giełdy spoza USA) są **niezweryfikowane** — jeśli dostawca ich nie zna, zobaczysz błąd.
- Dane real-time wymagają płatnego planu; Invest Lab **nie twierdzi**, że działa w czasie rzeczywistym — pokazuje zmierzone opóźnienie wykrycia wiadomości.
- Licencje „osobiste" dotyczą użytku własnego; publiczne udostępnienie aplikacji innym wymaga licencji komercyjnej.
