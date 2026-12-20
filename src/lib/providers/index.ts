// Rejestr dostawców: wybór źródła, cache, limity. Zasady:
//  • dane DEMO są zawsze oznaczone (mode: 'demo') i nigdy nie zastępują po cichu danych rzeczywistych;
//  • błąd dostawcy live jest zwracany jako błąd — bez „cichego” przełączenia na DEMO;
//  • tryb 'auto': DEMO tylko wtedy, gdy nie skonfigurowano ŻADNEGO dostawcy live.
import { getConfig, type AppConfig } from '../config';
import { ProviderError, RateLimiter, TtlCache } from '../http';
import type { Candle, DataEnvelope, Instrument, Interval, Quote } from '../types';
import { demoProvider } from './demo';
import { makeFinnhub } from './finnhub';
import { makeMassive } from './massive';
import { makeTwelveData } from './twelvedata';
import type { MarketProvider } from './types';

export const cache = new TtlCache(800);
const limiters: Record<string, RateLimiter> = {};
const limiter = (name: string, perMin: number, perDay: number) => (limiters[name] ??= new RateLimiter(perMin, perDay));

export function resetProviderState() {
  cache.clear();
  for (const k of Object.keys(limiters)) delete limiters[k];
}

export function liveProviders(cfg: AppConfig): MarketProvider[] {
  const out: MarketProvider[] = [];
  if (cfg.twelvedata.key) out.push(makeTwelveData({ key: cfg.twelvedata.key, limiter: limiter('twelvedata', cfg.twelvedata.perMin, cfg.twelvedata.perDay) }));
  if (cfg.massive.key) out.push(makeMassive({ key: cfg.massive.key, limiter: limiter('massive', 5, 5000) }));
  if (cfg.finnhub.key) out.push(makeFinnhub({ key: cfg.finnhub.key }));
  return out;
}

export function resolveProvider(inst: Instrument, need: 'quote' | 'candles', interval: Interval, cfg = getConfig()): { provider: MarketProvider; notice?: string } {
  if (cfg.dataMode === 'demo') return { provider: demoProvider, notice: 'Tryb DEMO (DATA_MODE=demo): dane syntetyczne, nie są notowaniami.' };
  const live = liveProviders(cfg);
  if (live.length === 0) {
    if (cfg.dataMode === 'live') throw new ProviderError('Tryb live, ale nie skonfigurowano żadnego dostawcy danych (brak kluczy API).', 'registry', 'no_key');
    return { provider: demoProvider, notice: 'Brak kluczy dostawców danych — pokazuję dane DEMO (syntetyczne, nie są notowaniami).' };
  }
  const order: MarketProvider['id'][] = need === 'quote' ? ['twelvedata', 'finnhub', 'massive'] : ['twelvedata', 'massive'];
  for (const id of order) {
    const p = live.find((x) => x.id === id);
    if (p && (need === 'quote' ? p.supportsQuote(inst) : p.supportsCandles(inst, interval))) return { provider: p };
  }
  throw new ProviderError(`Żaden skonfigurowany dostawca nie obsługuje ${inst.id} (${need}${need === 'candles' ? `, ${interval}` : ''}). Sprawdź plan i mapowanie symbolu (docs/DATA_PROVIDERS.md).`, 'registry', 'unsupported');
}

const QUOTE_TTL = { live: 180_000, demo: 15_000 };
const candleTtl = (iv: Interval, live: boolean) => (!live ? 60_000 : iv === '15min' || iv === '1h' ? 120_000 : 900_000);

export async function getQuote(inst: Instrument, cfg = getConfig()): Promise<DataEnvelope<Quote>> {
  const { provider, notice } = resolveProvider(inst, 'quote', '1d', cfg);
  const live = provider.mode === 'live';
  const data = await cache.get(`q:${provider.id}:${inst.id}`, live ? QUOTE_TTL.live : QUOTE_TTL.demo, () => provider.getQuote(inst));
  return { mode: provider.mode, source: provider.id, fetchedAt: Date.now(), data, notice };
}

export async function getCandles(inst: Instrument, interval: Interval, bars: number, cfg = getConfig()): Promise<DataEnvelope<Candle[]>> {
  const { provider, notice } = resolveProvider(inst, 'candles', interval, cfg);
  const live = provider.mode === 'live';
  const n = Math.max(20, Math.min(bars, 1500));
  const data = await cache.get(`c:${provider.id}:${inst.id}:${interval}:${n}`, candleTtl(interval, live), () => provider.getCandles(inst, interval, n));
  if (!data.length) throw new ProviderError(`Dostawca ${provider.label} nie zwrócił świec dla ${inst.id}.`, provider.id, 'not_found');
  return { mode: provider.mode, source: provider.id, fetchedAt: Date.now(), data, notice };
}
