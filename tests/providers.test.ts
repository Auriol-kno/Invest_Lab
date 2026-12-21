import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { getInstrument, CATALOG } from '../src/lib/catalog';
import { getConfig } from '../src/lib/config';
import { analyze } from '../src/lib/indicators';
import { getCandles, getQuote, resetProviderState } from '../src/lib/providers';
import { aggregate, closeCandle, quoteFromDaily } from '../src/lib/providers/daily';
import { secondsToRefresh } from '../src/lib/providers/eodhd';
import { goldToUsdOz, nbpChunks, parseCoinbaseCandles, parseFrankfurter, parseFred, parseGoldApi, parseUsCsv } from '../src/lib/providers/free';
import { parseStooqCsv } from '../src/lib/providers/stooq';

const inst = (id: string) => getInstrument(id)!;
const realFetch = globalThis.fetch;
const calls: string[] = [];
const mock = (fn: (url: string) => { status?: number; body: string }) => {
  calls.length = 0; resetProviderState();
  globalThis.fetch = (async (u: any) => { calls.push(String(u)); const r = fn(String(u)); return new Response(r.body, { status: r.status ?? 200 }); }) as any;
};
afterEach(() => { globalThis.fetch = realFetch; });
const cfg = (env: Record<string, string> = {}) => getConfig(env as any);
const usDay = (t: number) => { const [y, m, d] = new Date(t).toISOString().slice(0, 10).split('-'); return `${m}/${d}/${y}`; };
const spxCsv = (n = 300) => 'DATE,SPX\n' + Array.from({ length: n }, (_, i) => `${usDay(Date.now() - (n - i) * 86400000)},${7000 + i}`).join('\n');

