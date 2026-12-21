// Darmowe źródła działające BEZ klucza API:
//  • NBP (api.nbp.pl) — średnie kursy tabeli A i cena złota; publikacja raz dziennie,
//  • Frankfurter (api.frankfurter.dev) — kursy referencyjne EBC; raz dziennie,
//  • Cboe — VIX i S&P 500, oficjalne pliki historyczne; Departament Skarbu USA — rentowność 10L,
//  • Coinbase Exchange — kryptowaluty na żywo ze świecami OHLCV,
//  • gold-api.com — bieżąca cena srebra (bez historii).
// Dodatkowo FRED: indeksy USA, Nikkei, ropa WTI — wymaga darmowego klucza.
import { ProviderError, TtlCache, fetchJson, fetchText } from '../http';
import type { Candle, Instrument, Interval, Quote } from '../types';
import { aggregate, closeCandle, daysAgo, daysFor, isoDay, makeDaily } from './daily';
import type { MarketProvider } from './types';

const DAY = 86_400_000;
const UA = { 'User-Agent': 'InvestLab/0.2 (+https://github.com/Auriol-kno/Invest_Lab)' };
const OZ = 31.1034768; // gramów w uncji trojańskiej
const clean = (c: Candle[]) => c.filter((x) => Number.isFinite(x.t) && Number.isFinite(x.c) && x.c > 0).sort((a, b) => a.t - b.t);

// --- NBP --------------------------------------------------------------------------------------------
/** NBP pozwala pytać o maks. 93 dni naraz — dzielimy zakres na kawałki. */
export function nbpChunks(days: number, now = Date.now()): [string, string][] {
  const out: [string, string][] = [];
  for (let end = now, left = days; left > 0; left -= 90, end -= 90 * DAY) out.push([isoDay(end - (Math.min(left, 90) - 1) * DAY), isoDay(end)]);
  return out;
}
async function nbpRange<T>(path: string, days: number): Promise<T[]> {
  return Promise.all(nbpChunks(days).map(([a, b]) => fetchJson<T>(`https://api.nbp.pl/api/${path}/${a}/${b}/?format=json`, { provider: 'nbp', headers: UA })));
}
const nbpRates = async (code: string, days: number): Promise<Candle[]> =>
  clean((await nbpRange<any>(`exchangerates/rates/a/${code}`, days)).flatMap((r) => (r?.rates ?? []).map((x: any) => closeCandle(x.effectiveDate, +x.mid))));

/** Cena złota NBP (PLN/g) przeliczona na USD/uncję ostatnim kursem USD sprzed dnia publikacji. */
export function goldToUsdOz(gold: { data: string; cena: number }[], usd: Candle[]): Candle[] {
  return clean(gold.map((g) => {
    const t = Date.parse(`${g.data}T00:00:00Z`);
    const fx = [...usd].reverse().find((x) => x.t < t);
    return closeCandle(g.data, fx ? (g.cena * OZ) / fx.c : NaN);
  }));
}
export const makeNbp = (cache: TtlCache): MarketProvider => makeDaily({
  id: 'nbp', label: 'NBP', closeOnly: true, cache, steps: [14, 90, 450],
  supports: (i) => !!i.symbols.nbp,
  async load(i, days) {
    if (i.symbols.nbp !== 'gold') return nbpRates(i.symbols.nbp!, days);
    const [gold, usd] = await Promise.all([nbpRange<{ data: string; cena: number }[]>('cenyzlota', days), nbpRates('usd', days + 10)]);
    return goldToUsdOz(gold.flat(), usd);
  },
});

// --- Frankfurter / EBC -----------------------------------------------------------------------------------
export function parseFrankfurter(json: any, quote: string): Candle[] {
  if (!json?.rates) throw new ProviderError('Brak pola "rates" w odpowiedzi.', 'ecb', 'bad_response');
  return clean(Object.entries<any>(json.rates).map(([d, r]) => closeCandle(d, +r?.[quote])));
}
export const makeEcb = (cache: TtlCache): MarketProvider => makeDaily({
  id: 'ecb', label: 'EBC (Frankfurter)', closeOnly: true, cache, steps: [14, 90, 450, 2600],
  supports: (i) => i.kind === 'fx',
  async load(i, days) {
    const [base, quote] = i.id.split('/');
    return parseFrankfurter(await fetchJson(`https://api.frankfurter.dev/v1/${daysAgo(days)}..?base=${base}&symbols=${quote}`, { provider: 'ecb', headers: UA }), quote);
  },
});

