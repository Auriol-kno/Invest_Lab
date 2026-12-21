// Wskaźniki techniczne liczone deterministycznie w kodzie (nie przez model językowy).
// Konwencje: tablice wynikowe mają tę samą długość co wejście; wartości niedostępne = null.
import type { Bias, Candle } from './types';

export type Series = (number | null)[];

const nulls = (n: number): Series => new Array(n).fill(null);
const avg = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;

export function sma(values: number[], n: number): Series {
  const out = nulls(values.length);
  if (n <= 0 || values.length < n) return out;
  let sum = 0;
  for (let i = 0; i < values.length; i++) {
    sum += values[i];
    if (i >= n) sum -= values[i - n];
    if (i >= n - 1) out[i] = sum / n;
  }
  return out;
}

export function ema(values: number[], n: number): Series {
  const out = nulls(values.length);
  if (n <= 0 || values.length < n) return out;
  const k = 2 / (n + 1);
  let prev = avg(values.slice(0, n));
  out[n - 1] = prev;
  for (let i = n; i < values.length; i++) {
    prev = values[i] * k + prev * (1 - k);
    out[i] = prev;
  }
  return out;
}

/** EMA liczona na serii z null-ami na początku (np. linia MACD). */
export function emaOfSeries(series: Series, n: number): Series {
  const out = nulls(series.length);
  const first = series.findIndex((x) => x !== null);
  if (first < 0) return out;
  const vals = series.slice(first) as number[];
  const e = ema(vals, n);
  for (let i = 0; i < e.length; i++) out[first + i] = e[i];
  return out;
}

const rsiValue = (ag: number, al: number) => (al === 0 ? (ag === 0 ? 50 : 100) : 100 - 100 / (1 + ag / al));

/** RSI Wildera. */
export function rsi(closes: number[], n = 14): Series {
  const out = nulls(closes.length);
  if (closes.length <= n) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= n; i++) {
    const d = closes[i] - closes[i - 1];
    if (d >= 0) gain += d;
    else loss -= d;
  }
  let ag = gain / n;
  let al = loss / n;
  out[n] = rsiValue(ag, al);
  for (let i = n + 1; i < closes.length; i++) {
    const d = closes[i] - closes[i - 1];
    ag = (ag * (n - 1) + Math.max(d, 0)) / n;
    al = (al * (n - 1) + Math.max(-d, 0)) / n;
    out[i] = rsiValue(ag, al);
  }
  return out;
}

export function macd(closes: number[], fast = 12, slow = 26, signalN = 9) {
  const ef = ema(closes, fast);
  const es = ema(closes, slow);
  const line: Series = closes.map((_, i) => (ef[i] !== null && es[i] !== null ? (ef[i] as number) - (es[i] as number) : null));
  const signal = emaOfSeries(line, signalN);
  const hist: Series = line.map((x, i) => (x !== null && signal[i] !== null ? x - (signal[i] as number) : null));
  return { macd: line, signal, hist };
}

/** Wstęgi Bollingera (odchylenie standardowe populacji, jak w TradingView). */
export function bollinger(closes: number[], n = 20, k = 2) {
  const mid = sma(closes, n);
  const upper = nulls(closes.length);
  const lower = nulls(closes.length);
  const pctB = nulls(closes.length);
  const bandwidth = nulls(closes.length);
  for (let i = n - 1; i < closes.length; i++) {
    const m = mid[i] as number;
    let v = 0;
    for (let j = i - n + 1; j <= i; j++) v += (closes[j] - m) ** 2;
    const sd = Math.sqrt(v / n);
    upper[i] = m + k * sd;
    lower[i] = m - k * sd;
    const width = (upper[i] as number) - (lower[i] as number);
    pctB[i] = width === 0 ? 0.5 : (closes[i] - (lower[i] as number)) / width;
    bandwidth[i] = m === 0 ? null : width / m;
  }
  return { mid, upper, lower, pctB, bandwidth };
}

