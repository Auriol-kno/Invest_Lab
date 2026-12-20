// Silnik wirtualnego portfela (czyste funkcje, bez I/O). Stan jest przekazywany i zwracany —
// dzięki temu ten sam kod działa lokalnie, na Vercel i później z Supabase.
// To SYMULACJA: nic nie jest wysyłane do brokera.
import { maxDrawdownPct } from './indicators';

export interface PortfolioSettings {
  startingCapitalPLN: number;
  /** Maksymalna akceptowalna strata portfela (%). To limit ostrzegawczy, NIE gwarancja ochrony kapitału. */
  maxLossPct: number;
  baseCurrency: 'PLN';
  /** Prowizja (% wartości transakcji) — wartość przykładowa, zweryfikuj w aktualnym cenniku brokera. */
  commissionPct: number;
  minCommissionLocal: number;
  /** Spread przewalutowania (%) naliczany w złą stronę przy kupnie i sprzedaży (waluta ≠ PLN). */
  fxSpreadPct: number;
  platform: string;
  markets: string[];
  experiment: { start: string; end: string; targetPicks: number };
}

export const DEFAULT_SETTINGS: PortfolioSettings = {
  startingCapitalPLN: 1000,
  maxLossPct: 20,
  baseCurrency: 'PLN',
  commissionPct: 0.25,
  minCommissionLocal: 0,
  fxSpreadPct: 0.5,
  platform: 'Revolut',
  markets: ['USA', 'Europa', 'Japonia', 'Azja'],
  experiment: { start: '2026-12-19', end: '2027-01-19', targetPicks: 2 },
};

export interface Position {
  symbol: string;
  name?: string;
  sector?: string;
  currency: string;
  qty: number;
  /** Łączny koszt nabycia w PLN (z prowizjami i spreadem FX) pozostałej ilości. */
  costBasisPLN: number;
  openedAt: number;
}

export interface Trade {
  id: string;
  ts: number;
  symbol: string;
  name?: string;
  side: 'buy' | 'sell';
  qty: number;
  priceLocal: number;
  currency: string;
  fxMid: number;
  fxApplied: number;
  feeLocal: number;
  /** Kupno: całkowity koszt PLN (z opłatami). Sprzedaż: wpływ netto PLN. */
  totalPLN: number;
  realizedPnlPLN?: number;
  rationale?: string;
  /** Skąd pochodziła cena: 'demo' = syntetyczna (wynik nie jest realny). */
  dataMode?: 'demo' | 'live';
}

export interface JournalEntry { id: string; ts: number; text: string; tags: string[] }

export interface Experiment {
  id: string;
  name: string;
  hypothesis: string;
  decisionTs: number;
  symbols: string[];
  /** Informacje dostępne w momencie decyzji — żeby później uczciwie ocenić proces, nie tylko wynik. */
  infoSnapshot: string;
  invalidation: string;
  startDate: string;
  endDate: string;
  startEquityPLN: number;
  status: 'open' | 'closed';
  result?: { closedAt: number; endEquityPLN: number; returnPct: number; verdict: 'hipoteza potwierdzona' | 'hipoteza obalona' | 'wynik niejednoznaczny'; lesson: string };
}

export interface PortfolioState {
  version: 1;
  createdAt: number;
  settings: PortfolioSettings;
  cashPLN: number;
  positions: Position[];
  trades: Trade[];
  equityHistory: { ts: number; equityPLN: number }[];
  journal: JournalEntry[];
  experiments: Experiment[];
  realizedPnlPLN: number;
  feesPaidPLN: number;
}

export class PortfolioError extends Error {
  constructor(message: string, public code: string) { super(message); }
}

const round = (x: number, d: number) => { const m = 10 ** d; return Math.round(x * m) / m; };
const floorQty = (x: number) => Math.floor(x * 1e6 + 1e-9) / 1e6;
const uid = (p: string, ts: number, n: number) => `${p}_${ts.toString(36)}_${n.toString(36)}`;

export function createPortfolio(settings: Partial<PortfolioSettings> = {}, now = Date.now()): PortfolioState {
  const s: PortfolioSettings = { ...DEFAULT_SETTINGS, ...settings, experiment: { ...DEFAULT_SETTINGS.experiment, ...(settings.experiment ?? {}) } };
  validateSettings(s);
  return { version: 1, createdAt: now, settings: s, cashPLN: s.startingCapitalPLN, positions: [], trades: [], equityHistory: [{ ts: now, equityPLN: s.startingCapitalPLN }], journal: [], experiments: [], realizedPnlPLN: 0, feesPaidPLN: 0 };
}

