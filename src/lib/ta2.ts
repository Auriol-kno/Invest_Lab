// Zaawansowane wskaźniki i narzędzia Fibonacciego — czysta, deterministyczna matematyka (bez sieci, bez AI).
// Konwencje jak w indicators.ts: tablice mają długość wejścia, brak danych = null.
import { atr, ema, sma, type Series } from './indicators';
import type { Candle } from './types';

const nulls = (n: number): Series => new Array(n).fill(null);
const hh = (c: Candle[], i: number, n: number) => { let m = -Infinity; for (let k = i - n + 1; k <= i; k++) m = Math.max(m, c[k].h); return m; };
const ll = (c: Candle[], i: number, n: number) => { let m = Infinity; for (let k = i - n + 1; k <= i; k++) m = Math.min(m, c[k].l); return m; };

/** Stochastic %K (n, wygładzone smoothK) i %D (sma z K). */
export function stochastic(c: Candle[], n = 14, smoothK = 3, d = 3): { k: Series; d: Series } {
  const raw = nulls(c.length);
  for (let i = n - 1; i < c.length; i++) { const h = hh(c, i, n), l = ll(c, i, n); raw[i] = h === l ? 50 : ((c[i].c - l) / (h - l)) * 100; }
  const sm = (s: Series, m: number): Series => { const o = nulls(s.length); for (let i = 0; i < s.length; i++) { const w = s.slice(Math.max(0, i - m + 1), i + 1); if (i >= m - 1 && w.every((x) => x !== null)) o[i] = (w as number[]).reduce((a, b) => a + b, 0) / m; } return o; };
  const k = sm(raw, smoothK);
  return { k, d: sm(k, d) };
}

export function williamsR(c: Candle[], n = 14): Series {
  const o = nulls(c.length);
  for (let i = n - 1; i < c.length; i++) { const h = hh(c, i, n), l = ll(c, i, n); o[i] = h === l ? -50 : ((h - c[i].c) / (h - l)) * -100; }
  return o;
}

/** CCI (Lambert): (TP − SMA(TP)) / (0,015 · średnie odchylenie bezwzględne). */
export function cci(c: Candle[], n = 20): Series {
  const tp = c.map((x) => (x.h + x.l + x.c) / 3), o = nulls(c.length);
  for (let i = n - 1; i < c.length; i++) {
    const w = tp.slice(i - n + 1, i + 1), m = w.reduce((a, b) => a + b, 0) / n, md = w.reduce((a, b) => a + Math.abs(b - m), 0) / n;
    o[i] = md === 0 ? 0 : (tp[i] - m) / (0.015 * md);
  }
  return o;
}

export function obv(c: Candle[]): Series {
  const o = nulls(c.length); if (!c.length) return o; let acc = 0; o[0] = 0;
  for (let i = 1; i < c.length; i++) { acc += c[i].c > c[i - 1].c ? c[i].v : c[i].c < c[i - 1].c ? -c[i].v : 0; o[i] = acc; }
  return o;
}

/** MFI — „RSI z wolumenem”. Zwraca null, gdy brak wolumenu. */
export function mfi(c: Candle[], n = 14): Series {
  const o = nulls(c.length); if (!c.some((x) => x.v > 0)) return o;
  const tp = c.map((x) => (x.h + x.l + x.c) / 3);
  for (let i = n; i < c.length; i++) {
    let pos = 0, neg = 0;
    for (let k = i - n + 1; k <= i; k++) { const f = tp[k] * c[k].v; if (tp[k] > tp[k - 1]) pos += f; else if (tp[k] < tp[k - 1]) neg += f; }
    o[i] = neg === 0 ? 100 : 100 - 100 / (1 + pos / neg);
  }
  return o;
}

export function aroon(c: Candle[], n = 25): { up: Series; down: Series } {
  const up = nulls(c.length), down = nulls(c.length);
  for (let i = n; i < c.length; i++) {
    let hi = i - n, lo = i - n;
    for (let k = i - n; k <= i; k++) { if (c[k].h >= c[hi].h) hi = k; if (c[k].l <= c[lo].l) lo = k; }
    up[i] = ((n - (i - hi)) / n) * 100; down[i] = ((n - (i - lo)) / n) * 100;
  }
  return { up, down };
}

/** Parabolic SAR (Wilder): krok 0,02, maks. 0,2. */
export function parabolicSar(c: Candle[], step = 0.02, max = 0.2): Series {
  const o = nulls(c.length); if (c.length < 3) return o;
  let up = c[1].c >= c[0].c, af = step, ep = up ? Math.max(c[0].h, c[1].h) : Math.min(c[0].l, c[1].l), sar = up ? Math.min(c[0].l, c[1].l) : Math.max(c[0].h, c[1].h);
  o[1] = sar;
  for (let i = 2; i < c.length; i++) {
    sar = sar + af * (ep - sar);
    if (up) { sar = Math.min(sar, c[i - 1].l, c[i - 2].l); if (c[i].l < sar) { up = false; sar = ep; ep = c[i].l; af = step; } else if (c[i].h > ep) { ep = c[i].h; af = Math.min(max, af + step); } }
    else { sar = Math.max(sar, c[i - 1].h, c[i - 2].h); if (c[i].h > sar) { up = true; sar = ep; ep = c[i].h; af = step; } else if (c[i].l < ep) { ep = c[i].l; af = Math.min(max, af + step); } }
    o[i] = sar;
  }
  return o;
}

