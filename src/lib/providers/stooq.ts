// Adapter Stooq (https://stooq.com) — dzienne OHLCV: GPW, Xetra, Tokio, Hongkong, USA, indeksy, surowce.
// Od marca 2026 pobieranie CSV wymaga DARMOWEGO klucza (strona ?get_apikey, przepisanie kodu z obrazka).
// Użytek własny; dzienny limit pobrań nie jest publicznie podany, dlatego wyniki trzymamy w cache godzinę.
// UWAGA: adapter niezweryfikowany na żywo (brak klucza przy budowie).
import { ProviderError, TtlCache, fetchText } from '../http';
import type { Candle } from '../types';
import { daysAgo, isoDay, makeDaily } from './daily';

export function parseStooqCsv(csv: string): Candle[] {
  const lines = csv.trim().split(/\r?\n/);
  const head = lines[0] ?? '';
  if (/apikey/i.test(csv.slice(0, 600)) && !/^Date,/i.test(head)) throw new ProviderError('Stooq odrzucił klucz lub go brakuje.', 'stooq', 'auth');
  if (/limit/i.test(head)) throw new ProviderError('Wyczerpano dzienny limit pobrań Stooq.', 'stooq', 'rate_limited');
  if (/^(no data|brak danych)/i.test(head)) throw new ProviderError('Stooq: brak danych dla symbolu.', 'stooq', 'not_found');
  if (!/^Date,Open,High,Low,Close/i.test(head)) throw new ProviderError('Stooq: nieoczekiwany format odpowiedzi.', 'stooq', 'bad_response');
  return lines.slice(1)
    .map((l) => { const [d, o, h, lo, c, v] = l.split(','); return { t: Date.parse(`${d}T00:00:00Z`), o: +o, h: +h, l: +lo, c: +c, v: Number(v) || 0 }; })
    .filter((x) => [x.t, x.o, x.h, x.l, x.c].every(Number.isFinite) && x.c > 0)
    .sort((a, b) => a.t - b.t);
}

export const makeStooq = (key: string, cache: TtlCache) => makeDaily({
  id: 'stooq', label: 'Stooq', closeOnly: false, cache, steps: [450, 2600], ttlMs: 3_600_000,
  supports: (i) => !!i.symbols.stooq,
  load: async (i, days) => parseStooqCsv(await fetchText(
    `https://stooq.com/q/d/l/?s=${encodeURIComponent(i.symbols.stooq!)}&d1=${daysAgo(days).replace(/-/g, '')}&d2=${isoDay(Date.now()).replace(/-/g, '')}&i=d&apikey=${encodeURIComponent(key)}`,
    { provider: 'stooq', timeoutMs: 12_000 })),
});
