// Konfiguracja z zmiennych środowiskowych. Czytana przy każdym wywołaniu (łatwe testy), nigdy nie trafia do przeglądarki.
export interface AppConfig {
  dataMode: 'auto' | 'demo' | 'live';
  twelvedata: { key?: string; perMin: number; perDay: number };
  finnhub: { key?: string };
  massive: { key?: string };
  stooq: { key?: string };
  eodhd: { key?: string };
  fmp: { key?: string };
  fred: { key?: string };
  secUserAgent: string;
  ai: { provider: 'anthropic' | 'openai-compatible'; anthropicKey?: string; openaiBaseUrl?: string; openaiKey?: string; fastModel: string; deepModel: string; monthlyBudgetUsd: number };
  supabase: { url?: string; configured: boolean };
}

const num = (v: string | undefined, d: number) => {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isFinite(n) ? n : d;
};
const str = (v: string | undefined) => (v && v.trim() ? v.trim() : undefined);

export function getConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const mode = (env.DATA_MODE ?? 'auto').toLowerCase();
  return {
    dataMode: mode === 'demo' || mode === 'live' ? mode : 'auto',
    twelvedata: { key: str(env.TWELVEDATA_API_KEY), perMin: num(env.TWELVEDATA_CREDITS_PER_MIN, 8), perDay: num(env.TWELVEDATA_CREDITS_PER_DAY, 800) },
    finnhub: { key: str(env.FINNHUB_API_KEY) },
    massive: { key: str(env.MASSIVE_API_KEY) },
    stooq: { key: str(env.STOOQ_API_KEY) },
    eodhd: { key: str(env.EODHD_API_KEY) },
    fmp: { key: str(env.FMP_API_KEY) },
    fred: { key: str(env.FRED_API_KEY) },
    secUserAgent: str(env.SEC_USER_AGENT) ?? 'InvestLab/0.1 (kontakt: nieustawiony)',
    ai: {
      provider: env.AI_PROVIDER === 'openai-compatible' ? 'openai-compatible' : 'anthropic',
      anthropicKey: str(env.ANTHROPIC_API_KEY),
      openaiBaseUrl: str(env.OPENAI_COMPATIBLE_BASE_URL),
      openaiKey: str(env.OPENAI_COMPATIBLE_API_KEY),
      fastModel: str(env.AI_MODEL_FAST) ?? 'claude-haiku-5-5',
      deepModel: str(env.AI_MODEL_DEEP) ?? 'claude-sonnet-5-5',
      monthlyBudgetUsd: num(env.AI_MONTHLY_BUDGET_USD, 5),
    },
    supabase: { url: str(env.SUPABASE_URL), configured: !!(str(env.SUPABASE_URL) && str(env.SUPABASE_SERVICE_ROLE_KEY)) },
  };
}

/** Publiczny skrót konfiguracji — wyłącznie flagi, bez żadnych kluczy. */
export function publicStatus(cfg: AppConfig) {
  return {
    dataMode: cfg.dataMode,
    providers: {
      twelvedata: !!cfg.twelvedata.key,
      finnhub: !!cfg.finnhub.key,
      massive: !!cfg.massive.key,
      stooq: !!cfg.stooq.key,
      eodhd: !!cfg.eodhd.key,
      fmp: !!cfg.fmp.key,
      fred: !!cfg.fred.key,
    },
    ai: { provider: cfg.ai.provider, configured: cfg.ai.provider === 'anthropic' ? !!cfg.ai.anthropicKey : !!(cfg.ai.openaiBaseUrl && cfg.ai.openaiKey) },
    supabase: cfg.supabase.configured,
  };
}