// --- FRED (oficjalne API, darmowy klucz) --------------------------------------------------------------------
// Publiczny eksport CSV (fredgraph.csv) odrzuca zapytania z serwerów Vercela (403), dlatego używamy API z kluczem.
export function parseFred(j: any): Candle[] {
  if (!Array.isArray(j?.observations)) throw new ProviderError('FRED: nieoczekiwany format odpowiedzi.', 'fred', 'bad_response');
  return clean(j.observations.map((o: any) => closeCandle(o.date, o.value === '.' || o.value === '' ? NaN : Number(o.value))));
}
export const makeFred = (key: string, cache: TtlCache): MarketProvider => makeDaily({
  id: 'fred', label: 'FRED', closeOnly: true, cache, steps: [450, 2600],
  supports: (i) => !!i.symbols.fred,
  load: async (i, days) => parseFred(await fetchJson(`https://api.stlouisfed.org/fred/series/observations?series_id=${i.symbols.fred}&observation_start=${daysAgo(days)}&file_type=json&api_key=${encodeURIComponent(key)}`, { provider: 'fred', headers: UA })),
});

// --- Pliki CSV z datą MM/DD/RRRR: Cboe (VIX, S&P 500) i Departament Skarbu USA (rentowności) ---------------------
const usDate = (s: string) => { const [m, d, y] = s.replace(/"/g, '').split('/'); return `${y}-${m?.padStart(2, '0')}-${d?.padStart(2, '0')}`; };
/** `column` = nazwa kolumny z kursem zamknięcia; brak kolumny = błąd (nie zgadujemy). */
export function parseUsCsv(csv: string, column: string, provider: string): Candle[] {
  const lines = csv.trim().split(/\r?\n/);
  const head = (lines[0] ?? '').replace(/"/g, '').split(',').map((x) => x.trim().toLowerCase());
  const col = head.indexOf(column.toLowerCase());
  if (head[0] !== 'date' || col < 0) throw new ProviderError('Nieoczekiwany format pliku CSV.', provider, 'bad_response');
  return clean(lines.slice(1).map((l) => { const f = l.split(','); return closeCandle(usDate(f[0]), f[col] ? Number(f[col]) : NaN); }));
}
export const makeCboe = (cache: TtlCache): MarketProvider => makeDaily({
  id: 'cboe', label: 'Cboe', closeOnly: true, cache, steps: [2600],
  supports: (i) => !!i.symbols.cboe,
  async load(i, days) {
    const csv = await fetchText(`https://cdn.cboe.com/api/global/us_indices/daily_prices/${i.symbols.cboe}_History.csv`, { provider: 'cboe', headers: UA });
    return parseUsCsv(csv, /^"?date"?,"?open/i.test(csv) ? 'close' : i.symbols.cboe!, 'cboe').filter((c) => c.t >= Date.now() - days * DAY);
  },
});
export const makeTreasury = (cache: TtlCache): MarketProvider => makeDaily({
  id: 'treasury', label: 'Skarb USA', closeOnly: true, cache, steps: [350, 2600],
  supports: (i) => !!i.symbols.treasury,
  async load(i, days) {
    const y1 = new Date().getUTCFullYear(), y0 = new Date(Date.now() - days * DAY).getUTCFullYear();
    const years = Array.from({ length: y1 - y0 + 1 }, (_, k) => y0 + k);
    const parts = await Promise.all(years.map((y) => fetchText(`https://home.treasury.gov/resource-center/data-chart-center/interest-rates/daily-treasury-rates.csv/${y}/all?type=daily_treasury_yield_curve&field_tdr_date_value=${y}&_format=csv`, { provider: 'treasury', headers: UA, timeoutMs: 12_000 })
      // Na początku stycznia plik nowego roku bywa pusty — nie może to zablokować reszty.
      .then((csv) => parseUsCsv(csv, i.symbols.treasury!, 'treasury'), (e) => { if (y === y1 && years.length > 1) return []; throw e; })
      .catch((e) => { if (y === y1 && years.length > 1) return []; throw e; })));
    return parts.flat().sort((a, b) => a.t - b.t);
  },
});

// --- Coinbase Exchange ------------------------------------------------------------------------------------
const CB = 'https://api.exchange.coinbase.com/products';
const GRAN: Partial<Record<Interval, number>> = { '15min': 900, '1h': 3600 };
export function parseCoinbaseCandles(rows: any): Candle[] {
  if (!Array.isArray(rows)) throw new ProviderError('Coinbase: nieoczekiwany format świec.', 'coinbase', 'bad_response');
  return rows.map((r: any[]) => ({ t: r[0] * 1000, l: +r[1], h: +r[2], o: +r[3], c: +r[4], v: +r[5] }));
}
export function parseCoinbaseStats(j: any, inst: Instrument, now = Date.now()): Quote {
  const price = +j?.last, prev = +j?.open;
  if (!(price > 0) || !(prev > 0)) throw new ProviderError('Coinbase: niepełna odpowiedź.', 'coinbase', 'bad_response');
  return { id: inst.id, price, prevClose: prev, change: price - prev, changePct: ((price - prev) / prev) * 100, currency: inst.currency, asOf: now, mode: 'live', source: 'coinbase' };
}
export const makeCoinbase = (): MarketProvider => ({
  id: 'coinbase', label: 'Coinbase', mode: 'live',
  supportsQuote: (i) => !!i.symbols.coinbase,
  supportsCandles: (i) => !!i.symbols.coinbase,
  getQuote: async (i) => parseCoinbaseStats(await fetchJson(`${CB}/${i.symbols.coinbase}/stats`, { provider: 'coinbase', headers: UA }), i),
  async getCandles(i, iv, bars) {
    const g = GRAN[iv] ?? 86_400;
    const need = GRAN[iv] ? bars : iv === '1d' ? bars : daysFor(iv, bars);
    const now = Date.now();
    // Maks. 300 świec na zapytanie; ograniczamy do 9 stron, żeby nie przekroczyć limitu 10 zapytań/s.
    const pages = Array.from({ length: Math.min(9, Math.ceil(need / 290)) }, (_, k) => {
      const end = now - k * 290 * g * 1000;
      return fetchJson(`${CB}/${i.symbols.coinbase}/candles?granularity=${g}&start=${new Date(end - 290 * g * 1000).toISOString()}&end=${new Date(end).toISOString()}`, { provider: 'coinbase', headers: UA }).then(parseCoinbaseCandles);
    });
    const c = clean([...new Map((await Promise.all(pages)).flat().map((x) => [x.t, x])).values()]);
    return (iv === '1w' || iv === '1mo' ? aggregate(c, iv) : c).slice(-bars);
  },
});

// --- gold-api.com (srebro: tylko cena bieżąca) ------------------------------------------------------------------
export function parseGoldApi(j: any, inst: Instrument): Quote {
  const price = +j?.price, asOf = Date.parse(j?.updatedAt);
  if (!(price > 0)) throw new ProviderError('gold-api.com: brak ceny.', 'goldapi', 'bad_response');
  return { id: inst.id, price, prevClose: null, change: null, changePct: null, currency: inst.currency, asOf: Number.isFinite(asOf) ? asOf : Date.now(), mode: 'live', source: 'goldapi' };
}
export const makeGoldApi = (): MarketProvider => ({
  id: 'goldapi', label: 'gold-api.com', mode: 'live',
  supportsQuote: (i) => !!i.symbols.goldapi,
  supportsCandles: () => false,
  getQuote: async (i) => parseGoldApi(await fetchJson(`https://api.gold-api.com/price/${i.symbols.goldapi}`, { provider: 'goldapi', headers: UA }), i),
  getCandles: async () => { throw new ProviderError('gold-api.com nie udostępnia historii.', 'goldapi', 'unsupported'); },
});