export function validateSettings(s: PortfolioSettings) {
  if (!(s.startingCapitalPLN > 0)) throw new PortfolioError('Kapitał początkowy musi być dodatni.', 'bad_settings');
  if (!(s.maxLossPct > 0 && s.maxLossPct < 100)) throw new PortfolioError('Maksymalna strata musi być w przedziale (0, 100)%.', 'bad_settings');
  if (s.commissionPct < 0 || s.fxSpreadPct < 0 || s.minCommissionLocal < 0) throw new PortfolioError('Koszty nie mogą być ujemne.', 'bad_settings');
}

export function updateSettings(state: PortfolioState, patch: Partial<PortfolioSettings>): PortfolioState {
  const s = { ...state.settings, ...patch, experiment: { ...state.settings.experiment, ...(patch.experiment ?? {}) } };
  validateSettings(s);
  const next = structuredClone(state);
  // Zmiana kapitału początkowego przy braku transakcji przelicza też gotówkę.
  if (patch.startingCapitalPLN !== undefined && state.trades.length === 0) {
    next.cashPLN = s.startingCapitalPLN;
    next.equityHistory = [{ ts: state.createdAt, equityPLN: s.startingCapitalPLN }];
  }
  next.settings = s;
  return next;
}

export interface Order {
  symbol: string;
  name?: string;
  sector?: string;
  side: 'buy' | 'sell';
  /** Liczba sztuk (ułamki dozwolone, do 6 miejsc). Dla sprzedaży: 'all' zamyka pozycję. */
  qty?: number | 'all';
  /** Alternatywa dla kupna: kwota w PLN do wydania (łącznie z opłatami). */
  amountPLN?: number;
  priceLocal: number;
  currency: string;
  /** Kurs średni: ile PLN za 1 jednostkę waluty instrumentu (dla PLN = 1). */
  fxRate: number;
  ts: number;
  rationale?: string;
  dataMode?: 'demo' | 'live';
}

function fees(s: PortfolioSettings, notionalLocal: number) {
  return Math.max(s.minCommissionLocal, (s.commissionPct / 100) * notionalLocal);
}

