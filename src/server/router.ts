// Router API — niezależny od środowiska (serwer lokalny i funkcja Vercel używają tej samej logiki).
import { buildReport, compactContext, periodsPerYear } from '../lib/analyst';
import { CATALOG, DASHBOARD_IDS, DEFAULT_WATCHLIST, SECTOR_ETFS, SYMBOL_RE, fxLegsFor, fxToPLN, getInstrument } from '../lib/catalog';
import { getConfig, publicStatus, type AppConfig } from '../lib/config';
import { ProviderError, TtlCache, redact } from '../lib/http';
import { analyze, correlationMatrix, realizedVolatility } from '../lib/indicators';
import { ANALYST_SYSTEM, aiConfigured, aiSpend, complete } from '../lib/llm';
import { marketRiskGauge } from '../lib/marketRisk';
import { buildNews, demoNews, fetchFeeds, marketReaction, type FeedStatus, type RawItem } from '../lib/news';
import {
  PortfolioError, addJournal, closeExperiment, compareToBenchmark, createExperiment, createPortfolio, executeTrade, recordEquity,
  simulateScenario, sizePosition, updateSettings, valuePortfolio, DEFAULT_SETTINGS, type Mark, type PortfolioState,
} from '../lib/portfolio';
import { fetchFinnhubCompanyNews } from '../lib/providers/finnhub';
import { getCandles, getQuote, liveProviders } from '../lib/providers';
import { sessionStatus } from '../lib/sessions';
import { comparePortfolios, consensus, digest, portfolioStats, summarizeInsiders, turnoverPct, type FundView } from '../lib/smartmoney/compare';
import { loadHoldings, loadInsiders, pickFilings, submissions, tickerByName, normName } from '../lib/smartmoney/edgar';
import { CIK_RE, FUNDS } from '../lib/smartmoney/funds';
import { MARKET_TABS } from '../lib/marketdata';
import { autoFib, extraSeries, pivots } from '../lib/ta2';
import { profileFor } from '../lib/profiles';
import { FEATURES, STATUS_LABEL } from '../lib/features';
import { fundamentalsMissing, investScore, momentumComponent, riskComponent, smartMoneyComponent, trendComponent } from '../lib/score';
import type { Candle, Instrument, Interval, NewsItem } from '../lib/types';

export interface ApiRequest { method: string; path: string; query: URLSearchParams; body?: any }
export interface ApiResponse { status: number; body: unknown; /** Sekundy cache na CDN (tylko publiczne dane rynkowe). */ cacheSec?: number }

class HttpError extends Error {
  constructor(public status: number, message: string, public code = 'bad_request') { super(message); }
}

const sig = (x: number | null | undefined) => (x === null || x === undefined || !Number.isFinite(x) ? null : Number(x.toPrecision(7)));
const INTERVALS: Interval[] = ['15min', '1h', '1d', '1w', '1mo'];
const DEFAULT_BARS: Record<Interval, number> = { '1d': 260, '1w': 150, '1mo': 80, '1h': 120, '15min': 200 };
const feedCache = new TtlCache(50);

const errInfo = (e: unknown) => {
  if (e instanceof ProviderError) return { code: e.code, provider: e.provider, message: redact(e.message) };
  if (e instanceof HttpError) return { code: e.code, message: e.message };
  return { code: 'internal', message: 'Błąd wewnętrzny.' };
};

function inst(id: string | null): Instrument {
  if (!id || !SYMBOL_RE.test(id)) throw new HttpError(400, 'Niepoprawny symbol.', 'bad_symbol');
  const i = getInstrument(id);
  if (!i) throw new HttpError(404, `Instrument ${id} nie jest w katalogu Invest Lab.`, 'unknown_symbol');
  return i;
}
function interval(q: URLSearchParams): Interval {
  const v = (q.get('interval') ?? '1d') as Interval;
  if (!INTERVALS.includes(v)) throw new HttpError(400, 'Niepoprawny interwał.', 'bad_interval');
  return v;
}
const num = (v: unknown, name: string, opts: { min?: number; max?: number; required?: boolean } = {}): number | undefined => {
  if (v === undefined || v === null || v === '') { if (opts.required) throw new HttpError(400, `Brak pola ${name}.`); return undefined; }
  const n = Number(v);
  if (!Number.isFinite(n) || (opts.min !== undefined && n < opts.min) || (opts.max !== undefined && n > opts.max)) throw new HttpError(400, `Niepoprawna wartość pola ${name}.`);
  return n;
};

