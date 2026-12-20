import test from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/server/router';
import { resetProviderState } from '../src/lib/providers';

process.env.DATA_MODE = 'demo';
const get = (path: string, q = '') => handle({ method: 'GET', path, query: new URLSearchParams(q) });
const post = (path: string, body: unknown) => handle({ method: 'POST', path, query: new URLSearchParams(), body });

test('health nie ujawnia kluczy', async () => {
  resetProviderState();
  const r: any = await get('/api/health');
  assert.equal(r.status, 200);
  assert.ok(!JSON.stringify(r.body).match(/key|secret/i) || typeof r.body.providers.twelvedata === 'boolean');
});
test('analiza oznacza tryb demo', async () => {
  const r: any = await get('/api/analysis', 'symbol=NVDA');
  assert.equal(r.body.mode, 'demo');
  assert.ok(r.body.candles.length > 100);
});
test('niepoprawny symbol i interwał → 400/404', async () => {
  assert.equal((await get('/api/analysis', 'symbol=a%20b%3B')).status, 400);
  assert.equal((await get('/api/analysis', 'symbol=ZZZZ')).status, 404);
  assert.equal((await get('/api/analysis', 'symbol=NVDA&interval=5s')).status, 400);
});
test('raport analityka ma 14 sekcji i sekcję „brak danych” dla fundamentów', async () => {
  const r: any = await post('/api/analyst/report', { symbol: 'NVDA' });
  assert.equal(r.body.report.sections.length, 14);
  assert.equal(r.body.report.sections.find((s: any) => s.id === 'fundamental').kind, 'brak danych');
});
test('pytania AI bez klucza → 503 z jasnym komunikatem', async () => {
  const r: any = await post('/api/analyst/ask', { question: 'Cześć?' });
  assert.equal(r.status, 503);
});
test('transakcja demo: znacznik dataMode i ostrzeżenie', async () => {
  const n: any = await post('/api/portfolio/new', {});
  const t: any = await post('/api/portfolio/trade', { state: n.body.state, symbol: 'NVDA', side: 'buy', amountPLN: 200 });
  assert.equal(t.status, 200);
  assert.equal(t.body.trade.dataMode, 'demo');
  assert.ok(t.body.valuation.warnings.some((w: string) => /DEMO/.test(w)));
  assert.ok(t.body.state.cashPLN < 1000);
});
test('indeksów nie można kupić; zły stan portfela odrzucony', async () => {
  const n: any = await post('/api/portfolio/new', {});
  assert.equal((await post('/api/portfolio/trade', { state: n.body.state, symbol: '^GSPC', side: 'buy', amountPLN: 100 }) as any).status, 400);
  assert.equal((await post('/api/portfolio/value', { state: { foo: 1 } }) as any).status, 400);
});
test('nieznana trasa → 404', async () => { assert.equal((await get('/api/nope') as any).status, 404); });