export function executeTrade(state: PortfolioState, o: Order): { state: PortfolioState; trade: Trade } {
  const s = state.settings;
  if (!o.symbol) throw new PortfolioError('Brak symbolu.', 'bad_order');
  if (!(o.priceLocal > 0) || !Number.isFinite(o.priceLocal)) throw new PortfolioError('Cena musi być dodatnia.', 'bad_price');
  if (!(o.fxRate > 0) || !Number.isFinite(o.fxRate)) throw new PortfolioError('Kurs waluty musi być dodatni.', 'bad_fx');
  const isPLN = o.currency === 'PLN';
  const fxMid = isPLN ? 1 : o.fxRate;
  const spread = isPLN ? 0 : s.fxSpreadPct / 100;
  const next = structuredClone(state);
  const pos = next.positions.find((p) => p.symbol === o.symbol);
  const n = next.trades.length + 1;

  if (o.side === 'buy') {
    const fx = fxMid * (1 + spread);
    let qty: number;
    if (o.amountPLN !== undefined) {
      if (!(o.amountPLN > 0)) throw new PortfolioError('Kwota musi być dodatnia.', 'bad_amount');
      const pct = s.commissionPct / 100;
      let q = o.amountPLN / (o.priceLocal * fx * (1 + pct));
      if (pct * q * o.priceLocal < s.minCommissionLocal) q = (o.amountPLN - s.minCommissionLocal * fx) / (o.priceLocal * fx);
      qty = floorQty(q);
    } else {
      if (typeof o.qty !== 'number' || !(o.qty > 0)) throw new PortfolioError('Podaj dodatnią liczbę sztuk lub kwotę.', 'bad_qty');
      qty = floorQty(o.qty);
    }
    if (!(qty > 0)) throw new PortfolioError('Kwota jest zbyt mała na zakup jakiejkolwiek części akcji.', 'too_small');
    const notional = qty * o.priceLocal;
    const feeLocal = fees(s, notional);
    const totalPLN = (notional + feeLocal) * fx;
    if (totalPLN > next.cashPLN + 1e-9) throw new PortfolioError(`Brak środków: potrzeba ${totalPLN.toFixed(2)} PLN, dostępne ${next.cashPLN.toFixed(2)} PLN.`, 'insufficient_cash');
    next.cashPLN = round(next.cashPLN - totalPLN, 8);
    if (pos) {
      pos.qty = round(pos.qty + qty, 6);
      pos.costBasisPLN += totalPLN;
    } else {
      next.positions.push({ symbol: o.symbol, name: o.name, sector: o.sector, currency: o.currency, qty, costBasisPLN: totalPLN, openedAt: o.ts });
    }
    next.feesPaidPLN += feeLocal * fx + notional * (fx - fxMid);
    const trade: Trade = { id: uid('t', o.ts, n), ts: o.ts, symbol: o.symbol, name: o.name, side: 'buy', qty, priceLocal: o.priceLocal, currency: o.currency, fxMid, fxApplied: fx, feeLocal, totalPLN, rationale: o.rationale, dataMode: o.dataMode };
    next.trades.push(trade);
    return { state: next, trade };
  }

  // sprzedaż
  if (!pos) throw new PortfolioError(`Nie masz pozycji w ${o.symbol} (sprzedaż krótka nie jest obsługiwana).`, 'no_position');
  const qty = o.qty === 'all' || o.qty === undefined ? pos.qty : floorQty(o.qty);
  if (!(qty > 0)) throw new PortfolioError('Liczba sztuk musi być dodatnia.', 'bad_qty');
  if (qty > pos.qty + 1e-9) throw new PortfolioError(`Za mało sztuk: masz ${pos.qty}, próbujesz sprzedać ${qty}.`, 'insufficient_qty');
  const sellQty = Math.min(qty, pos.qty);
  const fx = fxMid * (1 - spread);
  const notional = sellQty * o.priceLocal;
  const feeLocal = fees(s, notional);
  const totalPLN = (notional - feeLocal) * fx;
  const closing = sellQty >= pos.qty - 1e-9;
  const costRemoved = closing ? pos.costBasisPLN : pos.costBasisPLN * (sellQty / pos.qty);
  const realized = totalPLN - costRemoved;
  next.cashPLN = round(next.cashPLN + totalPLN, 8);
  next.realizedPnlPLN += realized;
  next.feesPaidPLN += feeLocal * fx + notional * (fxMid - fx);
  if (closing) next.positions = next.positions.filter((p) => p.symbol !== o.symbol);
  else {
    const p = next.positions.find((x) => x.symbol === o.symbol)!;
    p.qty = round(p.qty - sellQty, 6);
    p.costBasisPLN -= costRemoved;
  }
  const trade: Trade = { id: uid('t', o.ts, n), ts: o.ts, symbol: o.symbol, name: o.name, side: 'sell', qty: sellQty, priceLocal: o.priceLocal, currency: o.currency, fxMid, fxApplied: fx, feeLocal, totalPLN, realizedPnlPLN: realized, rationale: o.rationale, dataMode: o.dataMode };
  next.trades.push(trade);
  return { state: next, trade };
}

export interface Mark { price: number; currency: string; fxRate: number; sector?: string; asOf?: number; mode?: 'demo' | 'live' }

export interface PositionValuation {
  symbol: string; name?: string; sector?: string; currency: string; qty: number;
  avgPriceLocal: number; priceLocal: number; valuePLN: number; costBasisPLN: number;
  pnlPLN: number; pnlPct: number; pnlLocalPct: number; weightPct: number; stale: boolean;
}

export interface Valuation {
  cashPLN: number;
  positionsValuePLN: number;
  equityPLN: number;
  pnlPLN: number;
  pnlPct: number;
  realizedPnlPLN: number;
  feesPaidPLN: number;
  positions: PositionValuation[];
  exposureBySector: { key: string; pct: number }[];
  exposureByCurrency: { key: string; pct: number }[];
  concentration: { topWeightPct: number; hhi: number; label: 'niska' | 'umiarkowana' | 'wysoka' | 'brak pozycji' };
  riskLimit: { maxLossPct: number; currentLossPct: number; usedPct: number; status: 'ok' | 'ostrzeżenie' | 'przekroczony'; message: string };
  maxDrawdownPct: number;
  warnings: string[];
}

