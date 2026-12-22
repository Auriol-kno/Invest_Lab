// Katalog instrumentów. Symbole per dostawca MOGĄ wymagać korekty po wprowadzeniu kluczy (patrz docs/DATA_PROVIDERS.md).
// Format symbolu Twelve Data: "SYMBOL" lub "SYMBOL|MIC" (MIC = kod giełdy, np. XTKS).
// demoBase / demoDailyVol dotyczą WYŁĄCZNIE generatora DEMO — to nie są notowania.
import type { Instrument } from './types';

const I = (x: Instrument): Instrument => x;

export const CATALOG: Instrument[] = [
  // --- Indeksy ---
  I({ id: '^GSPC', name: 'S&P 500', kind: 'index', market: 'US', currency: 'USD', symbols: { twelvedata: 'SPX', finnhub: '^GSPC', stooq: '^spx', fred: 'SP500', cboe: 'SPX' }, demoBase: 7000, demoDailyVol: 0.009 }),
  I({ id: '^IXIC', name: 'Nasdaq Composite', kind: 'index', market: 'US', currency: 'USD', symbols: { twelvedata: 'IXIC', finnhub: '^IXIC', stooq: '^ndq', fred: 'NASDAQCOM' }, demoBase: 23000, demoDailyVol: 0.012 }),
  I({ id: '^DJI', name: 'Dow Jones', kind: 'index', market: 'US', currency: 'USD', symbols: { twelvedata: 'DJI', finnhub: '^DJI', stooq: '^dji', fred: 'DJIA' }, demoBase: 48000, demoDailyVol: 0.008 }),
  I({ id: '^N225', name: 'Nikkei 225', kind: 'index', market: 'JP', currency: 'JPY', symbols: { twelvedata: 'N225', finnhub: '^N225', stooq: '^nkx', fred: 'NIKKEI225' }, demoBase: 45000, demoDailyVol: 0.011 }),
  I({ id: '^GDAXI', name: 'DAX', kind: 'index', market: 'EU', currency: 'EUR', symbols: { twelvedata: 'DAX', finnhub: '^GDAXI', stooq: '^dax', eodhd: 'GDAXI.INDX' }, demoBase: 24000, demoDailyVol: 0.009 }),
  I({ id: 'WIG20', name: 'WIG20', kind: 'index', market: 'PL', currency: 'PLN', symbols: { twelvedata: 'WIG20', stooq: 'wig20', eodhd: 'WIG20.INDX|WIG20.WAR' }, demoBase: 2800, demoDailyVol: 0.01 }),
  // --- Surowce, krypto, zmienność, rentowności ---
  I({ id: 'XAU/USD', name: 'Złoto', kind: 'commodity', market: 'GLOBAL', currency: 'USD', symbols: { twelvedata: 'XAU/USD', stooq: 'xauusd', nbp: 'gold' }, demoBase: 3900, demoDailyVol: 0.01 }),
  I({ id: 'XAG/USD', name: 'Srebro', kind: 'commodity', market: 'GLOBAL', currency: 'USD', symbols: { twelvedata: 'XAG/USD', stooq: 'xagusd', goldapi: 'XAG' }, demoBase: 48, demoDailyVol: 0.017 }),
  I({ id: 'WTI', name: 'Ropa WTI', kind: 'commodity', market: 'GLOBAL', currency: 'USD', symbols: { twelvedata: 'WTI/USD', stooq: 'cl.f', fred: 'DCOILWTICO' }, demoBase: 80, demoDailyVol: 0.02 }),
  I({ id: 'BTC/USD', name: 'Bitcoin', kind: 'crypto', market: 'GLOBAL', currency: 'USD', symbols: { twelvedata: 'BTC/USD', coinbase: 'BTC-USD' }, demoBase: 95000, demoDailyVol: 0.028 }),
  I({ id: 'ETH/USD', name: 'Ethereum', kind: 'crypto', market: 'GLOBAL', currency: 'USD', symbols: { twelvedata: 'ETH/USD', coinbase: 'ETH-USD' }, demoBase: 3500, demoDailyVol: 0.035 }),
  I({ id: 'SOL/USD', name: 'Solana', kind: 'crypto', market: 'GLOBAL', currency: 'USD', symbols: { twelvedata: 'SOL/USD', coinbase: 'SOL-USD' }, demoBase: 180, demoDailyVol: 0.045 }),
  I({ id: 'BRENT', name: 'Ropa Brent', kind: 'commodity', market: 'GLOBAL', currency: 'USD', symbols: { stooq: 'cb.f', fred: 'DCOILBRENTEU' }, demoBase: 84, demoDailyVol: 0.02 }),
  I({ id: 'NATGAS', name: 'Gaz ziemny (Henry Hub)', kind: 'commodity', market: 'GLOBAL', currency: 'USD', symbols: { stooq: 'ng.f', fred: 'DHHNGSP' }, demoBase: 3.5, demoDailyVol: 0.035 }),
  I({ id: 'COPPER', name: 'Miedź', kind: 'commodity', market: 'GLOBAL', currency: 'USD', symbols: { stooq: 'hg.f' }, demoBase: 4.5, demoDailyVol: 0.015 }),
  I({ id: 'VIX', name: 'VIX (zmienność)', kind: 'volatility', market: 'US', currency: 'pkt', symbols: { twelvedata: 'VIX', finnhub: '^VIX', fred: 'VIXCLS', cboe: 'VIX' }, demoBase: 18, demoDailyVol: 0.05 }),
  I({ id: 'US10Y', name: 'Rentowność USA 10L', kind: 'yield', market: 'US', currency: '%', symbols: { twelvedata: 'US10Y', fred: 'DGS10', treasury: '10 Yr' }, demoBase: 4.2, demoDailyVol: 0.012 }),
  // --- Waluty ---
  I({ id: 'USD/PLN', name: 'USD/PLN', kind: 'fx', market: 'GLOBAL', currency: 'PLN', symbols: { twelvedata: 'USD/PLN', nbp: 'usd' }, demoBase: 3.7, demoDailyVol: 0.004 }),
  I({ id: 'EUR/PLN', name: 'EUR/PLN', kind: 'fx', market: 'GLOBAL', currency: 'PLN', symbols: { twelvedata: 'EUR/PLN', nbp: 'eur' }, demoBase: 4.25, demoDailyVol: 0.003 }),
  I({ id: 'USD/JPY', name: 'USD/JPY', kind: 'fx', market: 'GLOBAL', currency: 'JPY', symbols: { twelvedata: 'USD/JPY' }, demoBase: 150, demoDailyVol: 0.005 }),
  I({ id: 'USD/HKD', name: 'USD/HKD', kind: 'fx', market: 'GLOBAL', currency: 'HKD', symbols: { twelvedata: 'USD/HKD' }, demoBase: 7.8, demoDailyVol: 0.0004 }),
  I({ id: 'USD/KRW', name: 'USD/KRW', kind: 'fx', market: 'GLOBAL', currency: 'KRW', symbols: { twelvedata: 'USD/KRW' }, demoBase: 1400, demoDailyVol: 0.005 }),
  // --- Rozszerzenie pod widok „Dane rynkowe” (symbole Stooq/FRED/NBP/Coinbase NIEZWERYFIKOWANE na żywo — brak danych pokaże błąd przy wierszu) ---
  I({ id: '^NDX', name: 'Nasdaq 100', kind: 'index', market: 'US', currency: 'USD', symbols: { eodhd: 'NDX.INDX', fred: 'NASDAQ100', stooq: '^ndx' }, demoBase: 25000, demoDailyVol: 0.012 }),
  I({ id: '^RUT', name: 'Russell 2000', kind: 'index', market: 'US', currency: 'USD', symbols: { eodhd: 'RUT.INDX', fred: 'RU2000PR', stooq: '^rut' }, demoBase: 2300, demoDailyVol: 0.013 }),
  I({ id: '^FTSE', name: 'FTSE 100', kind: 'index', market: 'EU', currency: 'GBP', symbols: { eodhd: 'FTSE.INDX|UKX.INDX', stooq: '^ukx' }, demoBase: 9000, demoDailyVol: 0.007 }),
  I({ id: '^FCHI', name: 'CAC 40', kind: 'index', market: 'EU', currency: 'EUR', symbols: { eodhd: 'FCHI.INDX', stooq: '^cac' }, demoBase: 8000, demoDailyVol: 0.009 }),
  I({ id: '^IBEX', name: 'IBEX 35', kind: 'index', market: 'EU', currency: 'EUR', symbols: { eodhd: 'IBEX.INDX', stooq: '^ibex' }, demoBase: 13000, demoDailyVol: 0.009 }),
  I({ id: '^SSMI', name: 'SMI (Szwajcaria)', kind: 'index', market: 'EU', currency: 'CHF', symbols: { eodhd: 'SSMI.INDX', stooq: '^smi' }, demoBase: 12000, demoDailyVol: 0.007 }),
  I({ id: 'MWIG40', name: 'mWIG40', kind: 'index', market: 'PL', currency: 'PLN', symbols: { eodhd: 'MWIG40.INDX', stooq: 'mwig40' }, demoBase: 6500, demoDailyVol: 0.009 }),
  I({ id: 'WIG', name: 'WIG', kind: 'index', market: 'PL', currency: 'PLN', symbols: { eodhd: 'WIG.INDX', stooq: 'wig' }, demoBase: 110000, demoDailyVol: 0.009 }),
  I({ id: '^HSI', name: 'Hang Seng', kind: 'index', market: 'ASIA', currency: 'HKD', symbols: { eodhd: 'HSI.INDX', stooq: '^hsi' }, demoBase: 26000, demoDailyVol: 0.014 }),
  I({ id: '^SSEC', name: 'Shanghai Composite', kind: 'index', market: 'ASIA', currency: 'CNY', symbols: { eodhd: 'SSEC.INDX', stooq: '^shc' }, demoBase: 3900, demoDailyVol: 0.009 }),
  I({ id: '^KS11', name: 'KOSPI', kind: 'index', market: 'ASIA', currency: 'KRW', symbols: { eodhd: 'KS11.INDX', stooq: '^kospi' }, demoBase: 4000, demoDailyVol: 0.012 }),
  I({ id: '^AXJO', name: 'ASX 200', kind: 'index', market: 'ASIA', currency: 'AUD', symbols: { eodhd: 'AXJO.INDX', stooq: '^aor' }, demoBase: 8800, demoDailyVol: 0.007 }),
  I({ id: 'EUR/USD', name: 'EUR/USD', kind: 'fx', market: 'GLOBAL', currency: 'USD', symbols: { stooq: 'eurusd' }, demoBase: 1.16, demoDailyVol: 0.004 }),
  I({ id: 'GBP/USD', name: 'GBP/USD', kind: 'fx', market: 'GLOBAL', currency: 'USD', symbols: { stooq: 'gbpusd' }, demoBase: 1.33, demoDailyVol: 0.004 }),
  I({ id: 'USD/CHF', name: 'USD/CHF', kind: 'fx', market: 'GLOBAL', currency: 'CHF', symbols: { stooq: 'usdchf' }, demoBase: 0.8, demoDailyVol: 0.004 }),
  I({ id: 'USD/CNY', name: 'USD/CNY', kind: 'fx', market: 'GLOBAL', currency: 'CNY', symbols: { stooq: 'usdcny' }, demoBase: 7.1, demoDailyVol: 0.001 }),
  I({ id: 'GBP/PLN', name: 'GBP/PLN', kind: 'fx', market: 'GLOBAL', currency: 'PLN', symbols: { nbp: 'gbp', stooq: 'gbppln' }, demoBase: 4.9, demoDailyVol: 0.004 }),
  I({ id: 'CHF/PLN', name: 'CHF/PLN', kind: 'fx', market: 'GLOBAL', currency: 'PLN', symbols: { nbp: 'chf', stooq: 'chfpln' }, demoBase: 4.6, demoDailyVol: 0.004 }),
  I({ id: 'XRP/USD', name: 'XRP', kind: 'crypto', market: 'GLOBAL', currency: 'USD', symbols: { coinbase: 'XRP-USD' }, demoBase: 2.3, demoDailyVol: 0.04 }),
  I({ id: 'ADA/USD', name: 'Cardano', kind: 'crypto', market: 'GLOBAL', currency: 'USD', symbols: { coinbase: 'ADA-USD' }, demoBase: 0.7, demoDailyVol: 0.045 }),
  I({ id: 'DOGE/USD', name: 'Dogecoin', kind: 'crypto', market: 'GLOBAL', currency: 'USD', symbols: { coinbase: 'DOGE-USD' }, demoBase: 0.2, demoDailyVol: 0.05 }),
  I({ id: 'LTC/USD', name: 'Litecoin', kind: 'crypto', market: 'GLOBAL', currency: 'USD', symbols: { coinbase: 'LTC-USD' }, demoBase: 100, demoDailyVol: 0.04 }),
  I({ id: 'US2Y', name: 'Rentowność USA 2L', kind: 'yield', market: 'US', currency: '%', symbols: { fred: 'DGS2', treasury: '2 Yr' }, demoBase: 3.9, demoDailyVol: 0.015 }),
  I({ id: 'US30Y', name: 'Rentowność USA 30L', kind: 'yield', market: 'US', currency: '%', symbols: { fred: 'DGS30', treasury: '30 Yr' }, demoBase: 4.8, demoDailyVol: 0.01 }),
  I({ id: 'US3M', name: 'Rentowność USA 3M', kind: 'yield', market: 'US', currency: '%', symbols: { fred: 'DTB3', treasury: '3 Mo' }, demoBase: 4.0, demoDailyVol: 0.008 }),
  I({ id: 'DE10Y', name: 'Rentowność Niemcy 10L (dane miesięczne)', kind: 'yield', market: 'EU', currency: '%', symbols: { fred: 'IRLTLT01DEM156N', stooq: '10dey.b' }, demoBase: 2.6, demoDailyVol: 0.015 }),
  I({ id: 'PL10Y', name: 'Rentowność Polska 10L (dane miesięczne)', kind: 'yield', market: 'PL', currency: '%', symbols: { fred: 'IRLTLT01PLM156N', stooq: '10ply.b' }, demoBase: 5.3, demoDailyVol: 0.01 }),
  I({ id: 'UK10Y', name: 'Rentowność W. Brytania 10L (dane miesięczne)', kind: 'yield', market: 'EU', currency: '%', symbols: { fred: 'IRLTLT01GBM156N', stooq: '10uky.b' }, demoBase: 4.5, demoDailyVol: 0.012 }),
  // --- Akcje (kandydaci do watchlisty; dostępność w Revolut do potwierdzenia ręcznie) ---
  I({ id: 'NVDA', name: 'NVIDIA', kind: 'stock', market: 'US', currency: 'USD', sector: 'Technologia', symbols: { twelvedata: 'NVDA', finnhub: 'NVDA', massive: 'NVDA', stooq: 'nvda.us' }, demoBase: 140, demoDailyVol: 0.026 }),
  I({ id: 'PLTR', name: 'Palantir', kind: 'stock', market: 'US', currency: 'USD', sector: 'Technologia', symbols: { twelvedata: 'PLTR', finnhub: 'PLTR', massive: 'PLTR', stooq: 'pltr.us' }, demoBase: 75, demoDailyVol: 0.035 }),
  I({ id: 'XOM', name: 'Exxon Mobil', kind: 'stock', market: 'US', currency: 'USD', sector: 'Energia', symbols: { twelvedata: 'XOM', finnhub: 'XOM', massive: 'XOM', stooq: 'xom.us' }, demoBase: 110, demoDailyVol: 0.014 }),
  I({ id: 'CVX', name: 'Chevron', kind: 'stock', market: 'US', currency: 'USD', sector: 'Energia', symbols: { twelvedata: 'CVX', finnhub: 'CVX', massive: 'CVX', stooq: 'cvx.us' }, demoBase: 150, demoDailyVol: 0.014 }),
  I({ id: 'MSFT', name: 'Microsoft', kind: 'stock', market: 'US', currency: 'USD', sector: 'Technologia', symbols: { twelvedata: 'MSFT', finnhub: 'MSFT', massive: 'MSFT', stooq: 'msft.us' }, demoBase: 430, demoDailyVol: 0.014 }),
  I({ id: 'AAPL', name: 'Apple', kind: 'stock', market: 'US', currency: 'USD', sector: 'Technologia', symbols: { twelvedata: 'AAPL', finnhub: 'AAPL', massive: 'AAPL', stooq: 'aapl.us' }, demoBase: 230, demoDailyVol: 0.015 }),
  I({ id: 'AMZN', name: 'Amazon', kind: 'stock', market: 'US', currency: 'USD', sector: 'Konsumpcyjne cykliczne', symbols: { twelvedata: 'AMZN', finnhub: 'AMZN', massive: 'AMZN', stooq: 'amzn.us' }, demoBase: 200, demoDailyVol: 0.018 }),
  I({ id: 'TSM', name: 'TSMC (ADR)', kind: 'stock', market: 'ASIA', currency: 'USD', sector: 'Technologia', symbols: { twelvedata: 'TSM', finnhub: 'TSM', massive: 'TSM', stooq: 'tsm.us' }, demoBase: 190, demoDailyVol: 0.021 }),
  I({ id: 'ASML', name: 'ASML (ADR)', kind: 'stock', market: 'EU', currency: 'USD', sector: 'Technologia', symbols: { twelvedata: 'ASML', finnhub: 'ASML', massive: 'ASML', stooq: 'asml.us' }, demoBase: 700, demoDailyVol: 0.02 }),
  I({ id: 'SAP.DE', name: 'SAP', kind: 'stock', market: 'EU', currency: 'EUR', sector: 'Technologia', symbols: { twelvedata: 'SAP|XETR', finnhub: 'SAP.DE', stooq: 'sap.de', eodhd: 'SAP.XETRA' }, demoBase: 230, demoDailyVol: 0.015 }),
  I({ id: '7203.T', name: 'Toyota Motor', kind: 'stock', market: 'JP', currency: 'JPY', sector: 'Motoryzacja', symbols: { twelvedata: '7203|XTKS', finnhub: '7203.T', stooq: '7203.jp' }, demoBase: 2800, demoDailyVol: 0.014 }),
  I({ id: '6758.T', name: 'Sony Group', kind: 'stock', market: 'JP', currency: 'JPY', sector: 'Elektronika użytkowa', symbols: { twelvedata: '6758|XTKS', finnhub: '6758.T', stooq: '6758.jp' }, demoBase: 3400, demoDailyVol: 0.016 }),
  I({ id: '0700.HK', name: 'Tencent', kind: 'stock', market: 'ASIA', currency: 'HKD', sector: 'Usługi komunikacyjne', symbols: { twelvedata: '0700|XHKG', finnhub: '0700.HK', stooq: '700.hk', eodhd: '0700.HK' }, demoBase: 500, demoDailyVol: 0.018 }),
  I({ id: '005930.KS', name: 'Samsung Electronics', kind: 'stock', market: 'ASIA', currency: 'KRW', sector: 'Technologia', symbols: { twelvedata: '005930|XKRX', finnhub: '005930.KS', eodhd: '005930.KO' }, demoBase: 70000, demoDailyVol: 0.016 }),
  I({ id: 'PKN.WA', name: 'Orlen', kind: 'stock', market: 'PL', currency: 'PLN', sector: 'Energia', symbols: { twelvedata: 'PKN|XWAR', stooq: 'pkn', eodhd: 'PKN.WAR' }, demoBase: 75, demoDailyVol: 0.014 }),
  I({ id: 'PKO.WA', name: 'PKO BP', kind: 'stock', market: 'PL', currency: 'PLN', sector: 'Finanse', symbols: { stooq: 'pko', eodhd: 'PKO.WAR' }, demoBase: 80, demoDailyVol: 0.016 }),
  I({ id: 'PZU.WA', name: 'PZU', kind: 'stock', market: 'PL', currency: 'PLN', sector: 'Finanse', symbols: { stooq: 'pzu', eodhd: 'PZU.WAR' }, demoBase: 60, demoDailyVol: 0.016 }),
  I({ id: 'KGH.WA', name: 'KGHM', kind: 'stock', market: 'PL', currency: 'PLN', sector: 'Materiały', symbols: { stooq: 'kgh', eodhd: 'KGH.WAR' }, demoBase: 150, demoDailyVol: 0.016 }),
  I({ id: 'CDR.WA', name: 'CD Projekt', kind: 'stock', market: 'PL', currency: 'PLN', sector: 'Usługi komunikacyjne', symbols: { stooq: 'cdr', eodhd: 'CDR.WAR' }, demoBase: 240, demoDailyVol: 0.016 }),
  // --- ETF-y sektorowe USA (mapa sektorów) ---
  ...(
    [
      ['XLK', 'Technologia', 230],
      ['XLF', 'Finanse', 52],
      ['XLE', 'Energia', 90],
      ['XLV', 'Ochrona zdrowia', 145],
      ['XLY', 'Konsumpcyjne cykliczne', 220],
      ['XLP', 'Konsumpcyjne podstawowe', 80],
      ['XLI', 'Przemysł', 145],
      ['XLU', 'Użyteczność publiczna', 80],
      ['XLB', 'Materiały', 90],
      ['XLRE', 'Nieruchomości', 42],
      ['XLC', 'Usługi komunikacyjne', 100],
    ] as const
  ).map(([sym, sector, base]) => I({ id: sym, name: `Sektor: ${sector}`, kind: 'etf', market: 'US', currency: 'USD', sector, symbols: { twelvedata: sym, finnhub: sym, massive: sym, stooq: `${sym.toLowerCase()}.us` }, demoBase: base, demoDailyVol: 0.011 })),
];