/** Supertrend (ATR n, mnożnik m): linia + kierunek (1 = wzrostowy, −1 = spadkowy). */
export function supertrend(c: Candle[], n = 10, m = 3): { line: Series; dir: Series } {
  const a = atr(c, n), line = nulls(c.length), dir = nulls(c.length);
  let fu = 0, fl = 0, d = 1, started = false;
  for (let i = 0; i < c.length; i++) {
    if (a[i] === null) continue;
    const mid = (c[i].h + c[i].l) / 2, bu = mid + m * a[i]!, bl = mid - m * a[i]!;
    if (!started) { fu = bu; fl = bl; started = true; d = c[i].c >= mid ? 1 : -1; }
    else {
      fu = bu < fu || c[i - 1].c > fu ? bu : fu; fl = bl > fl || c[i - 1].c < fl ? bl : fl;
      if (d === 1 && c[i].c < fl) d = -1; else if (d === -1 && c[i].c > fu) d = 1;
    }
    line[i] = d === 1 ? fl : fu; dir[i] = d;
  }
  return { line, dir };
}

export function keltner(c: Candle[], n = 20, m = 2): { upper: Series; mid: Series; lower: Series } {
  const mid = ema(c.map((x) => x.c), n), a = atr(c, n);
  return { mid, upper: mid.map((v, i) => (v !== null && a[i] !== null ? v + m * a[i]! : null)), lower: mid.map((v, i) => (v !== null && a[i] !== null ? v - m * a[i]! : null)) };
}

export function donchian(c: Candle[], n = 20): { upper: Series; mid: Series; lower: Series } {
  const upper = nulls(c.length), lower = nulls(c.length), mid = nulls(c.length);
  for (let i = n - 1; i < c.length; i++) { upper[i] = hh(c, i, n); lower[i] = ll(c, i, n); mid[i] = (upper[i]! + lower[i]!) / 2; }
  return { upper, mid, lower };
}

/** Ichimoku (9/26/52). Senkou A/B są przesunięte o 26 okresów w przód — zwracamy je już na osi „wyświetlania”
 *  (indeks i niesie wartość, którą narysujemy w i), więc chmura dla przyszłości jest pomijana; chikou przesunięty o 26 wstecz. */
export function ichimoku(c: Candle[], t = 9, k = 26, s = 52): { tenkan: Series; kijun: Series; senkouA: Series; senkouB: Series; chikou: Series } {
  const mid = (i: number, n: number) => (hh(c, i, n) + ll(c, i, n)) / 2;
  const tenkan = nulls(c.length), kijun = nulls(c.length), a0 = nulls(c.length), b0 = nulls(c.length), chikou = nulls(c.length);
  for (let i = 0; i < c.length; i++) {
    if (i >= t - 1) tenkan[i] = mid(i, t); if (i >= k - 1) kijun[i] = mid(i, k);
    if (tenkan[i] !== null && kijun[i] !== null) a0[i] = (tenkan[i]! + kijun[i]!) / 2;
    if (i >= s - 1) b0[i] = mid(i, s);
  }
  const senkouA = nulls(c.length), senkouB = nulls(c.length);
  for (let i = k; i < c.length; i++) { senkouA[i] = a0[i - k]; senkouB[i] = b0[i - k]; }
  for (let i = 0; i + k < c.length; i++) chikou[i] = c[i + k].c;
  return { tenkan, kijun, senkouA, senkouB, chikou };
}

/** Punkty pivot z poprzedniej świecy: klasyczne, Fibonacciego, Camarilla. */
export function pivots(prev: { h: number; l: number; c: number }): Record<'classic' | 'fibonacci' | 'camarilla', Record<string, number>> {
  const { h, l, c } = prev, p = (h + l + c) / 3, r = h - l;
  return {
    classic: { P: p, R1: 2 * p - l, S1: 2 * p - h, R2: p + r, S2: p - r, R3: h + 2 * (p - l), S3: l - 2 * (h - p) },
    fibonacci: { P: p, R1: p + 0.382 * r, R2: p + 0.618 * r, R3: p + r, S1: p - 0.382 * r, S2: p - 0.618 * r, S3: p - r },
    camarilla: { R1: c + (r * 1.1) / 12, R2: c + (r * 1.1) / 6, R3: c + (r * 1.1) / 4, R4: c + (r * 1.1) / 2, S1: c - (r * 1.1) / 12, S2: c - (r * 1.1) / 6, S3: c - (r * 1.1) / 4, S4: c - (r * 1.1) / 2 },
  };
}

// ---------------- Fibonacci ----------------
export const FIB_RETRACE = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];
export const FIB_EXTEND = [1.272, 1.618, 2, 2.618, 3.618, 4.236];
/** Ciąg Fibonacciego 1, 2, 3, 5, 8, 13, … (do strefy czasowej). */
export const fibSequence = (n: number): number[] => { const a = [1, 2]; while (a.length < n) a.push(a[a.length - 1] + a[a.length - 2]); return a.slice(0, n); };

