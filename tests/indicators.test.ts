import test from 'node:test';
import assert from 'node:assert/strict';
import { sma, ema, rsi, macd, bollinger, atr, adx, momentum, realizedVolatility, vwap, supportResistance, gaps, breakouts, candlePatterns, analyze, pearson, maxDrawdownPct, relativeStrength } from '../src/lib/indicators';
import type { Candle } from '../src/lib/types';

const near = (a: number | null, b: number, eps = 0.01) => {
  assert.ok(a !== null && Math.abs(a - b) <= eps, `oczekiwano ≈${b}, jest ${a}`);
};
const mk = (closes: number[], spread = 1): Candle[] =>
  closes.map((c, i) => ({ t: Date.UTC(2026, 0, 1) + i * 86400000, o: c, h: c + spread, l: c - spread, c, v: 1000 }));

test('SMA: ręcznie policzona', () => {
  assert.deepEqual(sma([1, 2, 3, 4, 5], 3), [null, null, 2, 3, 4]);
});

test('EMA: stała seria daje stałą, seed = SMA', () => {
  const e = ema([5, 5, 5, 5, 5, 5], 3);
  assert.equal(e[1], null);
  assert.equal(e[2], 5);
  assert.equal(e[5], 5);
  const e2 = ema([1, 2, 3, 4], 3); // seed 2, k=0.5 → 4*0.5+2*0.5=3
  assert.equal(e2[2], 2);
  assert.equal(e2[3], 3);
});

test('RSI Wildera: przykład z literatury (StockCharts), RSI(14)', () => {
  const closes = [44.34, 44.09, 44.15, 43.61, 44.33, 44.83, 45.1, 45.42, 45.84, 46.08, 45.89, 46.03, 45.61, 46.28, 46.28, 46.0, 46.03, 46.41, 46.22, 45.64];
  const r = rsi(closes, 14);
  assert.equal(r[13], null);
  near(r[14], 70.46, 0.15); // ≈70.5
  near(r[15], 66.25, 0.3); // ≈66.3
  near(r[19], 57.9, 0.3); // ≈58
});

test('RSI: monotoniczny wzrost = 100, spadek = 0, stała = 50', () => {
  const up = Array.from({ length: 30 }, (_, i) => i + 1);
  assert.equal(rsi(up, 14)[29], 100);
  assert.equal(rsi(up.slice().reverse(), 14)[29], 0);
  assert.equal(rsi(new Array(30).fill(10), 14)[29], 50);
});

test('MACD: stała seria = 0; rosnąca = dodatnia linia', () => {
  const m0 = macd(new Array(60).fill(10));
  near(m0.macd[59], 0, 1e-9);
  near(m0.hist[59], 0, 1e-9);
  const up = Array.from({ length: 80 }, (_, i) => 100 + i);
  const m1 = macd(up);
  assert.ok((m1.macd[79] as number) > 0);
});

test('Bollinger: stała seria — zerowa szerokość; znana wariancja', () => {
  const b = bollinger(new Array(25).fill(7), 20, 2);
  near(b.upper[24], 7, 1e-9);
  assert.equal(b.pctB[24], 0.5);
  // seria 1..20: średnia 10.5, sd populacji = sqrt((20^2-1)/12)=5.766
  const b2 = bollinger(Array.from({ length: 20 }, (_, i) => i + 1), 20, 2);
  near(b2.mid[19], 10.5, 1e-9);
  near(b2.upper[19], 10.5 + 2 * Math.sqrt((400 - 1) / 12), 1e-6);
});

test('ATR: stały zakres 2 bez luk = 2', () => {
  const c = mk(new Array(30).fill(100), 1); // h-l = 2
  near(atr(c, 14)[29], 2, 1e-9);
});

test('ADX: silny trend wzrostowy → wysoki ADX i +DI > -DI; brak trendu → niski', () => {
  const up = mk(Array.from({ length: 80 }, (_, i) => 100 + i * 2), 0.5);
  const a = adx(up, 14);
  assert.ok((a.adx[79] as number) > 40, `adx=${a.adx[79]}`);
  assert.ok((a.plusDI[79] as number) > (a.minusDI[79] as number));
  const side = mk(Array.from({ length: 80 }, (_, i) => 100 + (i % 2 === 0 ? 1 : -1)), 0.5);
  assert.ok((adx(side, 14).adx[79] as number) < 15);
});