export function trueRange(c: Candle[]): number[] {
  return c.map((x, i) => (i === 0 ? x.h - x.l : Math.max(x.h - x.l, Math.abs(x.h - c[i - 1].c), Math.abs(x.l - c[i - 1].c))));
}

/** ATR (wygładzanie Wildera). */
export function atr(c: Candle[], n = 14): Series {
  const out = nulls(c.length);
  if (c.length < n) return out;
  const tr = trueRange(c);
  let a = avg(tr.slice(0, n));
  out[n - 1] = a;
  for (let i = n; i < c.length; i++) {
    a = (a * (n - 1) + tr[i]) / n;
    out[i] = a;
  }
  return out;
}

/** ADX z +DI / -DI (Wilder). */
export function adx(c: Candle[], n = 14) {
  const len = c.length;
  const adxS = nulls(len);
  const plusDI = nulls(len);
  const minusDI = nulls(len);
  if (len < 2 * n) return { adx: adxS, plusDI, minusDI };
  const tr = trueRange(c);
  const pdm = new Array<number>(len).fill(0);
  const mdm = new Array<number>(len).fill(0);
  for (let i = 1; i < len; i++) {
    const up = c[i].h - c[i - 1].h;
    const down = c[i - 1].l - c[i].l;
    pdm[i] = up > down && up > 0 ? up : 0;
    mdm[i] = down > up && down > 0 ? down : 0;
  }
  let sTR = 0;
  let sP = 0;
  let sM = 0;
  for (let i = 1; i <= n; i++) {
    sTR += tr[i];
    sP += pdm[i];
    sM += mdm[i];
  }
  const dx = new Array<number>(len).fill(NaN);
  const setDI = (i: number) => {
    const pd = sTR === 0 ? 0 : (100 * sP) / sTR;
    const md = sTR === 0 ? 0 : (100 * sM) / sTR;
    plusDI[i] = pd;
    minusDI[i] = md;
    dx[i] = pd + md === 0 ? 0 : (100 * Math.abs(pd - md)) / (pd + md);
  };
  setDI(n);
  for (let i = n + 1; i < len; i++) {
    sTR = sTR - sTR / n + tr[i];
    sP = sP - sP / n + pdm[i];
    sM = sM - sM / n + mdm[i];
    setDI(i);
  }
  let a = 0;
  for (let i = n; i <= 2 * n - 1; i++) a += dx[i];
  a /= n;
  adxS[2 * n - 1] = a;
  for (let i = 2 * n; i < len; i++) {
    a = (a * (n - 1) + dx[i]) / n;
    adxS[i] = a;
  }
  return { adx: adxS, plusDI, minusDI };
}

/** Momentum (różnica) i ROC (%) w oknie n. */
export function momentum(closes: number[], n = 10) {
  const abs = nulls(closes.length);
  const roc = nulls(closes.length);
  for (let i = n; i < closes.length; i++) {
    abs[i] = closes[i] - closes[i - n];
    roc[i] = closes[i - n] === 0 ? null : ((closes[i] - closes[i - n]) / closes[i - n]) * 100;
  }
  return { abs, roc };
}

/** Zrealizowana zmienność: roczna (%) z logarytmicznych stóp zwrotu, okno n. periodsPerYear: 252 dla dziennych. */
export function realizedVolatility(closes: number[], n = 20, periodsPerYear = 252): Series {
  const out = nulls(closes.length);
  const r: number[] = [0];
  for (let i = 1; i < closes.length; i++) r.push(Math.log(closes[i] / closes[i - 1]));
  for (let i = n; i < closes.length; i++) {
    const w = r.slice(i - n + 1, i + 1);
    const m = avg(w);
    const v = w.reduce((s, x) => s + (x - m) ** 2, 0) / (n - 1);
    out[i] = Math.sqrt(v) * Math.sqrt(periodsPerYear) * 100;
  }
  return out;
}

