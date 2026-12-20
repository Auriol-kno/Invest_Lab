// Generator danych DEMONSTRACYJNYCH. Dane są syntetyczne (deterministyczny błądzenie losowe z ziarna symbolu)
// i NIE odzwierciedlają rzeczywistych notowań. Każda odpowiedź jest oznaczona mode: 'demo'.
import type { Candle, Instrument, Interval, Quote } from '../types';
import type { MarketProvider } from './types';

function hash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}
function mulberry32(a: number) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const normal = (rnd: () => number) => {
  const u = Math.max(rnd(), 1e-12), v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

const DAY = 86400000;
const START = Date.UTC(2019, 0, 1);

function lastBusinessDay(now: number): number {
  let d = new Date(now);
  let t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  for (;;) {
    const wd = new Date(t).getUTCDay();
    if (wd !== 0 && wd !== 6) return t;
    t -= DAY;
  }
}

const dailyCache = new Map<string, { end: number; candles: Candle[] }>();

/** Dzienne świece syntetyczne od 2019 do ostatniego dnia roboczego; ostatni close skalowany do demoBase. */
export function demoDaily(inst: Instrument, now = Date.now()): Candle[] {
  const end = lastBusinessDay(now);
  const cached = dailyCache.get(inst.id);
  if (cached && cached.end === end) return cached.candles;
  const rnd = mulberry32(hash(inst.id));
  const closes: number[] = [];
  const days: number[] = [];
  let price = 100;
  let drift = 0;
  let volState = 1;
  for (let t = START; t <= end; t += DAY) {
    const wd = new Date(t).getUTCDay();
    if (wd === 0 || wd === 6) continue;
    drift = 0.97 * drift + 0.0004 * normal(rnd);
    volState = Math.max(0.5, Math.min(2.5, 0.96 * volState + 0.04 + 0.12 * Math.abs(normal(rnd)) * 0.3));
    const ret = drift + inst.demoDailyVol * volState * normal(rnd) + 0.0002;
    price *= Math.exp(ret);
    closes.push(price);
    days.push(t);
  }
  const scale = inst.demoBase / closes[closes.length - 1];
  const hasVol = inst.kind === 'stock' || inst.kind === 'etf';
  const candles: Candle[] = closes.map((c0, i) => {
    const c = c0 * scale;
    const prev = i === 0 ? c : closes[i - 1] * scale;
    const gap = 1 + 0.25 * inst.demoDailyVol * normal(rnd);
    const o = prev * gap;
    const spread = Math.abs(normal(rnd)) * inst.demoDailyVol * 0.6;
    const h = Math.max(o, c) * (1 + spread);
    const l = Math.min(o, c) * (1 - spread);
    const v = hasVol ? Math.round(2_000_000 * Math.exp(0.45 * normal(rnd)) * (1 + 8 * Math.abs(c - prev) / prev)) : 0;
    return { t: days[i], o, h, l, c, v };
  });
  dailyCache.set(inst.id, { end, candles });
  return candles;
}

export function aggregate(daily: Candle[], to: 'w' | 'm'): Candle[] {
  const out: Candle[] = [];
  let key = '';
  for (const c of daily) {
    const d = new Date(c.t);
    let k: string;
    if (to === 'm') k = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    else {
      const monday = new Date(c.t - ((d.getUTCDay() + 6) % 7) * DAY);
      k = monday.toISOString().slice(0, 10);
    }
    if (k !== key) { key = k; out.push({ ...c }); }
    else {
      const x = out[out.length - 1];
      x.h = Math.max(x.h, c.h); x.l = Math.min(x.l, c.l); x.c = c.c; x.v += c.v;
    }
  }
  return out;
}

/** Śróddzienne świece syntetyczne zakotwiczone w dziennych (most Browna), sesja 09:00–16:00 UTC (stała, uproszczona). */
function demoIntraday(inst: Instrument, daily: Candle[], interval: '1h' | '15min', days = 15): Candle[] {
  const per = interval === '1h' ? 7 : 28;
  const stepMs = interval === '1h' ? 3600_000 : 900_000;
  const out: Candle[] = [];
  const rnd = mulberry32(hash(inst.id + interval));
  const slice = daily.slice(-days);
  for (let di = 0; di < slice.length; di++) {
    const d = slice[di];
    const prevClose = di === 0 ? d.o : slice[di - 1].c;
    const sigma = (inst.demoDailyVol / Math.sqrt(per)) * prevClose;
    const walk: number[] = [];
    let p = prevClose;
    for (let i = 0; i < per; i++) { p += sigma * normal(rnd); walk.push(p); }
    const drift = (d.c - walk[per - 1]) / per;
    const path = walk.map((x, i) => x + drift * (i + 1));
    let o = prevClose;
    for (let i = 0; i < per; i++) {
      const c = path[i];
      const wick = Math.abs(normal(rnd)) * sigma * 0.5;
      out.push({ t: d.t + 9 * 3600_000 + i * stepMs, o, h: Math.max(o, c) + wick, l: Math.min(o, c) - wick, c, v: d.v ? Math.round((d.v / per) * (0.6 + rnd() * 0.8)) : 0 });
      o = c;
    }
  }
  return out;
}

export const demoProvider: MarketProvider = {
  id: 'demo',
  label: 'DEMO (dane syntetyczne)',
  mode: 'demo',
  supportsQuote: () => true,
  supportsCandles: () => true,
  async getQuote(inst: Instrument): Promise<Quote> {
    const d = demoDaily(inst);
    const last = d[d.length - 1];
    const prev = d[d.length - 2];
    return { id: inst.id, price: last.c, prevClose: prev.c, change: last.c - prev.c, changePct: ((last.c - prev.c) / prev.c) * 100, currency: inst.currency, asOf: last.t, mode: 'demo', source: 'demo' };
  },
  async getCandles(inst: Instrument, interval: Interval, bars: number): Promise<Candle[]> {
    const d = demoDaily(inst);
    let c: Candle[];
    if (interval === '1d') c = d;
    else if (interval === '1w') c = aggregate(d, 'w');
    else if (interval === '1mo') c = aggregate(d, 'm');
    else c = demoIntraday(inst, d, interval);
    return c.slice(-bars);
  },
};