// --- Stan portfela przychodzący od klienta: walidacja kształtu --------------------------------------
export function sanitizeState(x: any): PortfolioState {
  if (!x || typeof x !== 'object' || x.version !== 1) throw new HttpError(400, 'Niepoprawny stan portfela.', 'bad_state');
  const arr = (a: any, max: number, name: string) => { if (!Array.isArray(a) || a.length > max) throw new HttpError(400, `Niepoprawne pole ${name}.`, 'bad_state'); };
  arr(x.positions, 200, 'positions'); arr(x.trades, 5000, 'trades'); arr(x.equityHistory, 6000, 'equityHistory'); arr(x.journal, 2000, 'journal'); arr(x.experiments, 200, 'experiments');
  for (const k of ['cashPLN', 'realizedPnlPLN', 'feesPaidPLN', 'createdAt']) if (!Number.isFinite(x[k])) throw new HttpError(400, `Niepoprawne pole ${k}.`, 'bad_state');
  const s = x.settings;
  if (!s || !Number.isFinite(s.startingCapitalPLN) || !Number.isFinite(s.maxLossPct)) throw new HttpError(400, 'Niepoprawne ustawienia portfela.', 'bad_state');
  for (const p of x.positions) if (!p || typeof p.symbol !== 'string' || !Number.isFinite(p.qty) || !Number.isFinite(p.costBasisPLN)) throw new HttpError(400, 'Niepoprawna pozycja.', 'bad_state');
  return x as PortfolioState;
}

// --- Notowania, FX, wyceny -----------------------------------------------------------------------------
async function fxRates(currencies: Iterable<string>, cfg: AppConfig) {
  const legs = new Set<string>();
  for (const c of currencies) for (const l of fxLegsFor(c)) legs.add(l);
  const rates: Record<string, number> = {};
  const errors: Record<string, ReturnType<typeof errInfo>> = {};
  await Promise.all([...legs].map(async (id) => {
    try { rates[id] = (await getQuote(inst(id), cfg)).data.price; } catch (e) { errors[id] = errInfo(e); }
  }));
  return { rates, errors };
}

async function marksFor(state: PortfolioState, cfg: AppConfig) {
  const marks: Record<string, Mark> = {};
  const errors: Record<string, ReturnType<typeof errInfo>> = {};
  const currencies = new Set(state.positions.map((p) => p.currency));
  const { rates, errors: fxErr } = await fxRates(currencies, cfg);
  await Promise.all(state.positions.map(async (p) => {
    const i = getInstrument(p.symbol);
    if (!i) { errors[p.symbol] = { code: 'unknown_symbol', message: 'Instrument spoza katalogu.' } as any; return; }
    try {
      const q = await getQuote(i, cfg);
      const fx = fxToPLN(p.currency, rates);
      if (fx === null) { errors[p.symbol] = (fxErr[fxLegsFor(p.currency)[0]] ?? { code: 'fx_missing', message: `Brak kursu ${p.currency}/PLN.` }) as any; return; }
      marks[p.symbol] = { price: q.data.price, currency: p.currency, fxRate: fx, sector: i.sector, asOf: q.data.asOf, mode: q.mode };
    } catch (e) { errors[p.symbol] = errInfo(e) as any; }
  }));
  return { marks, errors, fxErr };
}

// --- Wiadomości ---------------------------------------------------------------------------------------------
async function newsBundle(cfg: AppConfig, symbol?: string) {
  if (cfg.dataMode === 'demo') return { mode: 'demo' as const, items: demoNews(), status: [] as FeedStatus[], notice: 'Tryb DEMO: wiadomości są syntetycznymi przykładami.' };
  const feeds = await feedCache.get('feeds', 600_000, () => fetchFeeds(cfg));
  const status = [...feeds.status];
  const raws: RawItem[] = [...feeds.raws];
  if (symbol && cfg.finnhub.key) {
    const i = getInstrument(symbol);
    if (i?.symbols.finnhub) {
      try {
        const to = new Date(), from = new Date(Date.now() - 7 * 86400000);
        const fh = await feedCache.get(`fh:${symbol}`, 600_000, () => fetchFinnhubCompanyNews(i.symbols.finnhub!, cfg.finnhub.key!, from.toISOString().slice(0, 10), to.toISOString().slice(0, 10)));
        for (const n of fh.slice(0, 40)) raws.push({ title: n.headline, summary: n.summary, url: n.url, source: `Finnhub / ${n.source ?? 'news'}`, publishedAt: n.datetime * 1000 });
        status.push({ id: 'finnhub', source: 'Finnhub — newsy spółki', ok: true, items: fh.length, ms: 0, verifiedLive: false });
      } catch (e) { status.push({ id: 'finnhub', source: 'Finnhub — newsy spółki', ok: false, items: 0, error: errInfo(e).message, ms: 0, verifiedLive: false }); }
    }
  }
  if (!raws.length) return { mode: 'live' as const, items: [] as NewsItem[], status, notice: 'Żadne źródło wiadomości nie zwróciło danych.' };
  let items = buildNews(raws, Date.now(), 'live');
  if (symbol) {
    const i = getInstrument(symbol);
    items = items.filter((n) => n.relatedSymbols.includes(symbol) || (i?.sector && n.relatedSectors.includes(i.sector)) || n.source.startsWith('Finnhub'));
  }
  return { mode: 'live' as const, items: items.slice(0, 40), status, notice: undefined as string | undefined };
}