test('Momentum, zmienność, VWAP, siła względna', () => {
  const m = momentum([100, 101, 102, 110], 3);
  assert.equal(m.abs[3], 10);
  near(m.roc[3], 10, 1e-9);
  const flat = realizedVolatility(new Array(30).fill(50), 20);
  assert.equal(flat[29], 0);
  const c: Candle[] = [
    { t: Date.UTC(2026, 0, 1, 10), o: 10, h: 12, l: 8, c: 10, v: 100 },
    { t: Date.UTC(2026, 0, 1, 11), o: 10, h: 14, l: 10, c: 12, v: 300 },
    { t: Date.UTC(2026, 0, 2, 10), o: 20, h: 21, l: 19, c: 20, v: 50 },
  ];
  const v = vwap(c);
  near(v[0], 10, 1e-9);
  near(v[1], (10 * 100 + 12 * 300) / 400, 1e-9);
  near(v[2], 20, 1e-9); // reset dnia
  const rs = relativeStrength([100, 110], [100, 100]);
  near(rs[1], 110, 1e-9);
});

test('Wsparcie/opór: znajduje poziom dotykany wielokrotnie', () => {
  // Zygzak odbijający się od ~105 (dół, low=104.8) i ~120 (góra, high=120.2); ostatnie zamknięcie = 120
  const closes: number[] = [];
  for (let k = 0; k < 6; k++) for (let i = 0; i < 8; i++) closes.push(i < 4 ? 120 - i * 5 : 105 + (i - 4) * 5);
  const c = mk(closes, 0.2);
  const lv = supportResistance(c, { window: 2, tolPct: 1 });
  assert.ok(lv.some((l) => l.kind === 'support' && Math.abs(l.price - 104.8) < 0.5 && l.touches >= 2), JSON.stringify(lv));
  assert.ok(lv.some((l) => l.kind === 'resistance' && Math.abs(l.price - 120.2) < 0.5 && l.touches >= 2), JSON.stringify(lv));
});

test('Luki, wybicia (w tym fałszywe), formacje świecowe', () => {
  const base = mk(new Array(30).fill(100), 1);
  const g = [...base, { t: base[29].t + 86400000, o: 110, h: 112, l: 109, c: 111, v: 1000 }];
  const gp = gaps(g, 0.5);
  assert.equal(gp.length, 1);
  assert.equal(gp[0].type, 'up');
  assert.equal(gp[0].filled, false);

  const flat = mk(new Array(25).fill(100), 1);
  const breakUp: Candle = { t: flat[24].t + 86400000, o: 101, h: 106, l: 101, c: 105, v: 5000 };
  const fake = [...flat, breakUp, ...mk([99, 99, 99], 1).map((x, i) => ({ ...x, t: breakUp.t + (i + 1) * 86400000 }))];
  const b = breakouts(fake, 20, 3);
  assert.equal(b.length, 1);
  assert.equal(b[0].dir, 'up');
  assert.equal(b[0].status, 'potencjalnie fałszywe');
  assert.equal(b[0].volumeConfirmed, true);

  const held = [...flat, breakUp, ...mk([106, 107, 108], 1).map((x, i) => ({ ...x, t: breakUp.t + (i + 1) * 86400000 }))];
  assert.equal(breakouts(held, 20, 3)[0].status, 'utrzymane');

  const eng: Candle[] = [
    { t: 1, o: 10, h: 10.2, l: 9, c: 9.2, v: 1 },
    { t: 2, o: 9, h: 11, l: 8.9, c: 10.5, v: 1 },
  ];
  assert.ok(candlePatterns(eng).some((p) => p.name === 'objęcie hossy'));
  const doji: Candle[] = [{ t: 1, o: 10, h: 11, l: 9, c: 10, v: 1 }, { t: 2, o: 10, h: 11, l: 9, c: 10.05, v: 1 }];
  assert.ok(candlePatterns(doji).some((p) => p.name === 'doji'));
});

test('analyze: trend wzrostowy, sygnały i brak NaN', () => {
  const closes = Array.from({ length: 260 }, (_, i) => 100 + i * 0.5 + Math.sin(i / 5) * 2);
  const p = analyze(mk(closes, 1));
  assert.equal(p.trend.direction, 'wzrostowy');
  assert.ok(p.signals.length >= 4);
  assert.ok(p.signals.every((s) => s.explanation.length > 10));
  for (const k of Object.keys(p.last)) assert.ok(p.last[k] === null || Number.isFinite(p.last[k] as number), k);
});

test('analyze: krótka seria nie zawodzi i zgłasza brak SMA200', () => {
  const p = analyze(mk(Array.from({ length: 30 }, (_, i) => 100 + i), 1));
  assert.equal(p.last.sma200, null);
  assert.ok(p.notes.some((n) => n.includes('SMA200')));
});

test('Korelacja Pearsona i maksymalne obsunięcie', () => {
  near(pearson([1, 2, 3, 4], [2, 4, 6, 8]), 1, 1e-12);
  near(pearson([1, 2, 3, 4], [8, 6, 4, 2]), -1, 1e-12);
  assert.equal(pearson([1, 1, 1], [1, 2, 3]), null);
  near(maxDrawdownPct([100, 120, 90, 110, 60, 130]), -50, 1e-9);
  assert.equal(maxDrawdownPct([1, 2, 3]), 0);
});
