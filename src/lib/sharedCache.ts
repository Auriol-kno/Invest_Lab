// Wspólna pamięć podręczna między instancjami funkcji (Vercel Runtime Cache). Potrzebna źródłom z bardzo małym
// dziennym limitem: pamięć procesu znika przy zimnym starcie i każde wejście na stronę zużywałoby limit od nowa.
// Lokalnie i w testach używamy zwykłej mapy. Awaria cache nigdy nie blokuje pobrania danych.
interface Store { get(key: string): Promise<unknown>; set(key: string, value: unknown, opts: { ttl: number; name?: string }): Promise<void> }

const mem = new Map<string, { exp: number; value: unknown }>();
const local: Store = {
  async get(k) { const h = mem.get(k); return h && h.exp > Date.now() ? h.value : null; },
  async set(k, value, o) { mem.set(k, { exp: Date.now() + o.ttl * 1000, value }); },
};
let store: Promise<Store> | undefined;
const getStore = () => (store ??= process.env.VERCEL
  ? import('@vercel/functions').then((m) => m.getCache({ namespace: 'invest-lab' }) as unknown as Store).catch(() => local)
  : Promise.resolve(local));

export const clearSharedCache = () => mem.clear();
export async function sharedGet<T>(key: string): Promise<T | null> {
  try { return ((await (await getStore()).get(key)) as T) ?? null; } catch { return null; }
}
export async function sharedSet(key: string, value: unknown, ttlSec: number): Promise<void> {
  try { await (await getStore()).set(key, value, { ttl: Math.max(60, Math.round(ttlSec)), name: key }); } catch { /* cache opcjonalny */ }
}