const BY_ID = new Map(CATALOG.map((i) => [i.id, i]));
export const getInstrument = (id: string): Instrument | undefined => BY_ID.get(id);

export const SECTOR_ETFS = CATALOG.filter((i) => i.kind === 'etf');
export const DASHBOARD_IDS = ['^GSPC', '^IXIC', '^DJI', '^N225', '^GDAXI', 'WIG20', 'XAU/USD', 'XAG/USD', 'WTI', 'BTC/USD', 'USD/PLN', 'EUR/PLN', 'USD/JPY', 'VIX', 'US10Y'];
export const DEFAULT_WATCHLIST = ['NVDA', 'MSFT', 'TSM', 'ASML', 'SAP.DE', '7203.T', '6758.T', '0700.HK', '005930.KS', 'AAPL', 'AMZN', 'PKN.WA', 'PKO.WA', 'PZU.WA', 'KGH.WA', 'CDR.WA'];

export const SYMBOL_RE = /^[A-Za-z0-9.^=/\-]{1,20}$/;

/** Ile PLN za 1 jednostkę waluty — jako lista instrumentów FX potrzebnych do wyceny (przez USD). */
export function fxLegsFor(currency: string): string[] {
  switch (currency) {
    case 'PLN': return [];
    case 'USD': return ['USD/PLN'];
    case 'EUR': return ['EUR/PLN'];
    case 'JPY': return ['USD/PLN', 'USD/JPY'];
    case 'HKD': return ['USD/PLN', 'USD/HKD'];
    case 'KRW': return ['USD/PLN', 'USD/KRW'];
    default: return [];
  }
}

export function fxToPLN(currency: string, rates: Record<string, number | undefined>): number | null {
  if (currency === 'PLN') return 1;
  if (currency === 'USD') return rates['USD/PLN'] ?? null;
  if (currency === 'EUR') return rates['EUR/PLN'] ?? null;
  const usdPln = rates['USD/PLN'];
  const usdCcy = rates[`USD/${currency}`];
  return usdPln && usdCcy ? usdPln / usdCcy : null;
}