/** Wycena po kursie średnim (bez spreadu) — rzeczywista sprzedaż byłaby nieco gorsza o spread i prowizję. */
export function valuePortfolio(state: PortfolioState, marks: Record<string, Mark>): Valuation {
  const warnings: string[] = [];
  const raw = state.positions.map((p) => {
    const m = marks[p.symbol];
    const stale = !m;
    const price = m ? m.price : p.costBasisPLN / p.qty; // brak notowania: wyceniamy po koszcie i oznaczamy
    const fx = m ? (p.currency === 'PLN' ? 1 : m.fxRate) : 1;
    const valuePLN = m ? p.qty * price * fx : p.costBasisPLN;
    if (stale) warnings.push(`Brak aktualnego notowania ${p.symbol} — pozycja wyceniona po koszcie nabycia.`);
    return { p, price, valuePLN, stale, sector: p.sector ?? m?.sector };
  });
  if (Object.values(marks).some((m) => m.mode === 'demo') || state.trades.some((t) => t.dataMode === 'demo'))
    warnings.push('DANE DEMO: transakcje lub wycena opierają się na syntetycznych cenach — wynik nie jest realny i nie nadaje się do oceny eksperymentu.');
  const positionsValuePLN = raw.reduce((s, r) => s + r.valuePLN, 0);
  const equityPLN = state.cashPLN + positionsValuePLN;
  const start = state.settings.startingCapitalPLN;
  const positions: PositionValuation[] = raw.map(({ p, price, valuePLN, stale, sector }) => {
    const buyTrades = state.trades.filter((t) => t.symbol === p.symbol && t.side === 'buy');
    const q = buyTrades.reduce((s, t) => s + t.qty, 0);
    const avgPriceLocal = q > 0 ? buyTrades.reduce((s, t) => s + t.qty * t.priceLocal, 0) / q : price;
    return {
      symbol: p.symbol, name: p.name, sector, currency: p.currency, qty: p.qty, avgPriceLocal, priceLocal: price,
      valuePLN, costBasisPLN: p.costBasisPLN, pnlPLN: valuePLN - p.costBasisPLN,
      pnlPct: p.costBasisPLN > 0 ? ((valuePLN - p.costBasisPLN) / p.costBasisPLN) * 100 : 0,
      pnlLocalPct: avgPriceLocal > 0 ? ((price - avgPriceLocal) / avgPriceLocal) * 100 : 0,
      weightPct: equityPLN > 0 ? (valuePLN / equityPLN) * 100 : 0, stale,
    };
  });
  const expo = (keyOf: (p: PositionValuation) => string, cashKey: string) => {
    const m = new Map<string, number>();
    if (state.cashPLN > 0) m.set(cashKey, state.cashPLN);
    for (const p of positions) m.set(keyOf(p), (m.get(keyOf(p)) ?? 0) + p.valuePLN);
    return [...m.entries()].map(([key, v]) => ({ key, pct: equityPLN > 0 ? (v / equityPLN) * 100 : 0 })).sort((a, b) => b.pct - a.pct);
  };
  const weights = positions.map((p) => (positionsValuePLN > 0 ? p.valuePLN / positionsValuePLN : 0));
  const hhi = weights.reduce((s, w) => s + w * w, 0);
  const top = weights.length ? Math.max(...weights) * 100 : 0;
  const concentration = { topWeightPct: top, hhi, label: (positions.length === 0 ? 'brak pozycji' : top > 50 || hhi > 0.5 ? 'wysoka' : top > 30 || hhi > 0.3 ? 'umiarkowana' : 'niska') as Valuation['concentration']['label'] };
  if (concentration.label === 'wysoka') warnings.push(`Wysoka koncentracja: największa pozycja to ${top.toFixed(0)}% wartości inwestycji.`);
  const lossPct = Math.max(0, ((start - equityPLN) / start) * 100);
  const used = (lossPct / state.settings.maxLossPct) * 100;
  const status = lossPct >= state.settings.maxLossPct ? 'przekroczony' : used >= 75 ? 'ostrzeżenie' : 'ok';
  const message = status === 'przekroczony'
    ? `Strata ${lossPct.toFixed(1)}% przekroczyła ustalony limit ${state.settings.maxLossPct}%. Limit jest sygnałem do przeglądu decyzji — nie zabezpiecza kapitału (ceny mogą „przeskoczyć” poziomy).`
    : status === 'ostrzeżenie'
      ? `Wykorzystano ${used.toFixed(0)}% limitu straty (${lossPct.toFixed(1)}% z ${state.settings.maxLossPct}%).`
      : `Strata ${lossPct.toFixed(1)}% — w granicach limitu ${state.settings.maxLossPct}% (limit nie jest gwarancją).`;
  const eq = [...state.equityHistory.map((e) => e.equityPLN), equityPLN];
  return {
    cashPLN: state.cashPLN, positionsValuePLN, equityPLN, pnlPLN: equityPLN - start, pnlPct: ((equityPLN - start) / start) * 100,
    realizedPnlPLN: state.realizedPnlPLN, feesPaidPLN: state.feesPaidPLN, positions,
    exposureBySector: expo((p) => p.sector ?? 'Nieokreślony', 'Gotówka'),
    exposureByCurrency: expo((p) => p.currency, 'PLN'),
    concentration, riskLimit: { maxLossPct: state.settings.maxLossPct, currentLossPct: lossPct, usedPct: used, status, message },
    maxDrawdownPct: maxDrawdownPct(eq), warnings,
  };
}

