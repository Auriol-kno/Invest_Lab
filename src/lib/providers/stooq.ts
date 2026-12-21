// Adapter Stooq (https://stooq.com) — dzienne OHLCV: GPW, Xetra, Tokio, Hongkong, USA, indeksy, surowce.
// Klucz jest opcjonalny: Stooq bywa, że żąda DARMOWEGO klucza (strona ?get_apikey, kod z obrazka), a bywa, że
// wydaje CSV bez niego. Sprawdzone 21.12.2026: przeglądarka domowa dostaje CSV bez klucza, ale serwer Vercela 403.
// Dlatego adapter włącza się tylko po ustawieniu STOOQ_API_KEY i jest niepotwierdzony na Vercelu.
// Użytek własny; dzienny limit pobrań nie jest publicznie podany, dlatego wyniki trzymamy w cache godzinę.
import { ProviderError, TtlCache, fetchText } from '../http';
import type { Candle } from '../types';
import { daysAgo, isoDay, makeDaily } from './daily';

export function parseStooqCsv(csv: string, hasKey = true): Candle[] {
  const lines = csv.trim().split(/\r?\n/);
  const head = lines[0] ?? '';
  if (/apikey/i.test(csv.slice(0, 600)) && !/^Date,/i.test(head)) throw hasKey ? new ProviderError('Stooq odrzucił klucz.', 'stooq', 'auth') : new ProviderError('Stooq wymaga klucza.', 'stooq', 'no_key');
  if (/limit/i.test(head)) throw new ProviderError('Wyczerpano dzienny limit pobrań Stooq.', 'stooq', 'rate_limited');
  if (/^(no data|brak danych)/i.test(head)) throw new ProviderError('Stooq: brak danych dla symbolu.', 'stooq', 'not_found');
  if (!/^Date,Open,High,Low,Close/i.test(head)) throw new ProviderError('Stooq: nieoczekiwany format odpowiedzi.', 'stooq', 'bad_response');
  return lines.slice(1)
    .map((l) => { const [d, o, h, lo, c, v] = l.split(','); return { t: Date.parse(`${d}T00:00:00Z`), o: +o, h: +h, l: +lo, c: +c, v: Number(v) || 0 }; })
    .filter((x) => [x.t, x.o, x.h, x.l, x.c].every(Number.isFinite) && x.c > 0)
    .sort((a, b) => a.t - b.t);
}

export const makeStooq = (key: string | undefined, cache: TtlCache) => makeDaily({
  id: 'stooq', label: 'Stooq', closeOnly: false, cache, steps: [450, 2600], ttlMs: 3_600_000,
  supports: (i) => !!i.symbols.stooq,
  load: async (i, days) => parseStooqCsv(await fetchText(
    `https://stooq.com/q/d/l/?s=${encodeURIComponent(i.symbols.stooq!)}&d1=${daysAgo(days).replace(/-/g, '')}&d2=${isoDay(Date.now()).replace(/-/g, '')}&i=d${key ? `&apikey=${encodeURIComponent(key)}` : ''}`,
    { provider: 'stooq', timeoutMs: 12_000, headers: { 'User-Agent': 'InvestLab/0.2 (+https://github.com/Auriol-kno/Invest_Lab)' } }), !!key),
});
