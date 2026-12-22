import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { handle } from '../src/server/router';
import { CATALOG } from '../src/lib/catalog';
import { MARKET_TABS } from '../src/lib/marketdata';

before(() => { process.env.DATA_MODE = 'demo'; });
after(() => { /* nic do sprzątania */ });
const get = (path: string, q = '') => handle({ method: 'GET', path, query: new URLSearchParams(q) });

test('zakładki rynku: unikalne identyfikatory, każdy instrument istnieje w katalogu i nie powtarza się w zakładce', () => {
  const ids = new Set(CATALOG.map((i) => i.id)); assert.equal(ids.size, CATALOG.length, 'duplikaty w katalogu');
  assert.equal(new Set(MARKET_TABS.map((t) => t.id)).size, MARKET_TABS.length);
  for (const t of MARKET_TABS) { assert.ok(t.ids.length >= 5, t.id); assert.equal(new Set(t.ids).size, t.ids.length, t.id); for (const id of t.ids) assert.ok(ids.has(id), `${t.id}: brak ${id} w katalogu`); }
  assert.deepEqual(MARKET_TABS.map((t) => t.id), ['us', 'eu', 'asia', 'fx', 'crypto', 'rates', 'cmd']);
});

test('GET /api/catalog zwraca zakładki, a /api/quotes wycenia całą zakładkę w trybie demo z oznaczeniem trybu', async () => {
  const c: any = await get('/api/catalog'); assert.equal(c.body.marketTabs.length, MARKET_TABS.length);
  for (const t of MARKET_TABS) {
    const r: any = await get('/api/quotes', 'spark=1&ids=' + encodeURIComponent(t.ids.join(',')));
    assert.equal(r.status, 200, t.id); assert.equal(r.body.items.length, t.ids.length);
    for (const it of r.body.items) { assert.ok(!it.error, `${t.id}/${it.id}: ${JSON.stringify(it.error)}`); assert.equal(it.mode, 'demo'); assert.ok(it.quote.price > 0); }
  }
});

test('wiadomości: pole importance 1–5 i publishedAt pozwalają na oba sortowania', async () => {
  const r: any = await get('/api/news'); assert.equal(r.status, 200);
  for (const n of r.body.items) { assert.ok(n.interpretation.importance >= 1 && n.interpretation.importance <= 5); assert.ok(Number.isFinite(n.publishedAt)); }
});