/** VWAP liczony od początku każdego dnia (UTC) — ma sens tylko dla danych śróddziennych z wolumenem. */
export function vwap(c: Candle[]): Series {
  const out = nulls(c.length);
  let day = '';
  let pv = 0;
  let vv = 0;
  for (let i = 0; i < c.length; i++) {
    const d = new Date(c[i].t).toISOString().slice(0, 10);
    if (d !== day) {
      day = d;
      pv = 0;
      vv = 0;
    }
    const typical = (c[i].h + c[i].l + c[i].c) / 3;
    pv += typical * c[i].v;
    vv += c[i].v;
    out[i] = vv > 0 ? pv / vv : null;
  }
  return out;
}

/** Siła relatywna względem benchmarku: (c/c0) / (b/b0) * 100. Serie muszą być wyrównane (ta sama długość). */
export function relativeStrength(closes: number[], bench: number[]): Series {
  const n = Math.min(closes.length, bench.length);
  const out = nulls(closes.length);
  if (n === 0) return out;
  const offC = closes.length - n;
  const offB = bench.length - n;
  const c0 = closes[offC];
  const b0 = bench[offB];
  for (let i = 0; i < n; i++) out[offC + i] = (closes[offC + i] / c0 / (bench[offB + i] / b0)) * 100;
  return out;
}

// ---------------------------------------------------------------------------------------------
// Poziomy, luki, wybicia, formacje świecowe
// ---------------------------------------------------------------------------------------------

export interface Level {
  price: number;
  touches: number;
  kind: 'support' | 'resistance';
  lastTouchIdx: number;
  distancePct: number; // względem ostatniego zamknięcia (ze znakiem)
}

export function supportResistance(c: Candle[], opts: { window?: number; tolPct?: number; perSide?: number } = {}): Level[] {
  const w = opts.window ?? 3;
  const tol = (opts.tolPct ?? 0.6) / 100;
  const perSide = opts.perSide ?? 3;
  if (c.length < 2 * w + 1) return [];
  const pivots: { price: number; idx: number }[] = [];
  for (let i = w; i < c.length - w; i++) {
    let isHigh = true;
    let isLow = true;
    for (let j = i - w; j <= i + w; j++) {
      if (c[j].h > c[i].h) isHigh = false;
      if (c[j].l < c[i].l) isLow = false;
    }
    if (isHigh) pivots.push({ price: c[i].h, idx: i });
    if (isLow) pivots.push({ price: c[i].l, idx: i });
  }
  pivots.sort((a, b) => a.price - b.price);
  const clusters: { sum: number; n: number; last: number }[] = [];
  for (const p of pivots) {
    const cl = clusters[clusters.length - 1];
    if (cl && Math.abs(p.price - cl.sum / cl.n) / (cl.sum / cl.n) <= tol) {
      cl.sum += p.price;
      cl.n += 1;
      cl.last = Math.max(cl.last, p.idx);
    } else clusters.push({ sum: p.price, n: 1, last: p.idx });
  }
  const last = c[c.length - 1].c;
  const levels: Level[] = clusters
    .filter((cl) => cl.n >= 2)
    .map((cl) => {
      const price = cl.sum / cl.n;
      return {
        price,
        touches: cl.n,
        kind: price < last ? ('support' as const) : ('resistance' as const),
        lastTouchIdx: cl.last,
        distancePct: ((price - last) / last) * 100,
      };
    });
  const below = levels.filter((l) => l.kind === 'support').sort((a, b) => b.price - a.price).slice(0, perSide);
  const above = levels.filter((l) => l.kind === 'resistance').sort((a, b) => a.price - b.price).slice(0, perSide);
  return [...above.reverse(), ...below];
}

export interface Gap {
  index: number;
  t: number;
  type: 'up' | 'down';
  sizePct: number;
  filled: boolean;
}

