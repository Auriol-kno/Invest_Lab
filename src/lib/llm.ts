// Warstwa modelu AI z możliwością zmiany dostawcy. Oszczędność kosztów: kompaktowy kontekst (bez surowych serii),
// cache odpowiedzi, tańszy model do klasyfikacji, mocniejszy do analiz, twardy miesięczny limit kosztów.
// Adaptery nie były uruchamiane na żywym API w środowisku budowy (brak klucza) — testowane na odpowiedziach przykładowych.
import { createHash } from 'node:crypto';
import type { AppConfig } from './config';
import { ProviderError, TtlCache, fetchJson } from './http';

export interface LlmRequest { system: string; user: string; maxTokens?: number; tier?: 'fast' | 'deep' }
export interface LlmResult { text: string; model: string; inputTokens: number; outputTokens: number; costUsd: number; cached: boolean }

// Szacunkowe ceny USD za 1M tokenów — USTAW wg aktualnego cennika dostawcy (zmienne AI_PRICE_*). To tylko bezpiecznik kosztowy.
const price = () => ({
  in: Number(process.env.AI_PRICE_IN_PER_MTOK ?? 3),
  out: Number(process.env.AI_PRICE_OUT_PER_MTOK ?? 15),
});

const cache = new TtlCache(200);
const spend = { month: '', usd: 0 };

export const aiSpend = () => ({ ...spend });
export function resetAiSpend() { spend.month = ''; spend.usd = 0; cache.clear(); }

export function aiConfigured(cfg: AppConfig): boolean {
  return cfg.ai.provider === 'anthropic' ? !!cfg.ai.anthropicKey : !!(cfg.ai.openaiBaseUrl && cfg.ai.openaiKey);
}

export function parseAnthropic(json: any): { text: string; inTok: number; outTok: number } {
  if (json?.type === 'error') throw new ProviderError(String(json.error?.message ?? 'Błąd API modelu').slice(0, 300), 'anthropic', 'bad_response');
  const text = (json?.content ?? []).filter((b: any) => b.type === 'text').map((b: any) => b.text).join('\n').trim();
  if (!text) throw new ProviderError('Pusta odpowiedź modelu.', 'anthropic', 'bad_response');
  return { text, inTok: json?.usage?.input_tokens ?? 0, outTok: json?.usage?.output_tokens ?? 0 };
}

export function parseOpenAI(json: any): { text: string; inTok: number; outTok: number } {
  const text = json?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new ProviderError('Pusta odpowiedź modelu.', 'openai-compatible', 'bad_response');
  return { text, inTok: json?.usage?.prompt_tokens ?? 0, outTok: json?.usage?.completion_tokens ?? 0 };
}

async function post(url: string, headers: Record<string, string>, body: unknown, provider: string) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), 45_000);
  try {
    const res = await fetch(url, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body), signal: ctl.signal });
    if (res.status === 401) throw new ProviderError('Odrzucono klucz API modelu (401).', provider, 'auth', 401);
    if (res.status === 429) throw new ProviderError('Limit zapytań modelu (429).', provider, 'rate_limited', 429);
    if (!res.ok) throw new ProviderError(`Błąd API modelu HTTP ${res.status}.`, provider, 'network', res.status);
    return await res.json();
  } catch (e) {
    if (e instanceof ProviderError) throw e;
    throw new ProviderError('Błąd sieci przy wywołaniu modelu AI.', provider, 'network');
  } finally { clearTimeout(t); }
}

export async function complete(cfg: AppConfig, req: LlmRequest): Promise<LlmResult> {
  if (!aiConfigured(cfg)) throw new ProviderError('Model AI nie jest skonfigurowany (brak klucza). Raporty regułowe działają bez AI.', 'ai', 'no_key');
  const month = new Date().toISOString().slice(0, 7);
  if (spend.month !== month) { spend.month = month; spend.usd = 0; }
  if (spend.usd >= cfg.ai.monthlyBudgetUsd) throw new ProviderError(`Osiągnięto miesięczny limit kosztów AI (${cfg.ai.monthlyBudgetUsd} USD).`, 'ai', 'budget');
  const model = req.tier === 'fast' ? cfg.ai.fastModel : cfg.ai.deepModel;
  const key = createHash('sha256').update(`${cfg.ai.provider}|${model}|${req.system}|${req.user}`).digest('hex');
  const ck = `ai:${key}`;
  const wasCached = cache.has(ck);
  const res = await cache.get<LlmResult>(ck, 6 * 3600_000, async () => {
    let r: { text: string; inTok: number; outTok: number };
    if (cfg.ai.provider === 'anthropic') {
      const json = await post('https://api.anthropic.com/v1/messages', { 'x-api-key': cfg.ai.anthropicKey!, 'anthropic-version': '2023-06-01' }, { model, max_tokens: req.maxTokens ?? 900, system: req.system, messages: [{ role: 'user', content: req.user }] }, 'anthropic');
      r = parseAnthropic(json);
    } else {
      const json = await post(`${cfg.ai.openaiBaseUrl!.replace(/\/$/, '')}/chat/completions`, { authorization: `Bearer ${cfg.ai.openaiKey}` }, { model, max_tokens: req.maxTokens ?? 900, messages: [{ role: 'system', content: req.system }, { role: 'user', content: req.user }] }, 'openai-compatible');
      r = parseOpenAI(json);
    }
    const p = price();
    const costUsd = (r.inTok * p.in + r.outTok * p.out) / 1e6;
    spend.usd += costUsd;
    return { text: r.text, model, inputTokens: r.inTok, outputTokens: r.outTok, costUsd, cached: false };
  });
  return wasCached ? { ...res, cached: true, costUsd: 0 } : res;
}

export const ANALYST_SYSTEM = `Jesteś analitykiem rynku w aplikacji edukacyjnej Invest Lab. Odpowiadasz po polsku, zwięźle.
Zasady: (1) Używaj WYŁĄCZNIE danych z przekazanego kontekstu JSON; nie wymyślaj notowań, wskaźników, raportów ani wiadomości. (2) Jeśli danych brakuje, napisz wprost „brak danych”. (3) Wyraźnie oddzielaj FAKTY (dane z kontekstu) od INTERPRETACJI i HIPOTEZ (oznacz je słowem „interpretacja” lub „hipoteza”). (4) Nie udzielaj porad inwestycyjnych ani nie gwarantuj wyników; wskazuj argumenty za i przeciw oraz co unieważniłoby hipotezę. (5) Gdy sygnały są sprzeczne, powiedz to.`;
