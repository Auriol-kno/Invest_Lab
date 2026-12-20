import type { Candle, DataMode, Instrument, Interval, Quote } from '../types';

/** Interfejs adaptera dostawcy notowań. Dostawców można wymieniać bez zmian w reszcie aplikacji. */
export interface MarketProvider {
  id: 'demo' | 'twelvedata' | 'finnhub' | 'massive';
  label: string;
  mode: DataMode;
  supportsQuote(inst: Instrument): boolean;
  supportsCandles(inst: Instrument, interval: Interval): boolean;
  getQuote(inst: Instrument): Promise<Quote>;
  getCandles(inst: Instrument, interval: Interval, bars: number): Promise<Candle[]>;
}
