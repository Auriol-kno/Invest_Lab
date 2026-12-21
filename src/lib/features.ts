// Rejestr funkcji platformy: jedno źródło prawdy dla strony „Możliwości” i docs/FEATURES.md.
// Status mówi prawdę o stanie wdrożenia — nie obiecuje tego, czego kod jeszcze nie robi.
export type FeatureStatus = 'dziala' | 'klucz' | 'czesciowo' | 'planowane';
export interface Feature { id: string; group: string; name: string; status: FeatureStatus; what: string; how: string; limits: string; needs?: string; liveTested?: boolean }

export const STATUS_LABEL: Record<FeatureStatus, string> = { dziala: 'Działa', klucz: 'Wymaga klucza', czesciowo: 'Częściowo', planowane: 'Planowane' };

export const FEATURES: Feature[] = [
  // --- Smart Money ---
  { id: 'funds13f', group: 'Smart Money', name: 'Portfele funduszy z raportów 13F', status: 'dziala', liveTested: false,
    what: 'Pełny skład portfela wybranego zarządzającego (np. Berkshire, Pershing Square, Scion) z ostatniego raportu 13F wraz z wagami, koncentracją (top 1/5/10, HHI), udziałem opcji i szacunkiem obrotu.',
    how: 'Pobiera listę zgłoszeń z SEC EDGAR, znajduje tabelę informacyjną 13F-HR, scala wiersze tej samej spółki i liczy statystyki deterministycznie w kodzie. Wyniki są cache’owane (raport się nie zmienia).',
    limits: 'Dane za koniec kwartału, publikowane do 45 dni później. Tylko długie pozycje w papierach z USA — bez shortów, gotówki i rynków spoza USA. Brak cen transakcji.', needs: 'Bez klucza (SEC_USER_AGENT z kontaktem zalecany)' },
  { id: 'changes13f', group: 'Smart Money', name: 'Zmiany kwartał do kwartału', status: 'dziala', liveTested: false,
    what: 'Co fundusz kupił jako nowe, zwiększył, zmniejszył i całkiem sprzedał — z wagą teraz i poprzednio oraz regułowym streszczeniem po polsku.',
    how: 'Porównuje dwa ostatnie raporty po CUSIP. Zmiana ilości akcji poniżej 1% = „bez zmian”.',
    limits: 'Splity i korekty mogą wyglądać jak transakcje; nie widać zakupów i sprzedaży w trakcie kwartału.' },
  { id: 'consensus', group: 'Smart Money', name: 'Konsensus funduszy', status: 'dziala', liveTested: false,
    what: 'Ranking spółek, które trzyma, zwiększa lub otwiera wiele śledzonych funduszy jednocześnie.',
    how: 'Wczytuje raporty wszystkich funduszy z listy (także własnych CIK) i zlicza zmiany per spółka.',
    limits: 'Liczy tylko 60 największych pozycji każdego funduszu. Duże fundusze często mają te same ogromne spółki (efekt tłumu) — konsensus nie jest rekomendacją.' },
  { id: 'insiders', group: 'Smart Money', name: 'Insiderzy (Form 4) i klaster zakupów', status: 'dziala', liveTested: false,
    what: 'Transakcje zarządu i dyrektorów spółek z USA na rynku jawnym; wykrywa klaster — zakupy 3+ różnych osób w 90 dni.',
    how: 'Czyta najnowsze Form 4 emitenta z EDGAR; liczy tylko kody P (zakup) i S (sprzedaż). Przyznania akcji, wykonanie opcji i podatki są pomijane jako nieinformacyjne.',
    limits: 'Odczytuje ok. 12 najnowszych zgłoszeń. Sprzedaże bywają planowe (plany 10b5-1) — same rzadko coś znaczą.' },
  { id: 'customcik', group: 'Smart Money', name: 'Własna lista funduszy (dowolny CIK)', status: 'dziala', liveTested: false,
    what: 'Dodajesz dowolnego zarządzającego po numerze CIK z SEC; aplikacja ostrzega, gdy nazwa w SEC nie zgadza się z oczekiwaną.',
    how: 'Lista zapisywana lokalnie w przeglądarce.', limits: 'Lista startowa (15 znanych nazwisk) jest redakcyjna, nie jest rankingiem skuteczności.' },
  { id: 'bestplayers', group: 'Smart Money', name: 'Wyszukiwanie i ranking „najlepszych graczy”', status: 'planowane',
    what: 'Odnajdowanie zarządzających o najlepszej historii i śledzenie ich portfeli.',
    how: 'Raport 13F nie zawiera wyników, więc ranking wymaga odtworzenia zwrotu portfela z cen kwartalnych (po modelu „kup i trzymaj między raportami”) i porównania z S&P 500 — to przybliżenie ignorujące transakcje śróddokwartalne i shorty.',
    limits: 'Dziś lista jest ręczna. Wyniki z tej metody będą oznaczone jako szacunek, nigdy jako deklarowana skuteczność funduszu.' },
  { id: '13dg', group: 'Smart Money', name: 'Aktywiści i duże udziały (13D/13G), EDINET', status: 'planowane',
    what: 'Alerty o przekroczeniu progu 5% udziałów w spółce oraz japoński odpowiednik (EDINET).', how: 'Adapter SEC EDGAR dla 13D/G i EDINET API.', limits: 'EDINET wymaga rejestracji klucza; niewdrożone.' },
  // --- Analiza ---
  { id: 'score', group: 'Analiza', name: 'Invest Score (częściowy)', status: 'czesciowo', liveTested: false,
    what: 'Ocena 0–100 łącząca trend, momentum, zmienność i Smart Money (insiderzy) z jawnym wskaźnikiem pokrycia danych.',
    how: 'Każdy składnik ma wagę; brak danych NIGDY nie daje punktów — składnik jest wyłączony i wymieniony. Przy pokryciu poniżej 50% wyniku nie ma.',
    limits: 'Fundamenty i katalizatory nie są podłączone (20% wagi), więc pokrycie ≤ 80%. To uporządkowanie sygnałów, nie prognoza.' },
  { id: 'ta', group: 'Analiza', name: 'Analiza techniczna liczona w kodzie', status: 'dziala', liveTested: true,
    what: 'RSI, MACD, SMA/EMA, Bollinger, ATR, ADX, wsparcia i opory, luki, wybicia, formacje świecowe, wykrywanie sprzecznych sygnałów.',
    how: 'Deterministyczne funkcje z testami na wartościach z literatury — AI nie „zgaduje” wskaźników.', limits: 'Jakość zależy od dostępnych świec (część darmowych źródeł daje tylko zamknięcia).' },
  { id: 'chart', group: 'Analiza', name: 'Wykres świecowy z panelami', status: 'dziala', liveTested: true,
    what: 'Świece, SMA, Bollinger, poziomy, wolumen, RSI i MACD; zoom, przesuwanie, szybkie przełączanie interwałów, obsługa dotyku.', how: 'Własny wykres na canvas, bez zewnętrznych bibliotek.', limits: 'Brak rysowania własnych linii.' },
  { id: 'scanner', group: 'Analiza', name: 'Skaner techniczny listy obserwowanych', status: 'dziala', liveTested: true,
    what: 'Sortuje obserwowane instrumenty według bilansu sygnałów, z oznaczeniem sprzecznych sygnałów.', how: 'Uruchamiany ręcznie, by oszczędzać limity darmowych dostawców.', limits: 'Liczba sygnałów to nie ocena inwestycyjna.' },
  { id: 'fundamentals', group: 'Analiza', name: 'Fundamenty (przychody, EPS, P/E, FCF, marże)', status: 'planowane',
    what: 'Dane finansowe spółek i wskaźniki wyceny.', how: 'Adapter Financial Modeling Prep (darmowy plan 250 zapytań/dzień).', limits: 'Do czasu wdrożenia ekran pokazuje „brak danych”, a nie zera.' },
  { id: 'links', group: 'Analiza', name: 'Mapa powiązań rynkowych', status: 'planowane', what: 'Graf zależności spółka–sektor–surowiec–waluta z rozróżnieniem korelacji i przyczynowości.', how: 'Korelacje kroczące z cen + łańcuchy dostaw z dokumentów spółek.', limits: 'Dziś dostępna macierz korelacji pozycji w Portfel Lab.' },
  // --- AI ---
  { id: 'report14', group: 'AI Analyst', name: 'Raport 14 sekcji (regułowy)', status: 'dziala', liveTested: true,
    what: 'Struktura: stan, trend, sygnały, poziomy, scenariusze zmienności, ryzyka, co unieważni tezę — każde zdanie oznaczone jako FAKT / WYLICZENIE / INTERPRETACJA / BRAK DANYCH.', how: 'Silnik regułowy działa bez AI i bez klucza.', limits: 'Scenariusze wynikają z zmienności i ATR, nie z prognozy.' },
  { id: 'thesis', group: 'AI Analyst', name: 'Teza i antyteza (adwokat diabła)', status: 'klucz', liveTested: false,
    what: 'Model buduje argumenty za, osobno przeciw i warunki unieważnienia tezy oraz 3 rzeczy do sprawdzenia.', how: 'Model dostaje kompaktowy kontekst JSON z wyliczonymi wskaźnikami i wiadomościami; instrukcja zabrania wymyślania danych.', limits: 'Kosztuje tokeny (twardy miesięczny limit AI_MONTHLY_BUDGET_USD). Interpretacja, nie fakt.', needs: 'ANTHROPIC_API_KEY lub dostawca zgodny z OpenAI' },
  { id: 'premortem', group: 'AI Analyst', name: 'Pre-mortem: co może pójść źle', status: 'klucz', liveTested: false,
    what: 'Zakłada stratę 20% po 3 miesiącach i wymienia najbardziej prawdopodobne przyczyny wraz ze wskaźnikami wczesnego ostrzegania.', how: 'Jak wyżej, wyłącznie na danych z kontekstu.', limits: 'Jak wyżej.', needs: 'Klucz modelu AI' },
  { id: 'explain', group: 'AI Analyst', name: 'Wyjaśnij jak początkującemu', status: 'klucz', liveTested: false,
    what: 'Tłumaczy wskaźniki i zachowanie ceny prostym językiem i mówi, czego z danych nie da się wywnioskować.', how: 'Predefiniowany prompt edukacyjny.', limits: 'Jak wyżej.', needs: 'Klucz modelu AI' },
  { id: 'ask', group: 'AI Analyst', name: 'Pytania w języku naturalnym', status: 'klucz', liveTested: false,
    what: 'Pytasz po polsku o wybrany instrument; odpowiedź opiera się na wyliczonym kontekście.', how: 'Cache odpowiedzi 6 h, tańszy model do klasyfikacji, mocniejszy do analiz.', limits: 'Bez klucza endpoint zwraca czytelny komunikat zamiast zmyślać.', needs: 'Klucz modelu AI' },
  { id: 'agents', group: 'AI Analyst', name: 'Agenci: skanowanie wiadomości, alerty, wyjaśnianie ruchu ceny', status: 'planowane', what: 'Automatyczne wiązanie wiadomości z ruchem ceny i powiadomienia o istotnych zmianach.', how: 'Zadania cykliczne po stronie serwera + klasyfikacja tańszym modelem.', limits: 'Wymaga trwałej bazy (Supabase) i budżetu na tokeny.' },
  // --- Rynek ---
  { id: 'dash', group: 'Rynek', name: 'Dashboard rynkowy', status: 'dziala', liveTested: true, what: 'Indeksy, surowce, waluty, kryptowaluty, VIX i rentowności z oznaczeniem źródła i świeżości.', how: 'Darmowe źródła (NBP, EBC, Cboe, Skarb USA, Coinbase, FRED z kluczem).', limits: 'Darmowe plany nie wypełnią wszystkich kafelków; brak danych jest pokazywany jako brak.' },
  { id: 'news', group: 'Rynek', name: 'Wiadomości z deduplikacją i opóźnieniem', status: 'czesciowo', liveTested: true, what: 'Agregacja RSS banków centralnych i SEC z grupowaniem duplikatów, ważnością i reakcją rynku.', how: 'Interpretacja regułowa; kierunek „nieznany”, niepewność „wysoka”.', limits: 'Część kanałów niezweryfikowana na żywo.' },
  { id: 'risk', group: 'Rynek', name: 'Wskaźnik ryzyka rynku', status: 'dziala', liveTested: true, what: 'Syntetyczny wskaźnik z VIX, obsunięcia S&P 500 i zmienności zrealizowanej.', how: 'Prosta, jawna formuła.', limits: 'Nie przewiduje korekt.' },
  // --- Portfel ---
  { id: 'portfolio', group: 'Portfel', name: 'Wirtualny portfel, sizing, scenariusze, dziennik', status: 'dziala', liveTested: true, what: 'Handel na papierowych pieniądzach w PLN z prowizją i spreadem walutowym, limitem straty, wielkością pozycji z ATR/stopem, scenariuszami spadku, benchmarkiem i dziennikiem decyzji.', how: 'Silnik bezstanowy; stan trzymany w przeglądarce.', limits: 'Nie składa zleceń i nie jest połączony z brokerem.' },
  { id: 'alerts', group: 'Portfel', name: 'Alerty serwerowe', status: 'planowane', what: 'Powiadomienia o cenie, sygnale technicznym lub transakcji insidera.', how: 'Zadania cykliczne + trwała baza.', limits: 'Wymaga Supabase.' },
  { id: 'backtest', group: 'Portfel', name: 'Backtesting strategii', status: 'planowane', what: 'Test strategii z kosztami, poślizgiem i walk-forward.', how: 'Na istniejących wskaźnikach; ochrona przed look-ahead i survivorship bias.', limits: 'Wyniki historyczne nigdy nie będą przedstawiane jako prognoza.' },
];