export function gaps(c: Candle[], minPct = 0.5, lookback = 120): Gap[] {
  const out: Gap[] = [];
  const start = Math.max(1, c.length - lookback);
  for (let i = start; i < c.length; i++) {
    const prev = c[i - 1];
    if (c[i].l > prev.h && ((c[i].l - prev.h) / prev.h) * 100 >= minPct) {
      let filled = false;
      for (let j = i; j < c.length; j++) if (c[j].l <= prev.h) { filled = true; break; }
      out.push({ index: i, t: c[i].t, type: 'up', sizePct: ((c[i].l - prev.h) / prev.h) * 100, filled });
    } else if (c[i].h < prev.l && ((prev.l - c[i].h) / prev.l) * 100 >= minPct) {
      let filled = false;
      for (let j = i; j < c.length; j++) if (c[j].h >= prev.l) { filled = true; break; }
      out.push({ index: i, t: c[i].t, type: 'down', sizePct: ((prev.l - c[i].h) / prev.l) * 100, filled });
    }
  }
  return out;
}

export interface Breakout {
  index: number;
  t: number;
  dir: 'up' | 'down';
  level: number;
  volumeConfirmed: boolean | null;
  status: 'niepotwierdzone' | 'utrzymane' | 'potencjalnie fałszywe';
}

/** Wybicie = zamknięcie powyżej najwyższego (poniżej najniższego) szczytu z ostatnich `lookback` świec. */
export function breakouts(c: Candle[], lookback = 20, confirmBars = 3, recent = 60): Breakout[] {
  const out: Breakout[] = [];
  const from = Math.max(lookback, c.length - recent);
  for (let i = from; i < c.length; i++) {
    const win = c.slice(i - lookback, i);
    const hi = Math.max(...win.map((x) => x.h));
    const lo = Math.min(...win.map((x) => x.l));
    const avgVol = avg(win.map((x) => x.v));
    let dir: 'up' | 'down' | null = null;
    if (c[i].c > hi) dir = 'up';
    else if (c[i].c < lo) dir = 'down';
    if (!dir) continue;
    const level = dir === 'up' ? hi : lo;
    const after = c.slice(i + 1, i + 1 + confirmBars);
    let status: Breakout['status'] = 'niepotwierdzone';
    if (after.length === confirmBars) {
      const failed = after.some((x) => (dir === 'up' ? x.c < level : x.c > level));
      status = failed ? 'potencjalnie fałszywe' : 'utrzymane';
    }
    out.push({ index: i, t: c[i].t, dir, level, volumeConfirmed: avgVol > 0 ? c[i].v > 1.5 * avgVol : null, status });
  }
  return out;
}

export interface CandlePattern {
  index: number;
  t: number;
  name: 'doji' | 'młot' | 'objęcie hossy' | 'objęcie bessy';
  bias: Bias;
}