export function recordEquity(state: PortfolioState, ts: number, equityPLN: number, minGapMs = 60_000): PortfolioState {
  const last = state.equityHistory[state.equityHistory.length - 1];
  if (last && ts - last.ts < minGapMs) return state;
  const next = structuredClone(state);
  next.equityHistory.push({ ts, equityPLN: round(equityPLN, 4) });
  if (next.equityHistory.length > 5000) next.equityHistory = next.equityHistory.slice(-5000);
  return next;
}

export interface SizeInput {
  equityPLN: number; cashPLN?: number; riskPct: number; entry: number; stop: number;
  fxRate: number; currency: string; maxPositionPct?: number; fxSpreadPct?: number; commissionPct?: number;
}

/** Kalkulator wielkości pozycji (długa): ile sztuk, aby strata przy dojściu do stopu = riskPct kapitału. */
export function sizePosition(i: SizeInput) {
  const warnings: string[] = [];
  if (!(i.entry > 0) || !(i.stop > 0)) throw new PortfolioError('Cena wejścia i stop muszą być dodatnie.', 'bad_size');
  if (i.stop >= i.entry) throw new PortfolioError('Stop musi być poniżej ceny wejścia (pozycja długa).', 'bad_size');
  const fx = i.currency === 'PLN' ? 1 : i.fxRate * (1 + (i.fxSpreadPct ?? 0) / 100);
  const costFactor = 1 + (i.commissionPct ?? 0) / 100;
  const riskPLN = (i.equityPLN * i.riskPct) / 100;
  const lossPerShare = (i.entry - i.stop) * fx + i.entry * fx * ((i.commissionPct ?? 0) / 100) * 2;
  let qty = riskPLN / lossPerShare;
  let capped: string | null = null;
  const maxPos = ((i.maxPositionPct ?? 100) / 100) * i.equityPLN;
  const maxCash = i.cashPLN ?? i.equityPLN;
  const perShareCost = i.entry * fx * costFactor;
  if (qty * perShareCost > maxPos) { qty = maxPos / perShareCost; capped = `limit wielkości pozycji ${i.maxPositionPct}% kapitału`; }
  if (qty * perShareCost > maxCash) { qty = maxCash / perShareCost; capped = 'dostępna gotówka'; }
  qty = floorQty(qty);
  const positionPLN = qty * perShareCost;
  const lossIfStopPLN = qty * lossPerShare;
  if (capped) warnings.push(`Wielkość ograniczona przez: ${capped}.`);
  warnings.push('Stop-loss nie gwarantuje wyjścia po zadanej cenie — przy luce (np. po publikacji wyników) strata może być większa.');
  if (positionPLN < 1) warnings.push('Pozycja wychodzi poniżej 1 PLN — rozważ szerszy stop lub większe ryzyko na transakcję.');
  return { qty, positionPLN, lossIfStopPLN, lossPctOfEquity: (lossIfStopPLN / i.equityPLN) * 100, positionPctOfEquity: (positionPLN / i.equityPLN) * 100, warnings };
}

