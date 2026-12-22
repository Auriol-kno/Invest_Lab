import test from 'node:test';
import assert from 'node:assert/strict';
import { autoFib, aroon, cci, donchian, fibExtension, fibRetracement, fibSequence, ichimoku, keltner, mfi, obv, parabolicSar, pivots, stochastic, supertrend, swings, williamsR, extraSeries } from '../src/lib/ta2';
import type { Candle } from '../src/lib/types';

const mk = (n: number, f: (i: number) => number, spread = 1): Candle[] => Array.from({ length: n }, (_, i) => { const c = f(i); return { t: i * 86400000, o: c, h: c + spread, l: c - spread, c, v: 1000 + (i % 7) * 100 }; });
const up = mk(120, (i) => 100 + i), dn = mk(120, (i) => 300 - i), flat = mk(120, () => 100);
const last = <T>(a: (T | null)[]) => a[a.length - 1];

test('Fibonacci: ciąg, zniesienia i rozszerzenia', () => {
  assert.deepEqual(fibSequence(8), [1, 2, 3, 5, 8, 13, 21, 34]);
  const r = fibRetracement(100, 200); // ruch w górę: 100→200
  assert.equal(r.find((l) => l.ratio === 0.618)!.price, 138.2); assert.equal(r.find((l) => l.ratio === 0)!.price, 200); assert.equal(r.find((l) => l.ratio === 1)!.price, 100);
  const d = fibRetracement(200, 100); // ruch w dół: korekta w górę
  assert.equal(d.find((l) => l.ratio === 0.5)!.price, 150); assert.ok(Math.abs(d.find((l) => l.ratio === 0.382)!.price - 138.2) < 1e-9);
  const e = fibExtension(100, 200, 150); assert.equal(e.find((l) => l.ratio === 1)!.price, 250); assert.ok(Math.abs(e.find((l) => l.ratio === 1.618)!.price - 311.8) < 1e-9);
});

test('Stochastic, Williams %R, CCI na trendach i płaskim rynku', () => {
  assert.ok(last(stochastic(up).k)! > 90); assert.ok(last(stochastic(dn).k)! < 10); assert.equal(last(stochastic(flat).k), 50);
  assert.ok(last(williamsR(up))! > -10); assert.ok(last(williamsR(dn))! < -90);
  assert.ok(last(cci(up))! > 100); assert.ok(last(cci(dn))! < -100); assert.equal(last(cci(flat)), 0);
  assert.equal(stochastic(up).k[5], null);
});

test('OBV, MFI, Aroon', () => {
  assert.ok(last(obv(up))! > 0); assert.ok(last(obv(dn))! < 0);
  assert.equal(last(mfi(up)), 100); assert.ok(last(mfi(dn))! < 1);
  assert.ok(mfi(up.map((c) => ({ ...c, v: 0 }))).every((x) => x === null)); // brak wolumenu → brak danych, nie zero
  assert.equal(last(aroon(up).up), 100); assert.equal(last(aroon(dn).down), 100);
});

test('Parabolic SAR i Supertrend: pozycja względem ceny i kierunek', () => {
  assert.ok(last(parabolicSar(up))! < up[up.length - 1].c); assert.ok(last(parabolicSar(dn))! > dn[dn.length - 1].c);
  const su = supertrend(up), sd = supertrend(dn);
  assert.equal(last(su.dir), 1); assert.equal(last(sd.dir), -1); assert.ok(last(su.line)! < up[up.length - 1].c); assert.ok(last(sd.line)! > dn[dn.length - 1].c);
});

test('Keltner, Donchian, Ichimoku', () => {
  const k = keltner(up); assert.ok(last(k.upper)! > last(k.mid)! && last(k.mid)! > last(k.lower)!);
  const d = donchian(up, 20); assert.equal(last(d.upper), up[up.length - 1].h); assert.equal(last(d.lower), up[up.length - 20].l);
  const i = ichimoku(up);
  assert.equal(i.tenkan[7], null); assert.ok(i.tenkan[8] !== null); assert.ok(i.kijun[25] !== null); assert.equal(i.senkouB[50], null);
  assert.ok(last(i.tenkan)! > last(i.kijun)!); // trend wzrostowy: tenkan nad kijun
  assert.ok(last(i.senkouA)! < up[up.length - 1].c); // cena nad chmurą
  assert.equal(i.chikou[0], up[26].c); assert.equal(last(i.chikou), null);
});

test('Pivoty: klasyczne, Fibonacciego, Camarilla', () => {
  const p = pivots({ h: 110, l: 90, c: 100 });
  assert.equal(p.classic.P, 100); assert.equal(p.classic.R1, 110); assert.equal(p.classic.S1, 90); assert.equal(p.classic.R2, 120);
  assert.ok(Math.abs(p.fibonacci.R1 - 107.64) < 1e-9); assert.ok(Math.abs(p.camarilla.R3 - 105.5) < 1e-9);
});

test('swings i autoFib: ostatni pełny ruch', () => {
  // pilarz: 100→200 (wzrost), potem 200→150 (korekta)
  const zig = mk(90, (i) => (i < 40 ? 100 + i * 2.5 : i < 70 ? 200 - (i - 40) * (50 / 30) : 150 + (i - 70) * 2), 1);
  const sw = swings(zig, 3);
  assert.ok(sw.length >= 2); assert.ok(sw.some((s) => s.kind === 'high' && Math.abs(s.index - 39) <= 1));
  const f = autoFib(zig, 3)!;
  assert.ok(f); assert.ok(f.levels.length === 7); assert.ok(f.levels[0].ratio === 0); assert.ok(f.nearest);
  assert.equal(autoFib(mk(10, (i) => i)), null); // za mało danych → brak, nie zgadywanie
});

test('extraSeries: komplet kluczy o długości danych', () => {
  const s = extraSeries(up);
  for (const k of ['stochK', 'stochD', 'willR', 'cci', 'obv', 'mfi', 'aroonUp', 'sar', 'stLine', 'kcUpper', 'dcUpper', 'ichTenkan', 'ichA', 'ichB']) assert.equal(s[k].length, up.length, k);
});
