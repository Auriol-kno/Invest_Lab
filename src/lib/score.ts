// Invest Score (0–100) — CZĘŚCIOWY i jawny co do pokrycia danych. Zasada: brak danych NIGDY nie daje punktów.
// Składniki bez danych są wyłączone z wyniku i pokazane jako „brak danych”; przy pokryciu < 50% wyniku nie podajemy w ogóle.
// To narzędzie edukacyjne porządkujące sygnały, nie rekomendacja ani prognoza.
import type { TechnicalPack } from './indicators';
import type { InsiderSummary } from './smartmoney/compare';

export interface ScoreComponent { id: string; label: string; weight: number; score: number | null; reasons: string[]; missing?: string }
export interface InvestScore { score: number | null; coverage: number; label: string; components: ScoreComponent[]; caveats: string[] }

const clamp = (x: number, a = 0, b = 100) => Math.max(a, Math.min(b, x));

export function trendComponent(p: TechnicalPack): ScoreComponent {
  const w = 25, r: string[] = [];
  const t = p.trend;
  if (t.strength === 'nieokreślona') return { id: 'trend', label: 'Trend', weight: w, score: null, reasons: [], missing: 'za mało danych do oceny trendu' };
  const base = t.direction === 'wzrostowy' ? 70 : t.direction === 'spadkowy' ? 25 : 45;
  const adj = t.strength === 'silny' ? (t.direction === 'wzrostowy' ? 20 : t.direction === 'spadkowy' ? -15 : 0) : t.strength === 'umiarkowany' ? (t.direction === 'wzrostowy' ? 8 : t.direction === 'spadkowy' ? -8 : 0) : 0;
  r.push(`trend ${t.direction}, siła: ${t.strength}`);
  return { id: 'trend', label: 'Trend', weight: w, score: clamp(base + adj), reasons: r.concat(t.reasons.slice(0, 2)) };
}

export function momentumComponent(p: TechnicalPack): ScoreComponent {
  const w = 20, rsi = p.last.rsi, hist = p.last.macdHist, roc = p.last.roc10;
  if (rsi == null && hist == null && roc == null) return { id: 'momentum', label: 'Momentum', weight: w, score: null, reasons: [], missing: 'brak wskaźników momentum' };
  let s = 50; const r: string[] = [];
  if (rsi != null) {
    if (rsi >= 80) { s -= 15; r.push(`RSI ${rsi.toFixed(0)} — silne wykupienie`); }
    else if (rsi >= 55) { s += 12; r.push(`RSI ${rsi.toFixed(0)} — przewaga kupujących`); }
    else if (rsi <= 30) { s -= 5; r.push(`RSI ${rsi.toFixed(0)} — wyprzedanie (ryzyko dalszych spadków albo odbicia)`); }
    else if (rsi < 45) { s -= 10; r.push(`RSI ${rsi.toFixed(0)} — przewaga sprzedających`); }
  }
  if (hist != null) { s += hist > 0 ? 10 : -10; r.push(`histogram MACD ${hist > 0 ? 'dodatni' : 'ujemny'}`); }
  if (roc != null) { s += roc > 0 ? 8 : -8; r.push(`zmiana 10 okresów ${roc > 0 ? '+' : ''}${roc.toFixed(1)}%`); }
  return { id: 'momentum', label: 'Momentum', weight: w, score: clamp(s), reasons: r };
}

/** Ryzyko: im niższa zmienność względem ceny, tym wyższy wynik (wynik = „komfort”, nie „okazja”). */
export function riskComponent(p: TechnicalPack): ScoreComponent {
  const w = 15, atr = p.last.atr, price = p.last.price;
  if (atr == null || price == null || price <= 0) return { id: 'risk', label: 'Ryzyko (zmienność)', weight: w, score: null, reasons: [], missing: 'brak ATR lub ceny' };
  const pct = (atr / price) * 100;
  const s = pct < 1 ? 85 : pct < 2 ? 70 : pct < 3 ? 55 : pct < 5 ? 35 : 15;
  return { id: 'risk', label: 'Ryzyko (zmienność)', weight: w, score: s, reasons: [`ATR ≈ ${pct.toFixed(1)}% ceny dziennie — ${pct < 2 ? 'umiarkowana' : pct < 4 ? 'podwyższona' : 'wysoka'} zmienność`] };
}

export interface FundSignal { holders: number; adding: number; reducing: number; opened: number; closed: number; funds: number }
export function smartMoneyComponent(ins: InsiderSummary | null, fund: FundSignal | null): ScoreComponent {
  const w = 20;
  if (!ins && !fund) return { id: 'smart', label: 'Smart Money', weight: w, score: null, reasons: [], missing: 'brak danych insiderów i funduszy (SEC dotyczy spółek z USA)' };
  let s = 50; const r: string[] = [];
  if (ins) {
    if (ins.cluster) { s += 25; r.push(`klaster zakupów: ${ins.distinctBuyers} insiderów kupiło na rynku w ${ins.windowDays} dni`); }
    else if (ins.openMarketBuys > 0) { s += 10; r.push(`${ins.openMarketBuys} zakup(ów) insiderów na rynku w ${ins.windowDays} dni`); }
    if (ins.openMarketSells > 0 && ins.openMarketBuys === 0) { s -= 5; r.push(`tylko sprzedaże insiderów (${ins.openMarketSells}) — często planowe, słaby sygnał`); }
    if (!ins.openMarketBuys && !ins.openMarketSells) r.push('brak transakcji insiderów na rynku jawnym w oknie — neutralnie');
  }
  if (fund && fund.funds > 0) {
    const net = fund.adding + fund.opened - fund.reducing - fund.closed;
    s += clamp(net * 5, -15, 15);
    r.push(`wśród ${fund.funds} śledzonych funduszy: ${fund.adding + fund.opened} zwiększa/otwiera, ${fund.reducing + fund.closed} zmniejsza/zamyka (dane z 13F, opóźnione)`);
  }
  return { id: 'smart', label: 'Smart Money', weight: w, score: clamp(s), reasons: r };
}

export const fundamentalsMissing = (): ScoreComponent => ({ id: 'fund', label: 'Fundamenty i katalizatory', weight: 20, score: null, reasons: [], missing: 'moduł fundamentów (FMP) jeszcze niepodłączony — nie wliczam punktów' });

export function investScore(comps: ScoreComponent[]): InvestScore {
  const total = comps.reduce((s, c) => s + c.weight, 0);
  const have = comps.filter((c) => c.score !== null);
  const coverage = Math.round((have.reduce((s, c) => s + c.weight, 0) / total) * 100);
  const caveats = ['Wynik porządkuje sygnały — nie jest prognozą ani poradą inwestycyjną.'];
  const missing = comps.filter((c) => c.score === null);
  if (missing.length) caveats.push(`Bez danych (niewliczone): ${missing.map((m) => m.label).join(', ')}.`);
  if (coverage < 50) return { score: null, coverage, label: 'za mało danych', components: comps, caveats: [...caveats, 'Pokrycie danych poniżej 50% — wyniku nie podaję.'] };
  const score = Math.round(have.reduce((s, c) => s + c.score! * c.weight, 0) / have.reduce((s, c) => s + c.weight, 0));
  const label = score >= 70 ? 'sygnały sprzyjające' : score >= 50 ? 'sygnały mieszane' : score >= 35 ? 'sygnały osłabione' : 'sygnały niesprzyjające';
  return { score, coverage, label: `${label} (pokrycie danych ${coverage}%)`, components: comps, caveats };
}
