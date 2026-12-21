// Adapter Finnhub (https://finnhub.io/docs/api). Darmowy plan: ~60 zapytań/min, licencja użytku osobistego.
// Świece akcji (/stock/candle) wymagają planu płatnego — adapter zgłasza to wprost (kod 'plan'), nie udaje danych.
import type { Candle, Instrument, Interval, Quote } from '../types';
import { ProviderError, fetchJson } from '../http';
import type { MarketProvider } from './types';

const BASE = 'https://finnhub.io/api/v1';

export function parseFinnhubQuote(json: any, inst: Instrument): Quote {
  const price = +json?.c, prev = +json?.pc;
  if (!Number.isFinite(price) || price === 0 || !Number.isFinite(prev)) throw new ProviderError('Finnhub: brak notowania dla symbolu (cena 0 lub brak pól).', 'finnhub', 'not_found');
  const t = +json.t;
  return { id: inst.id, price, prevClose: prev, change: price - prev, changePct: prev ? ((price - prev) / prev) * 100 : 0, currency: inst.currency, asOf: t > 0 ? t * 1000 : Date.now(), mode: 'live', source: 'finnhub' };
}

export function makeFinnhub(opts: { key: string }): MarketProvider {
  return {
    id: 'finnhub', label: 'Finnhub', mode: 'live',
    supportsQuote: (i) => !!i.symbols.finnhub && i.currency === 'USD' && (i.kind === 'stock' || i.kind === 'etf') /* darmowy plan: tylko giełdy USA */,
    supportsCandles: () => false,
    async getQuote(inst) {
      const url = `${BASE}/quote?symbol=${encodeURIComponent(inst.symbols.finnhub!)}`;
      return parseFinnhubQuote(await fetchJson(url, { provider: 'finnhub', headers: { 'X-Finnhub-Token': opts.key } }), inst);
    },
    async getCandles(_inst: Instrument, _interval: Interval, _bars: number): Promise<Candle[]> {
      throw new ProviderError('Finnhub: świece akcji wymagają planu płatnego (403 na planie darmowym).', 'finnhub', 'plan');
    },
  };
}

export interface RawFinnhubNews { id?: number; headline: string; summary?: string; url?: string; source?: string; datetime: number; related?: string }

export async function fetchFinnhubCompanyNews(symbol: string, key: string, fromISO: string, toISO: string): Promise<RawFinnhubNews[]> {
  const url = `${BASE}/company-news?symbol=${encodeURIComponent(symbol)}&from=${fromISO}&to=${toISO}`;
  const json = await fetchJson<RawFinnhubNews[]>(url, { provider: 'finnhub', headers: { 'X-Finnhub-Token': key } });
  if (!Array.isArray(json)) throw new ProviderError('Finnhub: nieoczekiwany format newsów.', 'finnhub', 'bad_response');
  return json;
}