/** Scenariusz „co jeśli”: szoki cenowe (%) per symbol / sektor / '*' oraz szok kursu waluty wobec PLN (%). */
export function simulateScenario(v: Valuation, settings: PortfolioSettings, shocks: Record<string, number>, fxShocks: Record<string, number> = {}) {
  let after = v.cashPLN;
  const rows = v.positions.map((p) => {
    const shock = shocks[p.symbol] ?? (p.sector ? shocks[p.sector] : undefined) ?? shocks['*'] ?? 0;
    const fx = p.currency === 'PLN' ? 0 : fxShocks[p.currency] ?? 0;
    const val = p.valuePLN * (1 + shock / 100) * (1 + fx / 100);
    after += val;
    return { symbol: p.symbol, before: p.valuePLN, after: val, deltaPLN: val - p.valuePLN, shock, fx };
  });
  const lossPct = Math.max(0, ((settings.startingCapitalPLN - after) / settings.startingCapitalPLN) * 100);
  return { equityBefore: v.equityPLN, equityAfter: after, deltaPLN: after - v.equityPLN, deltaPct: v.equityPLN > 0 ? ((after - v.equityPLN) / v.equityPLN) * 100 : 0, lossVsStartPct: lossPct, breachesLimit: lossPct >= settings.maxLossPct, rows };
}

export function compareToBenchmark(equity: { ts: number; equityPLN: number }[], bench: { t: number; c: number }[]) {
  if (equity.length < 2 || bench.length < 2) return null;
  const t0 = equity[0].ts;
  const b0 = [...bench].reverse().find((b) => b.t <= t0) ?? bench[0];
  const bN = bench[bench.length - 1];
  const portRet = (equity[equity.length - 1].equityPLN / equity[0].equityPLN - 1) * 100;
  const benchRet = (bN.c / b0.c - 1) * 100;
  return { portfolioReturnPct: portRet, benchmarkReturnPct: benchRet, excessPct: portRet - benchRet };
}

export function addJournal(state: PortfolioState, text: string, tags: string[] = [], ts = Date.now()): PortfolioState {
  if (!text.trim()) throw new PortfolioError('Wpis nie może być pusty.', 'bad_journal');
  const next = structuredClone(state);
  next.journal.unshift({ id: uid('j', ts, next.journal.length + 1), ts, text: text.trim().slice(0, 4000), tags: tags.slice(0, 8) });
  return next;
}

export function createExperiment(state: PortfolioState, input: { name: string; hypothesis: string; symbols: string[]; infoSnapshot: string; invalidation: string; startDate?: string; endDate?: string }, equityPLN: number, ts = Date.now()): PortfolioState {
  if (!input.hypothesis.trim()) throw new PortfolioError('Hipoteza jest wymagana — zapisz ją przed decyzją.', 'bad_experiment');
  if (!input.invalidation.trim()) throw new PortfolioError('Podaj warunek unieważniający hipotezę.', 'bad_experiment');
  const next = structuredClone(state);
  next.experiments.unshift({
    id: uid('x', ts, next.experiments.length + 1), name: input.name.trim() || 'Eksperyment', hypothesis: input.hypothesis.trim(), decisionTs: ts,
    symbols: input.symbols, infoSnapshot: input.infoSnapshot.trim(), invalidation: input.invalidation.trim(),
    startDate: input.startDate ?? state.settings.experiment.start, endDate: input.endDate ?? state.settings.experiment.end,
    startEquityPLN: equityPLN, status: 'open',
  });
  return next;
}

export function closeExperiment(state: PortfolioState, id: string, equityPLN: number, lesson = '', ts = Date.now()): PortfolioState {
  const next = structuredClone(state);
  const x = next.experiments.find((e) => e.id === id);
  if (!x) throw new PortfolioError('Nie znaleziono eksperymentu.', 'no_experiment');
  if (x.status === 'closed') throw new PortfolioError('Eksperyment jest już zamknięty.', 'closed');
  const returnPct = (equityPLN / x.startEquityPLN - 1) * 100;
  const verdict = returnPct > 1 ? 'hipoteza potwierdzona' : returnPct < -1 ? 'hipoteza obalona' : 'wynik niejednoznaczny';
  x.status = 'closed';
  x.result = { closedAt: ts, endEquityPLN: equityPLN, returnPct, verdict, lesson: lesson.trim() || 'Wynik jednego krótkiego eksperymentu nie dowodzi skuteczności metody — oceń też jakość procesu decyzyjnego.' };
  return next;
}
