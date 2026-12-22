// Zakładki widoku „Dane rynkowe”. Kolejność na liście = ranking ważności (redakcyjny, wg globalnego znaczenia
// i płynności instrumentu) — to NIE jest wynik żadnego modelu ani rekomendacja.
export interface MarketTab { id: string; label: string; desc: string; ids: string[] }

export const MARKET_TABS: MarketTab[] = [
  { id: 'us', label: 'USA', desc: 'Główne indeksy amerykańskie i zmienność.', ids: ['^GSPC', '^IXIC', '^DJI', '^NDX', '^RUT', 'VIX'] },
  { id: 'eu', label: 'Europa', desc: 'Indeksy europejskie, w tym GPW.', ids: ['^GDAXI', '^FTSE', '^FCHI', 'WIG20', '^IBEX', '^SSMI', 'MWIG40', 'WIG'] },
  { id: 'asia', label: 'Azja', desc: 'Indeksy Azji i Pacyfiku.', ids: ['^N225', '^HSI', '^SSEC', '^KS11', '^AXJO'] },
  { id: 'fx', label: 'Waluty', desc: 'Główne pary walutowe oraz kursy do złotego.', ids: ['EUR/USD', 'USD/JPY', 'GBP/USD', 'USD/PLN', 'EUR/PLN', 'USD/CHF', 'USD/CNY', 'GBP/PLN', 'CHF/PLN', 'USD/HKD', 'USD/KRW'] },
  { id: 'crypto', label: 'Kryptowaluty', desc: 'Największe kryptowaluty (notowania z Coinbase).', ids: ['BTC/USD', 'ETH/USD', 'XRP/USD', 'SOL/USD', 'ADA/USD', 'DOGE/USD', 'LTC/USD'] },
  { id: 'rates', label: 'Stopy', desc: 'Rentowności obligacji skarbowych (krzywa USA i wybrane kraje).', ids: ['US10Y', 'US2Y', 'US30Y', 'US3M', 'DE10Y', 'UK10Y', 'PL10Y'] },
  { id: 'cmd', label: 'Surowce', desc: 'Metale szlachetne, energia i miedź.', ids: ['XAU/USD', 'WTI', 'BRENT', 'XAG/USD', 'NATGAS', 'COPPER'] },
];
