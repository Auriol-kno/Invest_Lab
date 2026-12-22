import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { fakeEdgar } from './fixtures/edgar';
import { handle } from '../src/server/router';

const realFetch = globalThis.fetch;
before(() => { process.env.DATA_MODE = 'demo'; process.env.SEC_USER_AGENT = 'Test test@example.com'; globalThis.fetch = fakeEdgar(realFetch); });
after(() => { globalThis.fetch = realFetch; });
const get = (path: string, q = '') => handle({ method: 'GET', path, query: new URLSearchParams(q) });

test('GET /api/smartmoney/funds: lista z ostrzeżeniem, że to nie ranking', async () => {
  const r: any = await get('/api/smartmoney/funds');
  assert.equal(r.status, 200); assert.ok(r.body.funds.length >= 10); assert.match(r.body.notice, /nie jest rankingiem/);
});

test('GET /api/smartmoney/fund: porównanie dwóch raportów z atrapy EDGAR', async () => {
  const r: any = await get('/api/smartmoney/fund', 'cik=1067983');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const b = r.body;
  assert.equal(b.nameMatch, true); assert.equal(b.reportDate, '2026-09-30'); assert.equal(b.prevReportDate, '2026-06-30'); assert.equal(b.delayDays, 47);
  const k = (c: string) => b.changes.find((x: any) => x.cusip === c);
  assert.equal(k('67066G104').kind, 'nowa'); assert.equal(k('67066G104').ticker, 'NVDA');
  assert.equal(k('037833100').kind, 'zmniejszona'); assert.equal(k('191216100').kind, 'zmniejszona'); assert.equal(k('222222BB2').kind, 'zlikwidowana');
  assert.ok(b.stats.optionsPct > 0); assert.ok(b.digest.length >= 3); assert.ok(b.notices.some((n: string) => /45 dni/.test(n)));
  assert.equal(b.stats.totalUsd, 1_050_000_000);
});

test('fund: walidacja CIK, brak 13F → 404', async () => {
  assert.equal((await get('/api/smartmoney/fund', 'cik=abc') as any).status, 400);
  assert.equal((await get('/api/smartmoney/fund', 'cik=1') as any).status, 404);
});

test('GET /api/smartmoney/insiders: klaster 3 zakupów, odczyt Form 4 z atrapy', async () => {
  const r: any = await get('/api/smartmoney/insiders', 'symbol=NVDA');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal(r.body.summary.distinctBuyers, 3); assert.equal(r.body.summary.cluster, true); assert.equal(r.body.summary.openMarketSells, 1);
  assert.equal((await get('/api/smartmoney/insiders', 'symbol=ZZZZ') as any).status, 404);
  assert.equal((await get('/api/smartmoney/insiders', 'symbol=a%20b') as any).status, 400);
});

test('GET /api/score: demo dane + insiderzy; fundamenty jawnie bez danych', async () => {
  const r: any = await get('/api/score', 'symbol=NVDA');
  assert.equal(r.status, 200, JSON.stringify(r.body));
  const fund = r.body.components.find((c: any) => c.id === 'fund'); const sm = r.body.components.find((c: any) => c.id === 'smart');
  assert.equal(fund.score, null); assert.ok(sm.score > 50); assert.equal(r.body.coverage, 80); assert.equal(r.body.mode, 'demo');
  const eu: any = await get('/api/score', 'symbol=SAP');
  if (eu.status === 200) assert.equal(eu.body.components.find((c: any) => c.id === 'smart').score, null);
});

test('POST /api/smartmoney/consensus i GET /api/features', async () => {
  const f: any = await get('/api/smartmoney/fund', 'cik=1067983');
  const c: any = await handle({ method: 'POST', path: '/api/smartmoney/consensus', query: new URLSearchParams(), body: { funds: [{ id: 'a', name: 'A', changes: f.body.changes }, { id: 'b', name: 'B', changes: f.body.changes }] } });
  assert.equal(c.status, 200); assert.equal(c.body.rows.find((x: any) => x.cusip === '67066G104').funds, 2);
  assert.equal((await handle({ method: 'POST', path: '/api/smartmoney/consensus', query: new URLSearchParams(), body: { funds: 'x' } }) as any).status, 400);
  const ft: any = await get('/api/features');
  assert.ok(ft.body.features.length > 20); assert.ok(ft.body.features.every((x: any) => ['dziala', 'klucz', 'czesciowo', 'planowane'].includes(x.status)));
});

test('POST /api/analyst/ask z presetem bez klucza AI → czytelne 503', async () => {
  delete process.env.ANTHROPIC_API_KEY;
  const r: any = await handle({ method: 'POST', path: '/api/analyst/ask', query: new URLSearchParams(), body: { preset: 'thesis', symbol: 'NVDA' } });
  assert.equal(r.status, 503); assert.equal(r.body.error.code, 'ai_not_configured');
});

test('GET /api/profile: karta BTC i PLTR, fallback dla rodzaju, 404 dla nieznanego', async () => {
  const b: any = await get('/api/profile', 'symbol=BTC%2FUSD');
  assert.equal(b.status, 200); assert.equal(b.body.specific, true); assert.match(b.body.profile.genesis, /2008/); assert.ok(b.body.profile.sources.length);
  const p: any = await get('/api/profile', 'symbol=PLTR'); assert.match(p.body.profile.genesis, /2003/);
  const e: any = await get('/api/profile', 'symbol=XLE'); assert.equal(e.body.specific, false); assert.ok(e.body.profile.genesis.length > 20);
  assert.equal((await get('/api/profile', 'symbol=NIEMA') as any).status, 404);
});

test('Katalog: każdy instrument ma kartę lub opis ogólny; surowce/krypto/energia dodane', async () => {
  const { CATALOG } = await import('../src/lib/catalog');
  const { profileFor } = await import('../src/lib/profiles');
  for (const i of CATALOG) { const { profile } = profileFor(i); assert.ok(profile.oneLiner && profile.model && profile.risks.length, i.id); }
  for (const id of ['ETH/USD', 'SOL/USD', 'BRENT', 'NATGAS', 'COPPER', 'PLTR', 'XOM']) assert.ok(CATALOG.find((x) => x.id === id), id);
  const { PROFILES } = await import('../src/lib/profiles');
  for (const i of CATALOG.filter((x) => x.kind !== 'etf')) if (!PROFILES[i.id]) assert.fail(`brak karty szczegółowej: ${i.id}`);
});
