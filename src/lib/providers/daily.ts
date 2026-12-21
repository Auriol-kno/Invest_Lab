// Wspólna baza dla źródeł publikujących dane DZIENNE (NBP, EBC/Frankfurter, FRED, Stooq).
// Kwotowanie = ostatnia publikacja vs poprzednia; świece tygodniowe i miesięczne powstają z dziennych.
import { ProviderError, TtlCache } from '../http';
import type { Candle, Instrument, Interval, Quote } from '../types';
import type { MarketProvider } from './types';

const DAY = 86_400_000;
export const isoDay = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Świeca z samego kursu zamknięcia/fixingu (źródło nie podaje O/H/L ani wolumenu). */
export const closeCandle = (day: string, c: number): Candle => ({ t: Date.parse(`${day}T00:00:00Z`), o: c, h: c, l: c, c, v: 0 });

/** Agregacja świec dziennych do tygodni (od poniedziałku) lub miesięcy. t = początek okresu. */
export function aggregate(c: Candle[], iv: '1w' | '1mo'): Candle[] {
  const out: Candle[] = [];
  for (const x of c) {
    const d = new Date(x.t);
    const t = iv === '1mo' ? Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1) : Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
    const p = out[out.length - 1];
    if (p && p.t === t) { p.h = Math.max(p.h, x.h); p.l = Math.min(p.l, x.l); p.c = x.c; p.v += x.v; } else out.push({ ...x, t });
  }
  return out;
}

/** Ile dni kalendarzowych wstecz trzeba pobrać, żeby mieć `bars` świec (z zapasem na święta). */
export const daysFor = (iv: Interval, bars: number) => (iv === '1w' ? bars * 7 + 14 : iv === '1mo' ? bars * 31 + 31 : Math.ceil(bars * 1.5) + 12);

export function quoteFromDaily(inst: Instrument, c: Candle[], source: string): Quote {
  if (c.length < 2) throw new ProviderError(`Za mało danych dziennych dla ${inst.id}.`, source, 'not_found');
  const last = c[c.length - 1], prev = c[c.length - 2];
  return { id: inst.id, price: last.c, prevClose: prev.c, change: last.c - prev.c, changePct: prev.c ? ((last.c - prev.c) / prev.c) * 100 : 0, currency: inst.currency, asOf: last.t, mode: 'live', source, delayed: true };
}

export function makeDaily(o: {
  id: MarketProvider['id']; label: string; closeOnly: boolean;
  supports: (i: Instrument) => boolean;
  /** Zwraca świece dzienne rosnąco, co najmniej za `days` dni wstecz. */
  load: (i: Instrument, days: number) => Promise<Candle[]>;
  /** Stałe progi pobierania (dni) — kilka widoków korzysta wtedy z jednego zapytania. */
  steps: number[];
  cache: TtlCache; ttlMs?: number;
}): MarketProvider {
  const daily = (i: Instrument, days: number) => {
    const step = o.steps.find((s) => s >= days);
    if (!step) throw new ProviderError(`${o.label}: tak długa historia nie jest dostępna.`, o.id, 'unsupported');
    return o.cache.get(`${o.id}:${i.id}:${step}`, o.ttlMs ?? 1_800_000, () => o.load(i, step));
  };
  return {
    id: o.id, label: o.label, mode: 'live', closeOnly: o.closeOnly,
    supportsQuote: o.supports,
    supportsCandles: (i, iv) => o.supports(i) && iv !== '1h' && iv !== '15min',
    getQuote: async (i) => quoteFromDaily(i, await daily(i, 14), o.id),
    async getCandles(i, iv, bars) {
      const c = await daily(i, daysFor(iv, bars));
      return (iv === '1w' || iv === '1mo' ? aggregate(c, iv) : c).slice(-bars);
    },
  };
}
export const daysAgo = (days: number, now = Date.now()) => isoDay(now - days * DAY);