test('FRED: brak notowania („.") jest pomijany', () => {
  assert.deepEqual(parseFred({ observations: [{ date: '2026-12-17', value: '7196.60' }, { date: '2026-12-18', value: '.' }] }).map((x) => x.c), [7196.6]);
  assert.throws(() => parseFred({ error_message: 'x' }));
});
test('CSV Cboe i Skarbu USA: data MM/DD/RRRR, właściwa kolumna, HTML odrzucany', () => {
  const y = parseUsCsv('Date,"1 Mo","10 Yr"\n12/18/2026,4.31,4.98\n12/17/2026,4.31,4.99', '10 Yr', 'treasury');
  assert.deepEqual(y.map((x) => [new Date(x.t).toISOString().slice(0, 10), x.c]), [['2026-12-17', 4.99], ['2026-12-18', 4.98]]);
  assert.equal(parseUsCsv('DATE,OPEN,HIGH,LOW,CLOSE\n12/18/2026,1,3,1,2', 'close', 'cboe')[0].c, 2);
  assert.throws(() => parseUsCsv('<html>', 'close', 'cboe'));
});
test('EBC: sortowanie po dacie i zmiana procentowa', () => {
  const c = parseFrankfurter({ rates: { '2026-12-18': { JPY: 161.5 }, '2026-12-17': { JPY: 160 } } }, 'JPY');
  const q = quoteFromDaily(inst('USD/JPY'), c, 'ecb');
  assert.equal(q.price, 161.5);
  assert.ok(Math.abs(q.changePct! - 0.9375) < 1e-9);
  assert.equal(q.delayed, true);
});
test('Coinbase: kolejność pól [t, low, high, open, close, vol]', () => {
  assert.deepEqual(parseCoinbaseCandles([[1, 10, 20, 12, 18, 5]]), [{ t: 1000, l: 10, h: 20, o: 12, c: 18, v: 5 }]);
});
test('NBP: zakres dzielony na okna ≤ 93 dni, bez dziur i nakładania', () => {
  const ch = nbpChunks(450, Date.UTC(2026, 11, 21));
  assert.equal(ch.length, 5);
  for (const [a, b] of ch) assert.ok((Date.parse(b) - Date.parse(a)) / 86400000 <= 93);
  for (let i = 1; i < ch.length; i++) assert.equal(Date.parse(ch[i - 1][0]) - Date.parse(ch[i][1]), 86400000);
});
test('złoto NBP: PLN/g → USD/uncję kursem sprzed dnia publikacji', () => {
  const c = goldToUsdOz([{ data: '2026-12-21', cena: 500 }], [closeCandle('2026-12-18', 4), closeCandle('2026-12-21', 5)]);
  assert.ok(Math.abs(c[0].c - (500 * 31.1034768) / 4) < 1e-6);
});
test('srebro: brak poprzedniego zamknięcia = null, nie 0%', () => {
  const q = parseGoldApi({ price: 42.9, updatedAt: '2026-12-20T18:42:31Z' }, inst('XAG/USD'));
  assert.equal(q.changePct, null);
});
test('Stooq: CSV, zły klucz i limit', () => {
  assert.equal(parseStooqCsv('Date,Open,High,Low,Close,Volume\n2026-12-18,1,3,0.5,2,100')[0].h, 3);
  assert.throws(() => parseStooqCsv('Get your apikey:\n1. Open'), (e: any) => e.code === 'auth');
  assert.throws(() => parseStooqCsv('Get your apikey:\n1. Open', false), (e: any) => e.code === 'no_key');
  assert.throws(() => parseStooqCsv('Exceeded the daily hits limit'), (e: any) => e.code === 'rate_limited');
});
test('agregacja tygodniowa i miesięczna', () => {
  const d = ['2026-11-30', '2026-12-04', '2026-12-07'].map((x, i) => closeCandle(x, i + 1));
  assert.deepEqual(aggregate(d, '1w').map((x) => [x.o, x.h, x.c]), [[1, 2, 2], [3, 3, 3]]);
  assert.equal(aggregate(d, '1mo').length, 2);
});
test('bez kluczy: S&P 500 z Cboe jako dane rzeczywiste', async () => {
  mock(() => ({ body: spxCsv() }));
  const q = await getQuote(inst('^GSPC'), cfg());
  assert.equal(q.mode, 'live'); assert.equal(q.source, 'cboe'); assert.equal(q.data.price, 7299);
  assert.equal((await getCandles(inst('^GSPC'), '1d', 260, cfg())).data.length, 260);
  assert.equal(calls.length, 1, 'kwotowanie i świece korzystają z jednego zapytania');
});
test('awaria NBP → EBC jako źródło zapasowe', async () => {
  mock((u) => (u.includes('nbp.pl') ? { status: 500, body: '' } : { body: JSON.stringify({ rates: { '2026-12-17': { PLN: 4.1 }, '2026-12-18': { PLN: 4.15 } } }) }));
  const q = await getQuote(inst('USD/PLN'), cfg());
  assert.equal(q.source, 'ecb'); assert.equal(q.data.price, 4.15);
});
test('nigdy nie podstawia danych DEMO: akcje bez klucza → błąd no_key', async () => {
  mock((u) => (u.includes('stooq') ? { body: 'Get your apikey:\n1. Open' } : { status: 500, body: '' }));
  await assert.rejects(getQuote(inst('NVDA'), cfg()), (e: any) => e.code === 'no_key');
  await assert.rejects(getQuote(inst('PKN.WA'), cfg()), (e: any) => e.code === 'no_key' && /EODHD/.test(e.message));
  await assert.rejects(getQuote(inst('7203.T'), cfg()), (e: any) => e.code === 'unsupported');
  for (const i of CATALOG) await getQuote(i, cfg()).then((q) => assert.equal(q.mode, 'live'), () => {});
});
test('odmowa planu jest zapamiętana i nie zużywa limitu ponownie', async () => {
  mock((u) => (u.includes('finnhub') ? { status: 403, body: '' } : { body: JSON.stringify({ close: '180', previous_close: '178', timestamp: 1797866000 }) }));
  const c = cfg({ FINNHUB_API_KEY: 'x', TWELVEDATA_API_KEY: 'y' });
  assert.equal((await getQuote(inst('NVDA'), c)).source, 'twelvedata');
  await getQuote(inst('NVDA'), c);
  assert.equal(calls.filter((u) => u.includes('finnhub')).length, 1);
});
test('same kursy zamknięcia: ATR/ADX i formacje są puste, a nie zaniżone', () => {
  const c = Array.from({ length: 260 }, (_, i) => closeCandle(new Date(Date.UTC(2026, 0, 1) + i * 86400000).toISOString().slice(0, 10), 100 + Math.sin(i)));
  const p = analyze(c, { closeOnly: true });
  assert.equal(p.last.atr, null); assert.equal(p.last.adx, null); assert.equal(p.trend.strength, 'nieokreślona');
  assert.equal(p.gaps.length + p.patterns.length, 0);
  assert.ok(p.last.rsi !== null);
});
test('Stooq z kluczem: akcje GPW', async () => {
  mock((u) => { assert.ok(u.includes('apikey=k')); return { body: 'Date,Open,High,Low,Close,Volume\n2026-12-18,122.5,124.86,121.8,123.64,5486293\n2026-12-21,124,125.56,122.2,124.4,1176998' }; });
  const q = await getQuote(inst('PKN.WA'), cfg({ STOOQ_API_KEY: 'k' }));
  assert.equal(q.source, 'stooq'); assert.equal(q.data.price, 124.4); assert.ok(Math.abs(q.data.changePct! - 0.6147) < 0.001);
});
const eod = (n = 250) => JSON.stringify(Array.from({ length: n }, (_, i) => ({ date: new Date(Date.now() - (n - i) * 86400000).toISOString().slice(0, 10), open: 100, high: 130, low: 90, close: 100 + i / 10, adjusted_close: 1, volume: 10 })));
test('EODHD: kurs i wykres Orlenu z jednego zapytania, także po zimnym starcie', async () => {
  mock(() => ({ body: eod() }));
  const c = cfg({ EODHD_API_KEY: 'k' });
  const q = await getQuote(inst('PKN.WA'), c);
  assert.equal(q.source, 'eodhd'); assert.ok(Math.abs(q.data.price - 124.9) < 1e-9); // close, nie adjusted_close
  for (const iv of ['1d', '1w', '1mo'] as const) assert.ok((await getCandles(inst('PKN.WA'), iv, 260, c)).data.length > 5);
  resetProviderState(true); // zimny start: bez pamięci procesu, ze wspólnym cache
  await getQuote(inst('PKN.WA'), c);
  assert.equal(calls.length, 1);
});
test('EODHD: WIG20 próbuje drugiego symbolu i nie powtarza 404', async () => {
  mock((u) => (u.includes('WIG20.INDX') ? { status: 404, body: '' } : { body: eod() }));
  const c = cfg({ EODHD_API_KEY: 'k' });
  assert.equal((await getQuote(inst('WIG20'), c)).source, 'eodhd');
  await getCandles(inst('WIG20'), '1d', 100, c);
  assert.equal(calls.length, 2);
});
test('EODHD: wyczerpany limit = czytelny błąd, bez dalszych zapytań', async () => {
  mock((u) => (u.includes('eodhd') ? { status: 402, body: 'limit' } : { status: 500, body: '' }));
  const c = cfg({ EODHD_API_KEY: 'k' });
  await assert.rejects(getQuote(inst('PKN.WA'), c), (e: any) => e.code === 'rate_limited');
  await assert.rejects(getQuote(inst('PKN.WA'), c), (e: any) => e.code === 'rate_limited');
  assert.equal(calls.filter((u) => u.includes('eodhd')).length, 1);
});
test('EODHD: odświeżenie o 19:30 UTC', () => {
  assert.equal(secondsToRefresh(Date.UTC(2026, 11, 21, 18, 30)), 3600);
  assert.equal(secondsToRefresh(Date.UTC(2026, 11, 21, 19, 30)), 86400);
});