const median = (a: number[]) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

// --- Handlery ---------------------------------------------------------------------------------------------------
type Handler = (req: ApiRequest, cfg: AppConfig) => Promise<unknown>;
const routes: Record<string, Handler> = {
  'GET /api/health': async (_r, cfg) => ({ ok: true, version: '0.2.0', time: Date.now(), ...publicStatus(cfg), liveProviders: liveProviders(cfg).map((p) => ({ id: p.id, label: p.label })), aiSpend: aiSpend() }),

  'GET /api/catalog': async () => ({
    instruments: CATALOG.map((i) => ({ id: i.id, name: i.name, kind: i.kind, market: i.market, currency: i.currency, sector: i.sector })),
    dashboardIds: DASHBOARD_IDS, marketTabs: MARKET_TABS, watchlist: DEFAULT_WATCHLIST, sectorIds: SECTOR_ETFS.map((s) => s.id),
  }),

  'GET /api/sessions': async () => ({ now: Date.now(), sessions: sessionStatus(), note: 'Święta giełdowe nie są uwzględnione.' }),

  'GET /api/quotes': async (req, cfg) => {
    const ids = (req.query.get('ids') ?? '').split(',').map((s) => s.trim()).filter(Boolean).slice(0, 40);
    if (!ids.length) throw new HttpError(400, 'Podaj parametr ids.');
    const spark = req.query.get('spark') === '1';
    const items = await Promise.all(ids.map(async (id) => {
      const i = getInstrument(id);
      if (!i) return { id, error: { code: 'unknown_symbol', message: `Nieznany instrument ${id}.` } };
      try {
        const env = await getQuote(i, cfg);
        let sparkData: number[] | undefined;
        if (spark) { try { sparkData = (await getCandles(i, '1d', 40, cfg)).data.map((c) => sig(c.c)!); } catch { /* sparkline opcjonalny */ } }
        return { id, name: i.name, kind: i.kind, currency: i.currency, sector: i.sector, market: i.market, quote: env.data, mode: env.mode, source: env.source, sourceLabel: env.sourceLabel, notice: env.notice, spark: sparkData };
      } catch (e) { return { id, name: i.name, kind: i.kind, currency: i.currency, sector: i.sector, error: errInfo(e) }; }
    }));
    return { items, fetchedAt: Date.now(), dataMode: cfg.dataMode };
  },

  'GET /api/risk': async (_r, cfg) => {
    const parts: { vix?: number; dd?: number; vol?: number } = {};
    const errors: string[] = [];
    let mode: 'demo' | 'live' | undefined;
    try { const q = await getQuote(inst('VIX'), cfg); parts.vix = q.data.price; mode = q.mode; } catch (e) { errors.push(`VIX: ${errInfo(e).message}`); }
    try {
      const c = await getCandles(inst('^GSPC'), '1d', 120, cfg);
      mode = mode ?? c.mode;
      const closes = c.data.map((x) => x.c);
      const w = closes.slice(-60);
      parts.dd = ((closes[closes.length - 1] - Math.max(...w)) / Math.max(...w)) * 100;
      const v = realizedVolatility(closes, 20);
      parts.vol = v[v.length - 1] ?? undefined;
    } catch (e) { errors.push(`S&P 500: ${errInfo(e).message}`); }
    return { gauge: marketRiskGauge({ vix: parts.vix, spxDrawdownPct: parts.dd, spxRealizedVol: parts.vol }), mode: mode ?? 'live', errors };
  },

  'GET /api/analysis': async (req, cfg) => {
    const i = inst(req.query.get('symbol'));
    const iv = interval(req.query);
    const bars = num(req.query.get('bars'), 'bars', { min: 30, max: 1500 }) ?? DEFAULT_BARS[iv];
    const env = await getCandles(i, iv, bars, cfg);
    const intraday = iv === '1h' || iv === '15min';
    let bench: Candle[] | undefined;
    let benchNote: string | undefined;
    if (req.query.get('bench') && !intraday && i.id !== '^GSPC') {
      try {
        const b = await getCandles(inst(req.query.get('bench')), iv, bars, cfg);
        const byDay = new Map(b.data.map((x) => [new Date(x.t).toISOString().slice(0, 10), x]));
        let carry: Candle | undefined = b.data[0];
        bench = env.data.map((c) => { const hit = byDay.get(new Date(c.t).toISOString().slice(0, 10)); if (hit) carry = hit; return carry!; });
      } catch (e) { benchNote = `Benchmark niedostępny: ${errInfo(e).message}`; }
    }
    const pack = analyze(env.data, { bench, intraday, periodsPerYear: periodsPerYear(iv), closeOnly: env.closeOnly });
    if (benchNote) pack.notes.push(benchNote);
    const names = ['sma20', 'sma50', 'sma200', 'ema12', 'ema26', 'bbUpper', 'bbMid', 'bbLower', 'rsi', 'macd', 'macdSignal', 'macdHist', 'atr', 'adx', 'plusDI', 'minusDI', 'volatility', 'roc10', 'vwap', 'relStrength'];
    const series: Record<string, (number | null)[]> = {};
    for (const n of names) if (pack.series[n]) series[n] = pack.series[n].map(sig);
    const extra = extraSeries(env.data);
    for (const [n, arr] of Object.entries(extra)) series[n] = arr.map(sig);
    const pv = env.data.length >= 2 && !env.closeOnly ? pivots(env.data[env.data.length - 2]) : null;
    const fib = env.closeOnly ? null : autoFib(env.data);
    return {
      symbol: i.id, name: i.name, kind: i.kind, currency: i.currency, sector: i.sector, interval: iv, mode: env.mode, source: env.source, sourceLabel: env.sourceLabel, closeOnly: !!env.closeOnly, notice: env.notice, fetchedAt: env.fetchedAt,
      candles: env.data.map((c) => [c.t, sig(c.o), sig(c.h), sig(c.l), sig(c.c), c.v]),
      series, last: Object.fromEntries(Object.entries(pack.last).map(([k, v]) => [k, sig(v)])),
      pivots: pv, autoFib: fib ? { ...fib, from: sig(fib.from), to: sig(fib.to), levels: fib.levels.map((l) => ({ ratio: l.ratio, price: sig(l.price) })), extensions: fib.extensions.map((l) => ({ ratio: l.ratio, price: sig(l.price) })), nearest: fib.nearest ? { ratio: fib.nearest.ratio, price: sig(fib.nearest.price) } : null } : null, trend: pack.trend, levels: pack.levels, gaps: pack.gaps, breakouts: pack.breakouts, patterns: pack.patterns, signals: pack.signals, conflict: pack.conflict, notes: pack.notes,
    };
  },

  'GET /api/news': async (req, cfg) => {
    const symbol = req.query.get('symbol') ?? undefined;
    if (symbol) inst(symbol);
    const b = await newsBundle(cfg, symbol);
    let items = b.items;
    if (symbol) {
      try {
        const c = (await getCandles(inst(symbol), '1d', 60, cfg)).data;
        items = items.map((n) => ({ ...n, marketReaction: marketReaction(n.publishedAt, c, symbol) }));
      } catch { /* reakcja opcjonalna */ }
    }
    return { mode: b.mode, items, feedStatus: b.status, notice: b.notice, latency: { count: items.length, medianSec: median(items.map((n) => n.latencySec)) }, fetchedAt: Date.now() };
  },

  'GET /api/profile': async (req) => {
    const i = inst(req.query.get('symbol'));
    const { profile, specific } = profileFor(i);
    return { symbol: i.id, name: i.name, kind: i.kind, profile, specific, knowledgeAsOf: '2026-06', notice: 'Opis redakcyjny z wiedzy ogólnej, bez bieżących liczb i wycen; nie pochodzi z feedu danych. Fakty historyczne sprawdź w źródłach pierwotnych. To materiał edukacyjny, nie rekomendacja.' };
  },

  'GET /api/features': async () => ({ features: FEATURES, statusLabels: STATUS_LABEL }),

  // --- Smart Money (SEC EDGAR, darmowe, bez klucza; wymaga SEC_USER_AGENT z kontaktem) ---
  'GET /api/smartmoney/funds': async () => ({
    funds: FUNDS.map((f) => ({ cik: f.cik, label: f.label, style: f.style })),
    notice: 'Lista startowa jest redakcyjna, nie jest rankingiem skuteczności: raport 13F nie zawiera wyników inwestycyjnych. Możesz dodać dowolny fundusz po numerze CIK.',
  }),

  'GET /api/smartmoney/fund': async (req, cfg) => {
    const cik = (req.query.get('cik') ?? '').trim();
    if (!CIK_RE.test(cik)) throw new HttpError(400, 'Niepoprawny numer CIK (1–10 cyfr).', 'bad_cik');
    const def = FUNDS.find((f) => f.cik === cik.replace(/^0+/, ''));
    const sub = await submissions(cik, cfg);
    const fl = pickFilings(sub, '13F-HR', 2);
    if (!fl.length) throw new HttpError(404, 'Ten podmiot nie ma raportów 13F-HR w ostatnich zgłoszeniach SEC.', 'no_13f');
    const [now, prev] = await Promise.all([loadHoldings(cik, fl[0], cfg), fl[1] ? loadHoldings(cik, fl[1], cfg) : Promise.resolve(null)]);
    const changes = prev ? comparePortfolios(now, prev) : comparePortfolios(now, []);
    const stats = portfolioStats(now);
    const counts: Record<string, number> = {};
    for (const c of changes) counts[c.kind] = (counts[c.kind] ?? 0) + 1;
    let names: Map<string, string> | null = null;
    try { names = await tickerByName(cfg); } catch { /* tickery opcjonalne */ }
    const top = changes.slice(0, 60).map((c) => ({ ...c, ticker: names?.get(normName(c.issuer)) ?? null }));
    const delayDays = Math.round((Date.parse(fl[0].filingDate) - Date.parse(fl[0].reportDate)) / 86400_000);
    return {
      cik: cik.replace(/^0+/, ''), label: def?.label ?? sub.name, entityName: sub.name, style: def?.style ?? null,
      nameMatch: def ? sub.name.toLowerCase().includes(def.expect) : null,
      reportDate: fl[0].reportDate, filingDate: fl[0].filingDate, prevReportDate: fl[1]?.reportDate ?? null, delayDays,
      stats, digest: digest(changes, stats, !!prev), turnoverPct: prev ? turnoverPct(changes) : null, counts, changes: top,
      source: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${cik.replace(/^0+/, '')}&type=13F-HR`,
      notices: ['13F pokazuje stan na koniec kwartału, opublikowany do 45 dni później — to historia, nie sygnał do kopiowania.', 'Raport obejmuje tylko długie pozycje w amerykańskich papierach (akcje, część opcji i obligacji zamiennych); nie widać shortów, gotówki, rynków spoza USA ani cen transakcji.', 'Zmiana liczby akcji < 1% uznawana jest za „bez zmian”; splity i korekty mogą wyglądać jak transakcje.', ...(def && !(sub.name.toLowerCase().includes(def.expect)) ? [`Uwaga: nazwa w SEC („${sub.name}”) nie zgadza się z oczekiwaną — sprawdź numer CIK.`] : [])],
    };
  },

  'POST /api/smartmoney/consensus': async (req) => {
    const arr = req.body?.funds;
    if (!Array.isArray(arr) || arr.length > 40) throw new HttpError(400, 'Pole funds musi być tablicą (maks. 40).');
    const funds: FundView[] = arr.map((f: any) => ({ id: String(f.id ?? ''), name: String(f.name ?? '').slice(0, 80), reportDate: String(f.reportDate ?? ''), changes: Array.isArray(f.changes) ? f.changes.slice(0, 80).map((c: any) => ({ cusip: String(c.cusip), issuer: String(c.issuer).slice(0, 80), kind: c.kind, weightNowPct: Number(c.weightNowPct) || 0 })) : [] })) as any;
    const rows = consensus(funds).slice(0, 40);
    return { rows, funds: funds.length, notice: 'Konsensus liczy tylko fundusze z Twojej listy i tylko ich 60 największych pozycji. Brak spółki w tabeli nie oznacza, że fundusz jej nie trzyma.' };
  },

  'GET /api/smartmoney/insiders': async (req, cfg) => {
    const symbol = (req.query.get('symbol') ?? '').toUpperCase();
    if (!SYMBOL_RE.test(symbol)) throw new HttpError(400, 'Niepoprawny symbol.', 'bad_symbol');
    const r = await loadInsiders(symbol, cfg);
    return { symbol, issuer: r.issuer, filingsRead: r.filings, summary: summarizeInsiders(r.tx, Date.now()), transactions: r.tx.slice(0, 40), notice: 'Form 4 składa się w ciągu 2 dni roboczych. Liczą się zakupy (P) i sprzedaże (S) na rynku; przyznania akcji, wykonanie opcji i podatki nie są sygnałem. Odczytano tylko najnowsze zgłoszenia.' };
  },

  // --- Invest Score (częściowy: techniczne + insiderzy; fundamenty niepodłączone → jawnie „brak danych”) ---
  'GET /api/score': async (req, cfg) => {
    const i = inst(req.query.get('symbol'));
    const env = await getCandles(i, '1d', 260, cfg);
    const pack = analyze(env.data, { periodsPerYear: 252, closeOnly: env.closeOnly });
    let ins = null; let insNote: string | undefined;
    if (i.kind === 'stock' && i.market === 'US') {
      try { ins = summarizeInsiders((await loadInsiders(i.id, cfg)).tx, Date.now()); } catch (e) { insNote = errInfo(e).message; }
    } else insNote = 'Insiderzy SEC dotyczą wyłącznie spółek z USA.';
    const comps = [trendComponent(pack), momentumComponent(pack), riskComponent(pack), smartMoneyComponent(ins, null), fundamentalsMissing()];
    if (insNote) { const sm = comps.find((c) => c.id === 'smart')!; if (sm.score === null) sm.missing = insNote; }
    return { symbol: i.id, name: i.name, mode: env.mode, source: env.source, ...investScore(comps), fetchedAt: Date.now() };
  },

  // --- Portfel ---
  'POST /api/portfolio/new': async (req) => ({ state: createPortfolio({ ...(req.body?.settings ?? {}) }, Date.now()) }),

  'POST /api/portfolio/settings': async (req) => {
    const state = sanitizeState(req.body?.state);
    const patch = { ...(req.body?.settings ?? {}) } as any;
    for (const k of ['startingCapitalPLN', 'maxLossPct', 'commissionPct', 'minCommissionLocal', 'fxSpreadPct']) if (patch[k] !== undefined) patch[k] = num(patch[k], k, { min: 0, max: 1e9 });
    return { state: updateSettings(state, patch) };
  },

  'POST /api/portfolio/trade': async (req, cfg) => {
    const b = req.body ?? {};
    const state = sanitizeState(b.state);
    const i = inst(String(b.symbol ?? ''));
    if (i.kind !== 'stock' && i.kind !== 'etf') throw new HttpError(400, 'Wirtualny portfel obsługuje akcje i ETF-y (nie indeksy, waluty ani surowce).', 'not_tradable');
    if (b.side !== 'buy' && b.side !== 'sell') throw new HttpError(400, 'Pole side musi mieć wartość buy lub sell.');
    const q = await getQuote(i, cfg);
    const { rates, errors } = await fxRates([i.currency], cfg);
    const fx = fxToPLN(i.currency, rates);
    if (fx === null) throw new HttpError(502, `Brak kursu ${i.currency}/PLN: ${Object.values(errors).map((e) => e.message).join('; ') || 'niedostępny'}.`, 'fx_missing');
    const qty = b.qty === 'all' ? 'all' : num(b.qty, 'qty', { min: 0 });
    const amountPLN = num(b.amountPLN, 'amountPLN', { min: 0 });
    const out = executeTrade(state, { symbol: i.id, name: i.name, sector: i.sector, side: b.side, qty, amountPLN, priceLocal: q.data.price, currency: i.currency, fxRate: fx, ts: Date.now(), rationale: typeof b.rationale === 'string' ? b.rationale.slice(0, 1000) : undefined, dataMode: q.mode });
    const marks = (await marksFor(out.state, cfg)).marks;
    const v = valuePortfolio(out.state, marks);
    return { state: recordEquity(out.state, Date.now(), v.equityPLN, 0), trade: out.trade, valuation: v, priceInfo: { priceLocal: q.data.price, asOf: q.data.asOf, mode: q.mode, source: q.source, notice: q.notice } };
  },

  'POST /api/portfolio/value': async (req, cfg) => {
    const state = sanitizeState(req.body?.state);
    const { marks, errors, fxErr } = await marksFor(state, cfg);
    const v = valuePortfolio(state, marks);
    const next = recordEquity(state, Date.now(), v.equityPLN);
    let benchmark = null as ReturnType<typeof compareToBenchmark>;
    let benchmarkNote: string | undefined;
    try {
      const b = await getCandles(inst(String(req.body?.benchmark ?? '^GSPC')), '1d', 260, cfg);
      benchmark = compareToBenchmark(next.equityHistory, b.data.map((c) => ({ t: c.t, c: c.c })));
      if (!benchmark) benchmarkNote = 'Za mało historii kapitału do porównania z benchmarkiem.';
      else if (b.mode === 'demo') benchmarkNote = 'Benchmark na danych DEMO.';
    } catch (e) { benchmarkNote = `Benchmark niedostępny: ${errInfo(e).message}`; }
    let correlations: ReturnType<typeof correlationMatrix> | null = null;
    if (req.body?.correlations && state.positions.length >= 2) {
      try {
        const series: Record<string, number[]> = {};
        await Promise.all(state.positions.map(async (p) => { const i = getInstrument(p.symbol); if (i) series[p.symbol] = (await getCandles(i, '1d', 120, cfg)).data.map((c) => c.c); }));
        correlations = correlationMatrix(series);
      } catch { /* korelacje opcjonalne */ }
    }
    return { state: next, valuation: v, markErrors: errors, fxErrors: fxErr, benchmark, benchmarkNote, correlations };
  },

  'POST /api/portfolio/size': async (req, cfg) => {
    const b = req.body ?? {};
    const i = inst(String(b.symbol ?? ''));
    const q = await getQuote(i, cfg);
    const { rates } = await fxRates([i.currency], cfg);
    const fx = fxToPLN(i.currency, rates);
    if (fx === null) throw new HttpError(502, `Brak kursu ${i.currency}/PLN.`, 'fx_missing');
    const s = b.state ? sanitizeState(b.state).settings : DEFAULT_SETTINGS;
    const equity = num(b.equityPLN, 'equityPLN', { min: 1 }) ?? s.startingCapitalPLN;
    const r = sizePosition({
      equityPLN: equity, cashPLN: num(b.cashPLN, 'cashPLN', { min: 0 }), riskPct: num(b.riskPct, 'riskPct', { min: 0.01, max: 100, required: true })!,
      entry: num(b.entry, 'entry', { min: 0 }) ?? q.data.price, stop: num(b.stop, 'stop', { min: 0, required: true })!, fxRate: fx, currency: i.currency,
      maxPositionPct: num(b.maxPositionPct, 'maxPositionPct', { min: 1, max: 100 }) ?? 100, fxSpreadPct: s.fxSpreadPct, commissionPct: s.commissionPct,
    });
    return { ...r, symbol: i.id, currency: i.currency, entryUsed: num(b.entry, 'entry') ?? q.data.price, fxRate: fx, mode: q.mode };
  },

  'POST /api/portfolio/scenario': async (req, cfg) => {
    const state = sanitizeState(req.body?.state);
    const { marks } = await marksFor(state, cfg);
    const v = valuePortfolio(state, marks);
    const clean = (o: any) => Object.fromEntries(Object.entries(o ?? {}).filter(([, x]) => Number.isFinite(x as number)).map(([k, x]) => [k, Math.max(-100, Math.min(1000, Number(x)))]));
    return { scenario: simulateScenario(v, state.settings, clean(req.body?.shocks), clean(req.body?.fxShocks)) };
  },

  'POST /api/portfolio/journal': async (req) => ({ state: addJournal(sanitizeState(req.body?.state), String(req.body?.text ?? ''), Array.isArray(req.body?.tags) ? req.body.tags.map(String) : []) }),

  'POST /api/portfolio/experiment': async (req, cfg) => {
    const state = sanitizeState(req.body?.state);
    const b = req.body ?? {};
    const { marks } = await marksFor(state, cfg);
    const v = valuePortfolio(state, marks);
    return { state: createExperiment(state, { name: String(b.name ?? ''), hypothesis: String(b.hypothesis ?? ''), symbols: Array.isArray(b.symbols) ? b.symbols.map(String).slice(0, 10) : [], infoSnapshot: String(b.infoSnapshot ?? ''), invalidation: String(b.invalidation ?? '') }, v.equityPLN) };
  },

  'POST /api/portfolio/experiment/close': async (req, cfg) => {
    const state = sanitizeState(req.body?.state);
    const { marks } = await marksFor(state, cfg);
    const v = valuePortfolio(state, marks);
    return { state: closeExperiment(state, String(req.body?.id ?? ''), v.equityPLN, String(req.body?.lesson ?? '')) };
  },

  // --- AI Analyst ---
  'POST /api/analyst/report': async (req, cfg) => {
    const b = req.body ?? {};
    const i = inst(String(b.symbol ?? ''));
    const iv = INTERVALS.includes(b.interval) ? (b.interval as Interval) : '1d';
    const env = await getCandles(i, iv, DEFAULT_BARS[iv], cfg);
    const pack = analyze(env.data, { intraday: iv === '1h' || iv === '15min', periodsPerYear: periodsPerYear(iv), closeOnly: env.closeOnly });
    let quote;
    try { quote = (await getQuote(i, cfg)).data; } catch { /* raport działa na świecach */ }
    const nb = await newsBundle(cfg, i.id).catch(() => ({ items: [] as NewsItem[], notice: undefined as string | undefined, mode: 'live' as const }));
    const maxLoss = num(b.maxLossPct, 'maxLossPct', { min: 1, max: 99 });
    const report = buildReport({ inst: i, interval: iv, candles: env.data, pack, quote, news: nb.items, mode: env.mode, source: env.source, notice: [env.notice, nb.notice].filter(Boolean).join(' '), maxLossPct: maxLoss });
    let ai: unknown = null;
    if (b.ai) {
      if (!aiConfigured(cfg)) ai = { error: { code: 'no_key', message: 'Model AI nie jest skonfigurowany — raport regułowy działa bez niego.' } };
      else {
        try {
          const r = await complete(cfg, { tier: 'deep', system: ANALYST_SYSTEM, user: `Kontekst (JSON):\n${JSON.stringify(compactContext(report, pack, nb.items))}\n\nZadanie: napisz krótki komentarz (maks. 150 słów) podsumowujący sytuację, główne argumenty za i przeciw oraz warunki unieważnienia. Oznacz interpretacje i hipotezy.`, maxTokens: 500 });
          ai = { text: r.text, model: r.model, cached: r.cached, costUsd: r.costUsd, label: 'Komentarz AI — interpretacja, nie fakt' };
        } catch (e) { ai = { error: errInfo(e) }; }
      }
    }
    return { report, ai };
  },

  'POST /api/analyst/ask': async (req, cfg) => {
    const b = req.body ?? {};
    const PRESETS: Record<string, string> = {
      thesis: 'Zbuduj TEZĘ inwestycyjną (argumenty za) i osobno ANTYTEZĘ (argumenty przeciw — rola adwokata diabła). Do każdej podaj, co by ją unieważniło. Oznacz FAKT / INTERPRETACJA / HIPOTEZA. Na końcu: 3 rzeczy do sprawdzenia przed jakąkolwiek decyzją. Nie zalecaj kupna ani sprzedaży.',
      premortem: 'Zrób pre-mortem: załóż, że za 3 miesiące wirtualna pozycja w tym instrumencie jest 20% pod wodą. Wymień do 5 najbardziej prawdopodobnych przyczyn WYNIKAJĄCYCH Z KONTEKSTU (nie wymyślaj zdarzeń) i dla każdej wskaźnik wczesnego ostrzegania, który można monitorować.',
      explain: 'Wyjaśnij prostym językiem, jak dla początkującego: co pokazują wskaźniki z kontekstu, dlaczego cena mogła się tak zachować i czego z tych danych NIE da się wywnioskować. Oddziel fakty od hipotez.',
    };
    const preset = typeof b.preset === 'string' ? PRESETS[b.preset] : undefined;
    const question = preset ?? String(b.question ?? '').trim().slice(0, 1000);
    if (!question) throw new HttpError(400, 'Wpisz pytanie.');
    if (!aiConfigured(cfg)) throw new HttpError(503, 'Pytania w języku polskim wymagają skonfigurowanego modelu AI (klucz po stronie serwera). Raporty regułowe działają bez AI.', 'ai_not_configured');
    let context: unknown = { info: 'Brak wskazanego instrumentu — nie masz danych rynkowych; nie podawaj notowań ani wskaźników.' };
    if (b.symbol) {
      const i = inst(String(b.symbol));
      const iv = INTERVALS.includes(b.interval) ? (b.interval as Interval) : '1d';
      const env = await getCandles(i, iv, DEFAULT_BARS[iv], cfg);
      const pack = analyze(env.data, { intraday: iv === '1h' || iv === '15min', periodsPerYear: periodsPerYear(iv), closeOnly: env.closeOnly });
      const nb = await newsBundle(cfg, i.id).catch(() => ({ items: [] as NewsItem[] }));
      context = compactContext(buildReport({ inst: i, interval: iv, candles: env.data, pack, news: nb.items, mode: env.mode, source: env.source }), pack, nb.items);
    }
    const r = await complete(cfg, { tier: 'deep', system: ANALYST_SYSTEM, user: `Kontekst (JSON):\n${JSON.stringify(context)}\n\nPytanie użytkownika: ${question}`, maxTokens: 700 });
    return { answer: r.text, label: 'Odpowiedź AI — interpretacja, nie fakt; nie jest poradą inwestycyjną', model: r.model, cached: r.cached, costUsd: r.costUsd };
  },
};

/** Publiczne dane rynkowe bez danych użytkownika — wspólny cache CDN oszczędza darmowe limity dostawców. */
const CDN_CACHE: Record<string, number> = { 'GET /api/quotes': 60, 'GET /api/risk': 300, 'GET /api/analysis': 120, 'GET /api/news': 300, 'GET /api/smartmoney/fund': 3600, 'GET /api/smartmoney/insiders': 1800, 'GET /api/score': 300, 'GET /api/features': 3600, 'GET /api/profile': 86400 };

export async function handle(req: ApiRequest): Promise<ApiResponse> {
  const key = `${req.method.toUpperCase()} ${req.path.replace(/\/+$/, '')}`;
  const h = routes[key];
  if (!h) return { status: req.method === 'GET' || req.method === 'POST' ? 404 : 405, body: { error: { code: 'not_found', message: 'Nie znaleziono zasobu.' } } };
  try {
    const body: any = await h(req, getConfig());
    // Odpowiedź z brakami trzymamy krótko, żeby chwilowa awaria źródła szybko zniknęła.
    const partial = Array.isArray(body?.items) && body.items.some((x: any) => x?.error && x.error.code !== 'no_key' && x.error.code !== 'unsupported');
    return { status: 200, body, cacheSec: partial ? Math.min(15, CDN_CACHE[key] ?? 0) : CDN_CACHE[key] };
  } catch (e) {
    if (e instanceof HttpError) return { status: e.status, body: { error: { code: e.code, message: e.message } } };
    if (e instanceof PortfolioError) return { status: 400, body: { error: { code: e.code, message: e.message } } };
    if (e instanceof ProviderError) {
      const status = e.code === 'rate_limited' ? 429 : e.code === 'no_key' || e.code === 'budget' ? 503 : e.code === 'not_found' ? 404 : 502;
      return { status, body: { error: { code: e.code, provider: e.provider, message: redact(e.message) } } };
    }
    console.error('[invest-lab] błąd wewnętrzny:', redact(e instanceof Error ? e.stack ?? e.message : String(e)));
    return { status: 500, body: { error: { code: 'internal', message: 'Błąd wewnętrzny serwera.' } } };
  }
}
