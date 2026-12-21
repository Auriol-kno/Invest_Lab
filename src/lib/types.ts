// Wspólne typy domenowe Invest Lab.

export type DataMode = 'demo' | 'live';
export type Interval = '15min' | '1h' | '1d' | '1w' | '1mo';

/** Świeca OHLCV. t = znacznik czasu w ms (UTC). */
export interface Candle {
  t: number;
  o: number;
  h: number;
  l: number;
  c: number;
  v: number;
}

export type Kind = 'stock' | 'index' | 'fx' | 'commodity' | 'crypto' | 'volatility' | 'yield' | 'etf';
export type Market = 'US' | 'EU' | 'PL' | 'JP' | 'ASIA' | 'GLOBAL';

/** Instrument z katalogu. Mapowanie symboli per dostawca bywa inne — patrz docs/DATA_PROVIDERS.md. */
export interface Instrument {
  id: string; // identyfikator wewnętrzny, np. "NVDA", "^GSPC", "USD/PLN"
  name: string;
  kind: Kind;
  market: Market;
  currency: string; // waluta notowania
  sector?: string;
  symbols: { twelvedata?: string; finnhub?: string; massive?: string; stooq?: string; fred?: string; nbp?: string; coinbase?: string; goldapi?: string; cboe?: string; treasury?: string; /** Kilka kandydatów rozdziela „|”. */ eodhd?: string };
  /** Parametry generatora DEMO (syntetyczne — NIE są notowaniami). */
  demoBase: number;
  demoDailyVol: number; // dzienne odchylenie std (ułamek)
}

export interface Quote {
  id: string;
  price: number;
  /** null = źródło podaje samą cenę, bez poprzedniego zamknięcia. */
  prevClose: number | null;
  change: number | null;
  changePct: number | null;
  currency: string;
  asOf: number; // ms
  mode: DataMode;
  source: string;
  delayed?: boolean;
}

export interface DataEnvelope<T> {
  mode: DataMode;
  source: string;
  fetchedAt: number;
  data: T;
  notice?: string;
  sourceLabel?: string;
  /** true = tylko kursy zamknięcia (bez O/H/L i wolumenu). */
  closeOnly?: boolean;
}

export type Bias = 'bullish' | 'bearish' | 'neutral';

export interface NewsItem {
  id: string;
  title: string;
  summary?: string;
  url?: string;
  source: string;
  publishedAt: number; // ms
  detectedAt: number; // ms — kiedy Invest Lab pobrał wiadomość
  latencySec: number; // detectedAt - publishedAt (rzeczywiste opóźnienie wykrycia)
  mode: DataMode;
  relatedSymbols: string[];
  relatedSectors: string[];
  /** Fakt vs interpretacja: poniższe pola są heurystyką regułową albo AI — nie faktem. */
  interpretation: {
    by: 'rules' | 'ai' | 'none';
    direction: Bias | 'unknown';
    importance: 1 | 2 | 3 | 4 | 5;
    uncertainty: 'niska' | 'średnia' | 'wysoka';
    mechanism: string;
  };
  marketReaction?: { symbol: string; changePctAfter?: number; note: string };
  groupId?: string;
  groupSize?: number;
  alsoReportedBy?: string[];
}
