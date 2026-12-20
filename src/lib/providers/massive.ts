// Adapter Massive (dawniej Polygon.io) — https://massive.com/docs. Darmowy plan: 5 zapytań/min, dane dzienne (EOD), 2 lata historii.
// Dane akcji USA; indeksy/FX/krypto są osobnymi subskrypcjami. Adapter obsługuje tylko świece dzienne/tygodniowe/miesięczne.
import type { Candle, Instrument, Interval, Quote } from '../types';
import { ProviderError, RateLimiter, fetchJson } from '../http';
import type { MarketProvider } from './types';

const BASE = 'https://api.massive.com';
const MULT: Partial<Record<Interval, [number, string]>> = { '1d': [1, 'day'], '1w': [1, 'week'], '1mo': [1, 'month'] };

export function parseAggs(json: any): Candle[] {
  if (json?.status === 'ERROR' || json?.error) throw new ProviderError(String(json.error ?? json.message ?? 'Błąd Massive').slice(0, 300), 'massive', 'bad_response');
  const res = json?.results;
  if (!Array.isArray(res)) return [];
  return res.map((r: any) => ({ t: +r.t, o: +r.o, h: +r.h, l: +r.l, c: +r.c, v: +(r.v ?? 0) })).filter((c: Candle) => [c.t, c.o, c.h, c.l, c.c].every(Number.isFinite));
}

export function makeMassive(opts: { key: string; limiter: RateLimiter }): MarketProvider {
  const headers = { Authorization: `Bearer ${opts.key}` };
  const aggs = async (inst: Instrument, interval: Interval, bars: number) => {
    const r = opts.limiter.tryAcquire(1);
    if (!r.ok) throw new ProviderError(`Lokalny limit zapytań Massive — spróbuj za ~${r.retryAfterSec}s.`, 'massive', 'rate_limited');
    const [m, span] = MULT[interval]!;
    const days = interval === '1d' ? Math.ceil(bars * 1.6) + 10 : interval === '1w' ? bars * 7 + 14 : bars * 31 + 31;
    const to = new Date();
    const from = new Date(to.getTime() - days * 86400000);
    const url = `${BASE}/v2/aggs/ticker/${encodeURIComponent(inst.symbols.massive!)}/range/${m}/${span}/${from.toISOString().slice(0, 10)}/${to.toISOString().slice(0, 10)}?adjusted=true&sort=asc&limit=5000`;
    return parseAggs(await fetchJson(url, { provider: 'massive', headers })).slice(-bars);
  };
  return {
    id: 'massive', label: 'Massive (Polygon.io)', mode: 'live',
    supportsQuote: (i) => !!i.symbols.massive,
    supportsCandles: (i, iv) => !!i.symbols.massive && !!MULT[iv],
    async getQuote(inst): Promise<Quote> {
      const c = await aggs(inst, '1d', 5);
      if (c.length < 2) throw new ProviderError('Massive: za mało danych dziennych do wyliczenia zmiany.', 'massive', 'not_found');
      const last = c[c.length - 1], prev = c[c.length - 2];
      return { id: inst.id, price: last.c, prevClose: prev.c, change: last.c - prev.c, changePct: ((last.c - prev.c) / prev.c) * 100, currency: inst.currency, asOf: last.t, mode: 'live', source: 'massive', delayed: true };
    },
    getCandles: (inst, interval, bars) => aggs(inst, interval, bars),
  };
}
