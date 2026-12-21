import type { Candle, DataMode, Instrument, Interval, Quote } from '../types';

export type ProviderId = 'demo' | 'twelvedata' | 'finnhub' | 'massive' | 'stooq' | 'nbp' | 'ecb' | 'fred' | 'coinbase' | 'goldapi' | 'cboe' | 'treasury' | 'eodhd';

/** Interfejs adaptera dostawcy notowań. Dostawców można wymieniać bez zmian w reszcie aplikacji. */
export interface MarketProvider {
  id: ProviderId;
  label: string;
  mode: DataMode;
  /** true = źródło podaje tylko kurs zamknięcia/fixing (bez O/H/L i wolumenu). */
  closeOnly?: boolean;
  supportsQuote(inst: Instrument): boolean;
  supportsCandles(inst: Instrument, interval: Interval): boolean;
  getQuote(inst: Instrument): Promise<Quote>;
  getCandles(inst: Instrument, interval: Interval, bars: number): Promise<Candle[]>;
}