export interface FibLevel { ratio: number; price: number }
/** Zniesienia: dla ruchu w górę (from=dołek, to=szczyt) poziomy leżą pod szczytem; dla ruchu w dół — nad dołkiem. */
export function fibRetracement(from: number, to: number): FibLevel[] {
  return FIB_RETRACE.map((r) => ({ ratio: r, price: to - (to - from) * r }));
}
/** Rozszerzenia 3-punktowe (A→B ruch, C koniec korekty): cele = C + (B−A)·ratio. */
export function fibExtension(a: number, b: number, c: number): FibLevel[] {
  return [0.618, 1, ...FIB_EXTEND].map((r) => ({ ratio: r, price: c + (b - a) * r }));
}

export interface Swing { index: number; price: number; kind: 'high' | 'low' }
/** Zigzag: kolejne zwroty o co najmniej `atrMult`·ATR (domyślnie 3). Ostatni punkt to jeszcze niepotwierdzony ekstremum bieżącego ruchu. */
export function swings(c: Candle[], atrMult = 3, n = 14): Swing[] {
  const a = atr(c, n); const out: Swing[] = []; if (c.length < n + 5) return out;
  let dir = 0, hiI = 0, loI = 0;
  for (let i = 1; i < c.length; i++) {
    const th = (a[i] ?? a.find((x) => x !== null) ?? 0) * atrMult; if (!th) continue;
    if (c[i].h > c[hiI].h) hiI = i; if (c[i].l < c[loI].l) loI = i;
    if (dir >= 0 && c[hiI].h - c[i].l >= th && hiI !== i) { if (dir === 0 && loI < hiI) out.push({ index: loI, price: c[loI].l, kind: 'low' }); out.push({ index: hiI, price: c[hiI].h, kind: 'high' }); dir = -1; loI = i; hiI = i; }
    else if (dir <= 0 && c[i].h - c[loI].l >= th && loI !== i) { if (dir === 0 && hiI < loI) out.push({ index: hiI, price: c[hiI].h, kind: 'high' }); out.push({ index: loI, price: c[loI].l, kind: 'low' }); dir = 1; hiI = i; loI = i; }
  }
  const tail = dir === 1 ? { index: hiI, price: c[hiI].h, kind: 'high' as const } : dir === -1 ? { index: loI, price: c[loI].l, kind: 'low' as const } : null;
  if (tail && (!out.length || out[out.length - 1].index !== tail.index) && out[out.length - 1]?.kind !== tail.kind) out.push(tail);
  return out;
}

export interface AutoFib { direction: 'up' | 'down'; fromIndex: number; toIndex: number; from: number; to: number; levels: FibLevel[]; extensions: FibLevel[]; nearest: FibLevel | null; note: string }
/** Automatyczne Fibonacci z ostatniego pełnego swingu. To pomoc w nauce — poziomy są hipotezą, a nie gwarancją reakcji ceny. */
export function autoFib(c: Candle[], atrMult = 3): AutoFib | null {
  const sw = swings(c, atrMult); if (sw.length < 2) return null;
  const b = sw[sw.length - 1], a = sw[sw.length - 2];
  const up = a.kind === 'low' && b.kind === 'high';
  const from = a.price, to = b.price, last = c[c.length - 1].c;
  const levels = fibRetracement(from, to);
  const ext = up ? FIB_EXTEND.map((r) => ({ ratio: r, price: from + (to - from) * r })) : FIB_EXTEND.map((r) => ({ ratio: r, price: from + (to - from) * r }));
  const nearest = levels.reduce<FibLevel | null>((m, l) => (m === null || Math.abs(l.price - last) < Math.abs(m.price - last) ? l : m), null);
  return { direction: up ? 'up' : 'down', fromIndex: a.index, toIndex: b.index, from, to, levels, extensions: ext, nearest, note: 'Poziomy Fibonacciego to popularna konwencja, a nie prawo rynku: działają częściowo jako samospełniająca się reakcja uczestników. Zawsze łącz je z innymi sygnałami (struktura, wolumen, wsparcia/opory).' };
}

/** Wszystkie dodatkowe serie do wykresu (pod jednym kluczem każda). */
export function extraSeries(c: Candle[]): Record<string, Series> {
  const st = stochastic(c), ar = aroon(c), kc = keltner(c), dc = donchian(c), ich = ichimoku(c), sup = supertrend(c);
  return { stochK: st.k, stochD: st.d, willR: williamsR(c), cci: cci(c), obv: obv(c), mfi: mfi(c), aroonUp: ar.up, aroonDown: ar.down, sar: parabolicSar(c), stLine: sup.line, stDir: sup.dir, kcUpper: kc.upper, kcMid: kc.mid, kcLower: kc.lower, dcUpper: dc.upper, dcMid: dc.mid, dcLower: dc.lower, ichTenkan: ich.tenkan, ichKijun: ich.kijun, ichA: ich.senkouA, ichB: ich.senkouB, ichChikou: ich.chikou };
}
void sma;
