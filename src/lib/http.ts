// Wspólne narzędzia sieciowe: błędy dostawców, cache TTL z deduplikacją zapytań, limiter, fetch z timeoutem.

export type ProviderErrorCode = 'rate_limited' | 'plan' | 'auth' | 'not_found' | 'network' | 'bad_response' | 'no_key' | 'unsupported' | 'budget';

export class ProviderError extends Error {
  constructor(message: string, public provider: string, public code: ProviderErrorCode, public status?: number) {
    super(message);
    this.name = 'ProviderError';
  }
}

/** Usuwa klucze API z adresów/komunikatów (żeby nie wyciekły do logów ani do odpowiedzi API). */
export function redact(s: string): string {
  return s.replace(/(apikey|api_key|token|apiKey|key)=[^&\s"']+/gi, '$1=***');
}

export class TtlCache {
  private store = new Map<string, { exp: number; value: unknown }>();
  private inflight = new Map<string, Promise<unknown>>();
  constructor(private max = 500) {}
  async get<T>(key: string, ttlMs: number, fn: () => Promise<T>): Promise<T> {
    const hit = this.store.get(key);
    if (hit && hit.exp > Date.now()) return hit.value as T;
    const running = this.inflight.get(key);
    if (running) return running as Promise<T>;
    const p = fn()
      .then((v) => {
        if (this.store.size >= this.max) this.store.delete(this.store.keys().next().value as string);
        this.store.set(key, { exp: Date.now() + ttlMs, value: v });
        return v;
      })
      .finally(() => this.inflight.delete(key));
    this.inflight.set(key, p);
    return p;
  }
  has(key: string): boolean {
    const hit = this.store.get(key);
    return !!hit && hit.exp > Date.now();
  }
  clear() { this.store.clear(); }
}

/** Prosty limiter okno-minuta + licznik dzienny. Działa per instancja procesu (na serverless nie jest globalny). */
export class RateLimiter {
  private minute: number[] = [];
  private day = { date: '', used: 0 };
  constructor(public perMin: number, public perDay: number, private now: () => number = Date.now) {}
  tryAcquire(cost = 1): { ok: true } | { ok: false; reason: 'minute' | 'day'; retryAfterSec: number } {
    const t = this.now();
    const today = new Date(t).toISOString().slice(0, 10);
    if (this.day.date !== today) this.day = { date: today, used: 0 };
    this.minute = this.minute.filter((x) => t - x < 60_000);
    if (this.day.used + cost > this.perDay) return { ok: false, reason: 'day', retryAfterSec: 3600 };
    if (this.minute.length + cost > this.perMin) return { ok: false, reason: 'minute', retryAfterSec: Math.ceil((60_000 - (t - this.minute[0])) / 1000) };
    for (let i = 0; i < cost; i++) this.minute.push(t);
    this.day.used += cost;
    return { ok: true };
  }
  usage() { return { usedToday: this.day.used, perDay: this.perDay, perMin: this.perMin }; }
}

export async function fetchJson<T = any>(url: string, opts: { provider: string; headers?: Record<string, string>; timeoutMs?: number; retries?: number }): Promise<T> {
  const retries = opts.retries ?? 1;
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    const ctl = new AbortController();
    const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 8000);
    try {
      const res = await fetch(url, { headers: { Accept: 'application/json', ...opts.headers }, signal: ctl.signal });
      if (res.status === 429) {
        if (attempt < retries) { await new Promise((r) => setTimeout(r, 800 * 2 ** attempt)); continue; }
        throw new ProviderError('Dostawca zwrócił 429 (limit zapytań planu).', opts.provider, 'rate_limited', 429);
      }
      if (res.status === 401) throw new ProviderError('Odrzucono klucz API (401). Sprawdź klucz w konfiguracji serwera.', opts.provider, 'auth', 401);
      if (res.status === 403) throw new ProviderError('Brak dostępu do zasobu na tym planie (403).', opts.provider, 'plan', 403);
      if (res.status === 404) throw new ProviderError('Nie znaleziono zasobu (404).', opts.provider, 'not_found', 404);
      if (!res.ok) throw new ProviderError(`Błąd dostawcy HTTP ${res.status}.`, opts.provider, 'network', res.status);
      try {
        return (await res.json()) as T;
      } catch {
        throw new ProviderError('Niepoprawna odpowiedź JSON dostawcy.', opts.provider, 'bad_response');
      }
    } catch (e) {
      if (e instanceof ProviderError) throw e;
      lastErr = e;
      if (attempt < retries) { await new Promise((r) => setTimeout(r, 500 * 2 ** attempt)); continue; }
    } finally {
      clearTimeout(timer);
    }
  }
  const msg = lastErr instanceof Error ? lastErr.message : 'nieznany błąd sieci';
  throw new ProviderError(`Błąd sieci: ${redact(msg)}`, opts.provider, 'network');
}

export async function fetchText(url: string, opts: { provider: string; headers?: Record<string, string>; timeoutMs?: number }): Promise<string> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), opts.timeoutMs ?? 8000);
  try {
    const res = await fetch(url, { headers: opts.headers, signal: ctl.signal });
    if (!res.ok) throw new ProviderError(`HTTP ${res.status}`, opts.provider, res.status === 429 ? 'rate_limited' : 'network', res.status);
    return await res.text();
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError(`Błąd sieci: ${redact(e instanceof Error ? e.message : String(e))}`, opts.provider, 'network');
  } finally {
    clearTimeout(timer);
  }
}
