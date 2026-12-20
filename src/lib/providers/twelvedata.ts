// Adapter Twelve Data (https://twelvedata.com/docs). Klucz tylko po stronie serwera.
// Darmowy plan Basic: 8 kredytów/min i 800/dzień, licencja do ewaluacji (nie do komercyjnego wyświetlania).
// UWAGA: adapter został napisany wg dokumentacji i przetestowany na odpowiedziach przykładowych (tests/providers.test.ts);
// nie był uruchomiony na żywym API, bo w środowisku budowy nie było klucza ani dostępu do sieci.
import type { Candle, Instrument, Interval, Quote } from '../types';
import { ProviderError, RateLimiter, fetchJson } from '../http';
import type { MarketProvider } from './types';

const BASE = 'https://api.twelvedata.com';
const IV: Record<Interval, string> = { '15min': '15min', '1h': '1h', '1d': '1day', '1w': '1week', '1mo': '1month' };

export function splitSymbol(sym: string): { symbol: string; mic?: string } {
  const [symbol, mic] = sym.split('|');
  return { symbol, mic };
}

export function parseTimeSeries(json: any, provider = 'twelvedata'): Candle[] {
  if (json?.status === 'error') {
    const code = Number(json.code);
    throw new ProviderError(String(json.message ?? 'Błąd Twelve Data').slice(0, 300), provider, code === 429 ? 'rate_limited' : code === 401 ? 'auth' : code === 403 ? 'plan' : code === 404 ? 'not_found' : 'bad_response', code || undefined);
  }
  if (!Array.isArray(json?.values)) throw new ProviderError('Brak pola "values" w odpowiedzi Twelve Data.', provider, 'bad_response');
  const toMs = (s: string) => Date.parse(s.length <= 10 ? `${s}T00:00:00Z` : `${s.replace(' ', 'T')}Z`);
  const out: Candle[] = json.values
    .map((v: any) => ({ t: toMs(String(v.datetime)), o: +v.open, h: +v.high, l: +v.low, c: +v.close, v: v.volume === undefined ? 0 : +v.volume }))
    .filter((c: Candle) => [c.t, c.o, c.h, c.l, c.c].every(Number.isFinite));
  return out.sort((a, b) => a.t - b.t);
}

export function parseQuote(json: any, inst: Instrument, provider = 'twelvedata'): Quote {
  if (json?.status === 'error') {
    const code = Number(json.code);
    throw new ProviderError(String(json.message ?? 'Błąd Twelve Data').slice(0, 300), provider, code === 429 ? 'rate_limited' : code === 403 ? 'plan' : code === 401 ? 'auth' : 'bad_response', code || undefined);
  }
  const price = +json?.close, prev = +json?.previous_close;
  if (!Number.isFinite(price) || !Number.isFinite(prev)) throw new ProviderError('Niepełna odpowiedź /quote Twelve Data.', provider, 'bad_response');
  const ts = Number(json.timestamp);
  return { id: inst.id, price, prevClose: prev, change: price - prev, changePct: prev ? ((price - prev) / prev) * 100 : 0, currency: json.currency ?? inst.currency, asOf: Number.isFinite(ts) && ts > 0 ? ts * 1000 : Date.now(), mode: 'live', source: 'twelvedata' };
}

export function makeTwelveData(opts: { key: string; limiter: RateLimiter }): MarketProvider {
  const url = (path: string, inst: Instrument, extra: Record<string, string | number>) => {
    const { symbol, mic } = splitSymbol(inst.symbols.twelvedata!);
    const p = new URLSearchParams({ symbol, ...(mic ? { mic_code: mic } : {}), ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [k, String(v)])), apikey: opts.key });
    return `${BASE}${path}?${p.toString()}`;
  };
  const acquire = (cost = 1) => {
    const r = opts.limiter.tryAcquire(cost);
    if (!r.ok) throw new ProviderError(r.reason === 'day' ? 'Wyczerpano dzienny limit kredytów Twelve Data (ochrona planu).' : `Lokalny limit zapytań Twelve Data — spróbuj za ~${r.retryAfterSec}s.`, 'twelvedata', 'rate_limited');
  };
  return {
    id: 'twelvedata', label: 'Twelve Data', mode: 'live',
    supportsQuote: (i) => !!i.symbols.twelvedata,
    supportsCandles: (i) => !!i.symbols.twelvedata,
    async getQuote(inst) {
      acquire(1);
      return parseQuote(await fetchJson(url('/quote', inst, {}), { provider: 'twelvedata' }), inst);
    },
    async getCandles(inst, interval, bars) {
      acquire(1);
      const json = await fetchJson(url('/time_series', inst, { interval: IV[interval], outputsize: Math.min(bars, 5000), order: 'DESC' }), { provider: 'twelvedata' });
      return parseTimeSeries(json).slice(-bars);
    },
  };
}
