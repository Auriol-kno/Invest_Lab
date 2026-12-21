// Rejestr dostawców: wybór źródła, kolejka zapasowa, cache, limity. Zasady:
//  • dane syntetyczne (DEMO) są WYŁĄCZNIE w trybie DATA_MODE=demo (testy) — nigdy jako zastępstwo;
//  • gdy źródło zawiedzie, próbujemy następnego PRAWDZIWEGO źródła; gdy żadne nie ma danych, zwracamy błąd;
//  • najpierw źródła bez klucza i bez limitów, żeby oszczędzać darmowe limity Twelve Data / Massive.
import { getConfig, type AppConfig } from '../config';
import { ProviderError, RateLimiter, TtlCache } from '../http';
import { clearSharedCache } from '../sharedCache';
import type { Candle, DataEnvelope, Instrument, Interval, Quote } from '../types';
import { demoProvider } from './demo';
import { makeEodhd } from './eodhd';
import { makeFinnhub } from './finnhub';
import { makeCboe, makeCoinbase, makeEcb, makeFred, makeGoldApi, makeNbp, makeTreasury } from './free';
import { makeMassive } from './massive';
import { makeStooq } from './stooq';
import { makeTwelveData } from './twelvedata';
import type { MarketProvider, ProviderId } from './types';

export const cache = new TtlCache(800);
const rawCache = new TtlCache(300);
const limiters: Record<string, RateLimiter> = {};
const limiter = (name: string, perMin: number, perDay: number) => (limiters[name] ??= new RateLimiter(perMin, perDay));
/** Pamięć trwałych odmów (np. „symbol poza darmowym planem"), żeby nie palić na nie limitu. */
const denied = new Map<string, number>();
const DENY_MS = 6 * 3600_000;

/** `keepShared` symuluje zimny start: znika pamięć procesu, wspólny cache zostaje. */
export function resetProviderState(keepShared = false) {
  cache.clear(); rawCache.clear(); denied.clear();
  if (!keepShared) clearSharedCache();
  for (const k of Object.keys(limiters)) delete limiters[k];
}

export function liveProviders(cfg: AppConfig): MarketProvider[] {
  if (cfg.dataMode === 'demo') return [];
  const out: MarketProvider[] = [makeCoinbase(), makeNbp(rawCache), makeEcb(rawCache), makeCboe(rawCache), makeTreasury(rawCache), makeGoldApi()];
  if (cfg.fred.key) out.push(makeFred(cfg.fred.key, rawCache));
  if (cfg.eodhd.key) out.push(makeEodhd(cfg.eodhd.key, rawCache));
  if (cfg.stooq.key) out.push(makeStooq(cfg.stooq.key, rawCache));
  if (cfg.finnhub.key) out.push(makeFinnhub({ key: cfg.finnhub.key }));
  if (cfg.twelvedata.key) out.push(makeTwelveData({ key: cfg.twelvedata.key, limiter: limiter('twelvedata', cfg.twelvedata.perMin, cfg.twelvedata.perDay) }));
  if (cfg.massive.key) out.push(makeMassive({ key: cfg.massive.key, limiter: limiter('massive', 5, 5000) }));
  return out;
}

const ORDER_US: ProviderId[] = ['finnhub', 'twelvedata', 'stooq', 'massive'];
const ORDER_OTHER: ProviderId[] = ['coinbase', 'nbp', 'ecb', 'treasury', 'cboe', 'fred', 'stooq', 'eodhd', 'goldapi', 'finnhub', 'twelvedata', 'massive'];
export const isUsListed = (i: Instrument) => (i.kind === 'stock' || i.kind === 'etf') && i.currency === 'USD';

export function candidates(inst: Instrument, need: 'quote' | 'candles', interval: Interval, cfg = getConfig()): MarketProvider[] {
  if (cfg.dataMode === 'demo') return [demoProvider];
  const live = liveProviders(cfg);
  return (isUsListed(inst) ? ORDER_US : ORDER_OTHER)
    .map((id) => live.find((p) => p.id === id))
    .filter((p): p is MarketProvider => !!p && (need === 'quote' ? p.supportsQuote(inst) : p.supportsCandles(inst, interval)));
}

function noSource(inst: Instrument, need: 'quote' | 'candles', interval: Interval): ProviderError {
  if (need === 'candles' && (interval === '1h' || interval === '15min') && !isUsListed(inst)) return new ProviderError('Dane śróddzienne nie są dostępne dla tego instrumentu w darmowych źródłach — wybierz interwał 1D, 1T lub 1M.', 'registry', 'unsupported');
  const keys = isUsListed(inst) ? (need === 'quote' ? 'Finnhub lub Twelve Data' : 'Twelve Data') : inst.symbols.fred ? 'FRED' : inst.symbols.eodhd ? 'EODHD' : null;
  return keys
    ? new ProviderError(`Wymaga darmowego klucza ${keys}.`, 'registry', 'no_key')
    : new ProviderError(need === 'candles' ? 'Darmowe źródła nie udostępniają historii tego instrumentu.' : 'Brak darmowego źródła dla tego instrumentu.', 'registry', 'unsupported');
}