export function candlePatterns(c: Candle[], lookback = 10): CandlePattern[] {
  const out: CandlePattern[] = [];
  for (let i = Math.max(1, c.length - lookback); i < c.length; i++) {
    const x = c[i];
    const range = x.h - x.l;
    if (range <= 0) continue;
    const body = Math.abs(x.c - x.o);
    const upper = x.h - Math.max(x.o, x.c);
    const lower = Math.min(x.o, x.c) - x.l;
    if (body <= 0.1 * range) out.push({ index: i, t: x.t, name: 'doji', bias: 'neutral' });
    else if (lower >= 2 * body && upper <= 0.3 * body + 0.05 * range && Math.min(x.o, x.c) >= x.l + 0.6 * range)
      out.push({ index: i, t: x.t, name: 'młot', bias: 'bullish' });
    const p = c[i - 1];
    if (p.c < p.o && x.c > x.o && x.o <= p.c && x.c >= p.o) out.push({ index: i, t: x.t, name: 'objęcie hossy', bias: 'bullish' });
    if (p.c > p.o && x.c < x.o && x.o >= p.c && x.c <= p.o) out.push({ index: i, t: x.t, name: 'objęcie bessy', bias: 'bearish' });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Agregacja: trend, sygnały, sprzeczności
// ---------------------------------------------------------------------------------------------

export interface Trend {
  direction: 'wzrostowy' | 'spadkowy' | 'boczny';
  strength: 'słaby' | 'umiarkowany' | 'silny' | 'nieokreślona';
  reasons: string[];
}

export interface Signal {
  id: string;
  label: string;
  bias: Bias;
  value?: string;
  explanation: string;
}

export interface TechnicalPack {
  series: Record<string, Series>;
  last: Record<string, number | null>;
  trend: Trend;
  levels: Level[];
  gaps: Gap[];
  breakouts: Breakout[];
  patterns: CandlePattern[];
  signals: Signal[];
  conflict: { hasConflict: boolean; text: string };
  notes: string[];
}

const lastOf = (s: Series): number | null => (s.length ? s[s.length - 1] : null);
const f = (x: number | null | undefined, d = 2) => (x === null || x === undefined || Number.isNaN(x) ? '—' : x.toFixed(d));

function crossedRecently(a: Series, b: Series, bars: number): 'up' | 'down' | null {
  const n = a.length;
  for (let i = n - 1; i >= Math.max(1, n - bars); i--) {
    const a0 = a[i - 1], a1 = a[i], b0 = b[i - 1], b1 = b[i];
    if (a0 === null || a1 === null || b0 === null || b1 === null) continue;
    if (a0 <= b0 && a1 > b1) return 'up';
    if (a0 >= b0 && a1 < b1) return 'down';
  }
  return null;
}

export function analyze(c: Candle[], opts: { bench?: Candle[]; intraday?: boolean; periodsPerYear?: number; closeOnly?: boolean } = {}): TechnicalPack {
  const closes = c.map((x) => x.c);
  const notes: string[] = [];
  const s: Record<string, Series> = {};
  s.sma20 = sma(closes, 20);
  s.sma50 = sma(closes, 50);
  s.sma200 = sma(closes, 200);
  s.ema12 = ema(closes, 12);
  s.ema26 = ema(closes, 26);
  const bb = bollinger(closes, 20, 2);
  s.bbUpper = bb.upper;
  s.bbMid = bb.mid;
  s.bbLower = bb.lower;
  s.pctB = bb.pctB;
  s.bandwidth = bb.bandwidth;
  s.rsi = rsi(closes, 14);
  const m = macd(closes);
  s.macd = m.macd;
  s.macdSignal = m.signal;
  s.macdHist = m.hist;
  s.atr = atr(c, 14);
  const ad = adx(c, 14);
  s.adx = ad.adx;
  s.plusDI = ad.plusDI;
  s.minusDI = ad.minusDI;
  if (opts.closeOnly) {
    // Bez H/L te wskaźniki byłyby zaniżone — lepiej pokazać brak danych niż fałszywą liczbę.
    for (const k of ['atr', 'adx', 'plusDI', 'minusDI']) s[k] = c.map(() => null);
    notes.push('Źródło podaje tylko kursy zamknięcia: ATR, ADX, luki i formacje świecowe są niedostępne.');
  }
  const mo = momentum(closes, 10);
  s.momentum = mo.abs;
  s.roc10 = mo.roc;
  s.volatility = realizedVolatility(closes, 20, opts.periodsPerYear ?? (opts.intraday ? 252 * 7 : 252));
  const hasVolume = c.some((x) => x.v > 0);
  if (opts.intraday && hasVolume) s.vwap = vwap(c);
  else if (opts.intraday) notes.push('VWAP niedostępny: dostawca nie zwrócił wolumenu.');
  if (opts.bench && opts.bench.length > 1) s.relStrength = relativeStrength(closes, opts.bench.map((x) => x.c));

  const price = closes[closes.length - 1];
  const last: Record<string, number | null> = { price };
  for (const k of Object.keys(s)) last[k] = lastOf(s[k]);
  if (c.length < 200) notes.push(`Za mało świec (${c.length}) dla SMA200 — wskaźniki długoterminowe niedostępne.`);

  // --- Trend ---------------------------------------------------------------------------------
  const reasons: string[] = [];
  let score = 0;
  const sma20 = last.sma20, sma50 = last.sma50, sma200 = last.sma200;
  if (sma50 !== null && sma50 !== undefined) {
    if (price > sma50) { score += 1; reasons.push('cena powyżej SMA50'); } else { score -= 1; reasons.push('cena poniżej SMA50'); }
  }
  if (sma200 !== null && sma200 !== undefined) {
    if (price > sma200) { score += 1; reasons.push('cena powyżej SMA200'); } else { score -= 1; reasons.push('cena poniżej SMA200'); }
  }
  const s20 = s.sma20;
  if (s20.length > 10 && s20[s20.length - 1] !== null && s20[s20.length - 11] !== null) {
    const slope = ((s20[s20.length - 1] as number) - (s20[s20.length - 11] as number)) / (s20[s20.length - 11] as number);
    if (slope > 0.005) { score += 1; reasons.push('SMA20 rośnie'); } else if (slope < -0.005) { score -= 1; reasons.push('SMA20 spada'); }
  }
  if (sma20 !== null && sma50 !== null && sma20 !== undefined && sma50 !== undefined) {
    if (sma20 > sma50) { score += 1; reasons.push('SMA20 powyżej SMA50'); } else { score -= 1; reasons.push('SMA20 poniżej SMA50'); }
  }
  const adxLast = last.adx;
  let strength: Trend['strength'] = opts.closeOnly ? 'nieokreślona' : 'słaby';
  if (adxLast !== null && adxLast !== undefined) {
    strength = adxLast >= 40 ? 'silny' : adxLast >= 25 ? 'umiarkowany' : 'słaby';
    reasons.push(`ADX ${f(adxLast, 1)}`);
  }
  const direction: Trend['direction'] = score >= 2 ? 'wzrostowy' : score <= -2 ? 'spadkowy' : 'boczny';
  if (!opts.closeOnly && direction === 'boczny' && (adxLast ?? 0) < 20) strength = 'słaby';
  const trend: Trend = { direction, strength, reasons };

  // --- Sygnały ---------------------------------------------------------------------------------
  const signals: Signal[] = [];
  const r = last.rsi;
  if (r !== null && r !== undefined) {
    if (r >= 70) signals.push({ id: 'rsi', label: 'RSI', bias: 'bearish', value: f(r, 1), explanation: `RSI ${f(r, 1)} ≥ 70: wykupienie. Cena szybko rosła; ryzyko korekty rośnie, ale w silnym trendzie RSI potrafi długo zostać wysoko.` });
    else if (r <= 30) signals.push({ id: 'rsi', label: 'RSI', bias: 'bullish', value: f(r, 1), explanation: `RSI ${f(r, 1)} ≤ 30: wyprzedanie. Cena mocno spadła; możliwe odbicie, ale w trendzie spadkowym wyprzedanie bywa długotrwałe.` });
    else signals.push({ id: 'rsi', label: 'RSI', bias: 'neutral', value: f(r, 1), explanation: `RSI ${f(r, 1)}: strefa neutralna (30–70), brak skrajnej presji kupujących lub sprzedających.` });
  }
  const mh = last.macdHist, ml = last.macd, msig = last.macdSignal;
  if (mh !== null && mh !== undefined && ml !== null && msig !== null) {
    const cr = crossedRecently(s.macd, s.macdSignal, 3);
    const crText = cr === 'up' ? ' W ostatnich 3 świecach linia MACD przecięła sygnał od dołu.' : cr === 'down' ? ' W ostatnich 3 świecach linia MACD przecięła sygnał od góry.' : '';
    signals.push({ id: 'macd', label: 'MACD', bias: mh > 0 ? 'bullish' : mh < 0 ? 'bearish' : 'neutral', value: f(mh, 3), explanation: `Histogram MACD ${mh > 0 ? 'dodatni' : 'ujemny'} (${f(mh, 3)}): ${mh > 0 ? 'momentum sprzyja kupującym' : 'momentum sprzyja sprzedającym'}.${crText}` });
  }
  if (sma50 !== null && sma50 !== undefined) {
    signals.push({ id: 'sma50', label: 'Cena vs SMA50', bias: price > sma50 ? 'bullish' : 'bearish', value: `${f(((price - sma50) / sma50) * 100, 1)}%`, explanation: `Cena jest ${price > sma50 ? 'powyżej' : 'poniżej'} średniej z 50 świec (${f(sma50)}), czyli trend średnioterminowy ${price > sma50 ? 'sprzyja wzrostom' : 'jest osłabiony'}.` });
  }
  if (sma200 !== null && sma200 !== undefined) {
    signals.push({ id: 'sma200', label: 'Cena vs SMA200', bias: price > sma200 ? 'bullish' : 'bearish', value: `${f(((price - sma200) / sma200) * 100, 1)}%`, explanation: `Cena ${price > sma200 ? 'powyżej' : 'poniżej'} średniej z 200 świec (${f(sma200)}) — popularna granica trendu długoterminowego.` });
    const x = crossedRecently(s.sma50, s.sma200, 10);
    if (x) signals.push({ id: 'cross', label: x === 'up' ? 'Złoty krzyż' : 'Krzyż śmierci', bias: x === 'up' ? 'bullish' : 'bearish', explanation: `W ostatnich 10 świecach SMA50 przecięła SMA200 ${x === 'up' ? 'od dołu' : 'od góry'}. To sygnał opóźniony — często pojawia się już po dużym ruchu ceny.` });
  }
  const pb = last.pctB;
  if (pb !== null && pb !== undefined) {
    if (pb > 1) signals.push({ id: 'bb', label: 'Bollinger', bias: 'bearish', value: f(pb, 2), explanation: 'Cena zamyka się powyżej górnej wstęgi: ruch rozciągnięty. W silnym trendzie cena może „jechać po wstędze”, więc to nie jest sygnał sprzedaży sam w sobie.' });
    else if (pb < 0) signals.push({ id: 'bb', label: 'Bollinger', bias: 'bullish', value: f(pb, 2), explanation: 'Cena zamyka się poniżej dolnej wstęgi: ruch rozciągnięty w dół; możliwe odbicie, ale w trendzie spadkowym cena może pozostać przy dolnej wstędze.' });
    else signals.push({ id: 'bb', label: 'Bollinger', bias: 'neutral', value: f(pb, 2), explanation: `Cena w obrębie wstęg (%B = ${f(pb, 2)}).` });
    const bwS = s.bandwidth.filter((x): x is number => x !== null).slice(-120);
    const bwL = last.bandwidth;
    if (bwS.length >= 60 && bwL !== null && bwL !== undefined) {
      const rank = bwS.filter((x) => x <= bwL).length / bwS.length;
      if (rank <= 0.2) signals.push({ id: 'squeeze', label: 'Ścieśnienie wstęg', bias: 'neutral', explanation: 'Wstęgi Bollingera są wąskie względem ostatnich ~120 świec: zmienność jest niska, często poprzedza silniejszy ruch (kierunek nieznany).' });
    }
  }
  if (adxLast !== null && adxLast !== undefined && last.plusDI !== null && last.minusDI !== null) {
    const dirUp = (last.plusDI as number) > (last.minusDI as number);
    signals.push({ id: 'adx', label: 'ADX', bias: adxLast >= 25 ? (dirUp ? 'bullish' : 'bearish') : 'neutral', value: f(adxLast, 1), explanation: adxLast >= 25 ? `ADX ${f(adxLast, 1)}: trend jest wyraźny, a przewagę mają ${dirUp ? 'kupujący (+DI > −DI)' : 'sprzedający (−DI > +DI)'}.` : `ADX ${f(adxLast, 1)} < 25: brak wyraźnego trendu — sygnały z oscylatorów (RSI) są wtedy wiarygodniejsze niż sygnały trendowe.` });
  }
  const roc = last.roc10;
  if (roc !== null && roc !== undefined) signals.push({ id: 'mom', label: 'Momentum (10)', bias: roc > 1 ? 'bullish' : roc < -1 ? 'bearish' : 'neutral', value: `${f(roc, 1)}%`, explanation: `Zmiana ceny w 10 świecach: ${f(roc, 1)}%.` });
  if (hasVolume && c.length > 21) {
    const av = avg(c.slice(-21, -1).map((x) => x.v));
    if (av > 0) {
      const ratio = c[c.length - 1].v / av;
      if (ratio >= 1.5) signals.push({ id: 'vol', label: 'Wolumen', bias: 'neutral', value: `${f(ratio, 1)}×`, explanation: `Wolumen ostatniej świecy jest ${f(ratio, 1)}× większy od średniej z 20 poprzednich — ruch ma potwierdzenie obrotem (kierunek wynika z ceny).` });
    }
  }

  const lv = supportResistance(c);
  const gp = opts.closeOnly ? [] : gaps(c);
  const bo = breakouts(c);
  const pt = opts.closeOnly ? [] : candlePatterns(c);
  const lastBo = bo.filter((b) => b.index >= c.length - 5).pop();
  if (lastBo) signals.push({ id: 'breakout', label: lastBo.dir === 'up' ? 'Wybicie w górę' : 'Wybicie w dół', bias: lastBo.dir === 'up' ? 'bullish' : 'bearish', explanation: `Zamknięcie ${lastBo.dir === 'up' ? 'powyżej' : 'poniżej'} ${f(lastBo.level)} (ekstremum z 20 świec). Status: ${lastBo.status}${lastBo.volumeConfirmed === true ? ', z potwierdzeniem wolumenem' : lastBo.volumeConfirmed === false ? ', bez potwierdzenia wolumenem' : ''}. Część wybić okazuje się fałszywa.` });

  // --- Sprzeczności ------------------------------------------------------------------------------
  const bull = signals.filter((x) => x.bias === 'bullish').map((x) => x.label);
  const bear = signals.filter((x) => x.bias === 'bearish').map((x) => x.label);
  const hasConflict = bull.length >= 2 && bear.length >= 2;
  const conflict = {
    hasConflict,
    text: hasConflict
      ? `Sygnały są sprzeczne. Pro-wzrostowe: ${bull.join(', ')}. Pro-spadkowe: ${bear.join(', ')}. Gdy wskaźniki trendu i oscylatory mówią co innego, zwykle oznacza to fazę przejściową — warto poczekać na potwierdzenie lub zmniejszyć rozmiar pozycji.`
      : bull.length + bear.length === 0
        ? 'Brak wyraźnych sygnałów kierunkowych.'
        : `Sygnały są w większości zgodne (${bull.length} pro-wzrostowych, ${bear.length} pro-spadkowych).`,
  };

  return { series: s, last, trend, levels: lv, gaps: gp, breakouts: bo, patterns: pt, signals, conflict, notes };
}

/** Współczynnik korelacji Pearsona dwóch serii tej samej długości. */
export function pearson(a: number[], b: number[]): number | null {
  const n = Math.min(a.length, b.length);
  if (n < 3) return null;
  const x = a.slice(-n), y = b.slice(-n);
  const mx = avg(x), my = avg(y);
  let sxy = 0, sxx = 0, syy = 0;
  for (let i = 0; i < n; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  if (sxx === 0 || syy === 0) return null;
  return sxy / Math.sqrt(sxx * syy);
}

export function returns(closes: number[]): number[] {
  const r: number[] = [];
  for (let i = 1; i < closes.length; i++) r.push(closes[i] / closes[i - 1] - 1);
  return r;
}

export function correlationMatrix(closesById: Record<string, number[]>): { ids: string[]; matrix: (number | null)[][] } {
  const ids = Object.keys(closesById);
  const rets = ids.map((id) => returns(closesById[id]));
  return { ids, matrix: ids.map((_, i) => ids.map((__, j) => (i === j ? 1 : pearson(rets[i], rets[j])))) };
}

/** Maksymalne obsunięcie (%, wartość ujemna lub 0) z serii wartości. */
export function maxDrawdownPct(values: number[]): number {
  let peak = -Infinity;
  let mdd = 0;
  for (const v of values) {
    if (v > peak) peak = v;
    if (peak > 0) mdd = Math.min(mdd, ((v - peak) / peak) * 100);
  }
  return mdd;
}
