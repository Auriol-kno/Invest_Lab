// Adapter EODHD (https://eodhd.com) — GPW, Xetra, Hongkong, Korea i indeksy; dane po zamknięciu sesji.
// Darmowy plan: 20 zapytań/dzień, 1 rok historii, użytek osobisty. Każde zapytanie liczy się do limitu, także 404,
// dlatego cały rok pobieramy raz na dobę i trzymamy we wspólnym cache; odmowy też są zapamiętywane.
import { ProviderError, TtlCache, fetchJson } from '../http';
import { sharedGet, sharedSet } from '../sharedCache';
import type { Candle } from '../types';
import { daysAgo, makeDaily } from './daily';

type Row = [t: number, o: number, h: number, l: number, c: number, v: number];
type Saved = { rows: Row[] } | { miss: 'not_found' | 'plan' | 'rate_limited' };

export function parseEodhd(j: any): Candle[] {
  if (!Array.isArray(j)) throw new ProviderError('EODHD: nieoczekiwany format odpowiedzi.', 'eodhd', 'bad_response');
  return j
    .map((r: any) => ({ t: Date.parse(`${r.date}T00:00:00Z`), o: +r.open, h: +r.high, l: +r.low, c: +r.close, v: Number(r.volume) || 0 }))
    .filter((x) => [x.t, x.o, x.h, x.l, x.c].every(Number.isFinite) && x.c > 0)
    .sort((a, b) => a.t - b.t);
}

/** Sekundy do najbliższej 19:30 UTC — po zamknięciu giełd w Europie i publikacji danych dziennych. */
export function secondsToRefresh(now = Date.now()): number {
  const d = new Date(now);
  let next = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), 19, 30);
  if (next - now < 60_000) next += 86_400_000;
  return Math.round((next - now) / 1000);
}

const missError = (m: 'not_found' | 'plan' | 'rate_limited') =>
  new ProviderError(m === 'rate_limited' ? 'Wyczerpano dzienny limit EODHD (20 zapytań) — dane wrócą jutro.' : 'EODHD nie udostępnia tego symbolu na darmowym planie.', 'eodhd', m);

async function loadSymbol(key: string, symbol: string): Promise<Candle[]> {
  const ck = `eodhd:v1:${symbol}`;
  const hit = await sharedGet<Saved>(ck);
  if (hit && 'rows' in hit) return hit.rows.map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }));
  if (hit) throw missError(hit.miss);
  try {
    const c = parseEodhd(await fetchJson(`https://eodhd.com/api/eod/${encodeURIComponent(symbol)}?fmt=json&period=d&from=${daysAgo(364)}&api_token=${encodeURIComponent(key)}`, { provider: 'eodhd', retries: 0, timeoutMs: 12_000 }));
    if (!c.length) throw new ProviderError('EODHD: brak danych dla symbolu.', 'eodhd', 'not_found');
    await sharedSet(ck, { rows: c.map((x): Row => [x.t, x.o, x.h, x.l, x.c, x.v]) } satisfies Saved, secondsToRefresh());
    return c;
  } catch (e) {
    if (!(e instanceof ProviderError)) throw e;
    const miss = e.status === 402 || e.code === 'rate_limited' ? 'rate_limited' : e.code === 'not_found' || e.code === 'plan' ? e.code : null;
    if (!miss) throw e;
    // Limit odnawia się o północy GMT, więc blokadę limitu trzymamy krócej niż „brak symbolu".
    await sharedSet(ck, { miss } satisfies Saved, miss === 'rate_limited' ? 1800 : 7 * 86_400);
    throw missError(miss);
  }
}

export const makeEodhd = (key: string, cache: TtlCache) => makeDaily({
  id: 'eodhd', label: 'EODHD', closeOnly: false, cache, steps: [100_000], // zawsze jedno zapytanie o pełny dostępny rok
  supports: (i) => !!i.symbols.eodhd,
  async load(i) {
    let err: unknown;
    for (const s of i.symbols.eodhd!.split('|')) {
      try { return await loadSymbol(key, s); } catch (e) { err = e; if (!(e instanceof ProviderError && e.code === 'not_found')) break; }
    }
    throw err;
  },
});