/** Próbuje kolejnych prawdziwych źródeł; zwraca pierwszy sukces albo najbardziej użyteczny błąd. */
async function firstOk<T>(inst: Instrument, need: 'quote' | 'candles', interval: Interval, cfg: AppConfig, run: (p: MarketProvider) => Promise<T>): Promise<{ p: MarketProvider; data: T }> {
  let err: ProviderError | undefined;
  for (const p of candidates(inst, need, interval, cfg)) {
    const dk = `${p.id}:${inst.id}:${need}`;
    if ((denied.get(dk) ?? 0) > Date.now()) continue;
    try {
      return { p, data: await run(p) };
    } catch (e) {
      if (!(e instanceof ProviderError)) throw e;
      if (e.code === 'plan' || (e.code === 'not_found' && p.id !== 'nbp')) denied.set(dk, Date.now() + DENY_MS);
      if (e.code === 'no_key') denied.set(dk, Date.now() + 1800_000);
      if (!err || e.code === 'rate_limited' || e.code === 'network' || e.code === 'auth') err = e;
    }
  }
  if (!err || err.code === 'plan' || err.code === 'not_found' || err.code === 'unsupported' || err.code === 'no_key') throw noSource(inst, need, interval);
  throw err;
}

/** Jak długo trzymać kwotowanie: strumieniowe krótko, publikowane raz dziennie dłużej. */
const quoteTtl = (p: MarketProvider) => (p.mode === 'demo' ? 15_000 : p.id === 'coinbase' ? 30_000 : p.id === 'finnhub' || p.id === 'goldapi' ? 60_000 : 180_000);
const candleTtl = (iv: Interval, live: boolean) => (!live ? 60_000 : iv === '15min' || iv === '1h' ? 120_000 : 900_000);
const DEMO_NOTICE = 'Tryb DEMO (DATA_MODE=demo): dane syntetyczne, nie są notowaniami.';

const NOTES: Partial<Record<ProviderId, (i: Instrument) => string>> = {
  nbp: (i) => (i.symbols.nbp === 'gold' ? 'Cena złota NBP przeliczona z PLN/g na USD/uncję — wartość przybliżona, publikowana raz dziennie.' : 'Kurs średni NBP, publikowany raz dziennie.'),
  ecb: () => 'Kurs referencyjny EBC, publikowany raz dziennie.',
  fred: () => 'Kurs zamknięcia z bazy FRED — opóźnienie co najmniej 1 dzień roboczy.',
  cboe: () => 'Kurs zamknięcia z plików historycznych Cboe, aktualizowanych raz dziennie.',
  treasury: () => 'Rentowność publikowana raz dziennie przez Departament Skarbu USA.',
  stooq: () => 'Dane dzienne Stooq.',
  eodhd: () => 'Kurs zamknięcia z EODHD, aktualizowany raz dziennie po sesji; historia do 1 roku.',
};
const noticeFor = (p: MarketProvider, i: Instrument) => (p.mode === 'demo' ? DEMO_NOTICE : NOTES[p.id]?.(i));

export async function getQuote(inst: Instrument, cfg = getConfig()): Promise<DataEnvelope<Quote>> {
  const { p, data } = await firstOk(inst, 'quote', '1d', cfg, (x) => cache.get(`q:${x.id}:${inst.id}`, quoteTtl(x), () => x.getQuote(inst)));
  return { mode: p.mode, source: p.id, sourceLabel: p.label, fetchedAt: Date.now(), data, notice: noticeFor(p, inst), closeOnly: !!p.closeOnly };
}

export async function getCandles(inst: Instrument, interval: Interval, bars: number, cfg = getConfig()): Promise<DataEnvelope<Candle[]>> {
  const n = Math.max(20, Math.min(bars, 1500));
  const { p, data } = await firstOk(inst, 'candles', interval, cfg, async (x) => {
    const c = await cache.get(`c:${x.id}:${inst.id}:${interval}:${n}`, candleTtl(interval, x.mode === 'live'), () => x.getCandles(inst, interval, n));
    if (!c.length) throw new ProviderError(`Dostawca ${x.label} nie zwrócił świec dla ${inst.id}.`, x.id, 'not_found');
    return c;
  });
  return { mode: p.mode, source: p.id, sourceLabel: p.label, fetchedAt: Date.now(), data, notice: noticeFor(p, inst), closeOnly: !!p.closeOnly };
}
