// Raport analityczny budowany deterministycznie z DANYCH pobranych przez backend (świece, wskaźniki, wiadomości).
// Model językowy (opcjonalny) dostaje tylko skrót tego raportu i może dodać KOMENTARZ oznaczony jako interpretacja AI.
// Raport nie jest rekomendacją inwestycyjną.
import type { Level, TechnicalPack } from './indicators';
import { maxDrawdownPct } from './indicators';
import type { Candle, DataMode, Instrument, Interval, NewsItem, Quote } from './types';

export type SectionKind = 'fakt' | 'wyliczenie' | 'interpretacja' | 'brak danych';
export interface ReportSection { n: number; id: string; title: string; kind: SectionKind; lines: string[] }

export interface Scenario { id: 'optymistyczny' | 'bazowy' | 'pesymistyczny'; label: string; low: number; high: number; movePct: [number, number]; description: string }

export interface AnalystReport {
  symbol: string;
  name: string;
  interval: Interval;
  generatedAt: number;
  asOf: number;
  mode: DataMode;
  source: string;
  notice?: string;
  engine: 'rules';
  disclaimer: string;
  sections: ReportSection[];
  scenarios: Scenario[];
  plan: { support?: number; resistance?: number; entryPullback?: [number, number]; entryBreakout?: number; stop?: number; target?: number; rewardRisk?: number };
  risk: { annualVolPct: number | null; atrPct: number | null; maxDrawdownWindowPct: number; class: 'niskie' | 'umiarkowane' | 'wysokie' | 'bardzo wysokie' | 'nieokreślone' };
}

const HORIZON: Record<Interval, { bars: number; label: string; ppy: number }> = {
  '1d': { bars: 20, label: '≈20 sesji (około miesiąca)', ppy: 252 },
  '1w': { bars: 4, label: '4 tygodnie', ppy: 52 },
  '1mo': { bars: 3, label: '3 miesiące', ppy: 12 },
  '1h': { bars: 35, label: '≈5 sesji', ppy: 252 * 7 },
  '15min': { bars: 112, label: '≈4 sesje', ppy: 252 * 28 },
};
export const periodsPerYear = (iv: Interval) => HORIZON[iv].ppy;

const n2 = (x: number | null | undefined, d = 2) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : x.toLocaleString('pl-PL', { minimumFractionDigits: d, maximumFractionDigits: d }));
const pct = (x: number | null | undefined, d = 1) => (x === null || x === undefined || !Number.isFinite(x) ? '—' : `${x > 0 ? '+' : ''}${n2(x, d)}%`);
const day = (t: number) => new Date(t).toISOString().slice(0, 10);

function perBarSigma(c: Candle[], n = 20): number | null {
  if (c.length < n + 1) return null;
  const r: number[] = [];
  for (let i = c.length - n; i < c.length; i++) r.push(Math.log(c[i].c / c[i - 1].c));
  const m = r.reduce((s, x) => s + x, 0) / r.length;
  return Math.sqrt(r.reduce((s, x) => s + (x - m) ** 2, 0) / (r.length - 1));
}

export interface ReportInput {
  inst: Instrument;
  interval: Interval;
  candles: Candle[];
  pack: TechnicalPack;
  quote?: Quote;
  news: NewsItem[];
  mode: DataMode;
  source: string;
  notice?: string;
  now?: number;
  maxLossPct?: number;
}

export function buildReport(i: ReportInput): AnalystReport {
  const { inst, interval, candles, pack } = i;
  const now = i.now ?? Date.now();
  const price = candles[candles.length - 1].c;
  const prev = candles.length > 1 ? candles[candles.length - 2].c : price;
  const asOf = candles[candles.length - 1].t;
  const hz = HORIZON[interval];
  const sig = perBarSigma(candles);
  const annualVol = sig !== null ? sig * Math.sqrt(hz.ppy) * 100 : null;
  const atrV = pack.last.atr ?? null;
  const atrPct = atrV !== null ? (atrV / price) * 100 : null;
  const closes = candles.map((c) => c.c);
  const win = closes.slice(-Math.min(closes.length, 250));
  const hi = Math.max(...candles.slice(-250).map((c) => c.h));
  const lo = Math.min(...candles.slice(-250).map((c) => c.l));
  const mdd = maxDrawdownPct(win);
  const sections: ReportSection[] = [];
  const add = (id: string, title: string, kind: SectionKind, lines: string[]) => sections.push({ n: sections.length + 1, id, title, kind, lines });

  // 1. Aktualna sytuacja
  const chg = i.quote?.changePct != null ? i.quote.changePct : ((price - prev) / prev) * 100;
  add('situation', 'Aktualna sytuacja', 'fakt', [
    `${inst.name} (${inst.id}): ostatnia cena ${n2(price)} ${inst.currency}, zmiana względem poprzedniej świecy ${pct(chg)} (stan na ${day(asOf)}).`,
    `Zakres ostatnich ${Math.min(candles.length, 250)} świec: ${n2(lo)} – ${n2(hi)}; cena jest ${pct(((price - hi) / hi) * 100)} względem maksimum i ${pct(((price - lo) / lo) * 100)} względem minimum.`,
    `Trend (wg reguł): ${pack.trend.direction}, siła: ${pack.trend.strength}.`,
  ]);

  // 2. Przyczyny ostatnich zmian ceny
  const causes: string[] = [];
  const look = candles.slice(-20);
  let big = { i: -1, r: 0 };
  for (let k = 1; k < look.length; k++) { const r = (look[k].c / look[k - 1].c - 1) * 100; if (Math.abs(r) > Math.abs(big.r)) big = { i: k, r }; }
  if (big.i >= 0) {
    const t = look[big.i].t;
    const flags: string[] = [];
    const gap = pack.gaps.find((g) => g.t === t);
    if (gap) flags.push(`luka cenowa ${gap.type === 'up' ? 'w górę' : 'w dół'} (${n2(gap.sizePct)}%)`);
    const bo = pack.breakouts.find((b) => b.t === t);
    if (bo) flags.push(`wybicie ${bo.dir === 'up' ? 'w górę' : 'w dół'} (${bo.status})`);
    causes.push(`Największy ruch w ostatnich 20 świecach: ${pct(big.r)} dnia ${day(t)}${flags.length ? ` — współwystępuje: ${flags.join(', ')}` : ''}.`);
    const span = interval === '1d' ? 2 * 86400_000 : interval === '1w' ? 7 * 86400_000 : 3 * 3600_000;
    const near = i.news.filter((nw) => Math.abs(nw.publishedAt - t) <= span);
    if (near.length) causes.push(`W pobliżu tej daty opublikowano: ${near.slice(0, 3).map((nw) => `„${nw.title}” (${nw.source})`).join('; ')}. Zbieżność w czasie nie dowodzi związku przyczynowego.`);
    else causes.push('W pobliżu tej daty nie znaleziono wiadomości w źródłach monitorowanych przez Invest Lab — przyczyna ruchu pozostaje nieustalona.');
  } else causes.push('Za mało danych, aby wskazać największy ruch.');
  causes.push('Przyczyny podane powyżej to interpretacja oparta na zbieżności w czasie, nie ustalony fakt.');
  add('causes', 'Przyczyny ostatnich zmian ceny', 'interpretacja', causes);

  // 3. Analiza techniczna
  add('technical', 'Analiza techniczna', 'wyliczenie', [
    ...pack.signals.map((s) => `• ${s.label}${s.value ? ` (${s.value})` : ''} [${s.bias === 'bullish' ? 'wzrostowy ▲' : s.bias === 'bearish' ? 'spadkowy ▼' : 'neutralny ●'}]: ${s.explanation}`),
    pack.conflict.text,
    ...pack.notes,
  ]);

  // 4. Fundamenty
  add('fundamental', 'Analiza fundamentalna', 'brak danych', [
    inst.kind === 'stock' ? 'Brak danych: moduł fundamentów (przychody, EPS, P/E, FCF, marże, zadłużenie) nie jest jeszcze podłączony — to Etap 2 (adapter Financial Modeling Prep). Brak danych nie oznacza dobrych ani złych fundamentów.' : 'Dla tego typu instrumentu (indeks/waluta/surowiec/ETF) analiza fundamentalna spółki nie ma zastosowania.',
  ]);

  // 5. Wydarzenia
  const top = [...i.news].sort((a, b) => b.interpretation.importance - a.interpretation.importance || b.publishedAt - a.publishedAt).slice(0, 5);
  add('events', 'Najważniejsze wydarzenia', top.length ? 'fakt' : 'brak danych', top.length
    ? top.map((nw) => `• ${new Date(nw.publishedAt).toISOString().slice(0, 16).replace('T', ' ')} UTC — ${nw.title} (${nw.source}${nw.groupSize && nw.groupSize > 1 ? `, +${nw.groupSize - 1} podobnych` : ''}). Znaczenie wg reguł: ${nw.interpretation.importance}/5, niepewność: ${nw.interpretation.uncertainty}.`)
    : ['Brak wiadomości dla tego instrumentu w monitorowanych źródłach (lub źródła nie odpowiedziały).']);

  // 6/7. Argumenty
  const pro = pack.signals.filter((s) => s.bias === 'bullish').map((s) => `${s.label}: ${s.explanation}`);
  const con = pack.signals.filter((s) => s.bias === 'bearish').map((s) => `${s.label}: ${s.explanation}`);
  if (pack.trend.direction === 'wzrostowy') pro.unshift(`Trend wzrostowy (${pack.trend.reasons.join(', ')}).`);
  if (pack.trend.direction === 'spadkowy') con.unshift(`Trend spadkowy (${pack.trend.reasons.join(', ')}).`);
  if (annualVol !== null && annualVol >= 40) con.push(`Wysoka zmienność (≈${n2(annualVol, 0)}% rocznie) — duże wahania wartości pozycji.`);
  if (inst.kind === 'stock') con.push('Brak oceny fundamentalnej w tym raporcie (nie wiadomo, czy wycena jest uzasadniona).');
  if (i.mode === 'demo') con.push('Dane są syntetyczne (DEMO) — nie wolno ich używać do decyzji.');
  add('pro', 'Argumenty przemawiające za inwestycją', 'interpretacja', pro.length ? pro.map((x) => `• ${x}`) : ['Brak wyraźnych argumentów wzrostowych w sygnałach technicznych.']);
  add('con', 'Argumenty przeciwko inwestycji', 'interpretacja', con.length ? con.map((x) => `• ${x}`) : ['Brak wyraźnych argumentów spadkowych w sygnałach technicznych — to nie oznacza braku ryzyka.']);

  // 8–10. Scenariusze (mechaniczne, oparte na zmienności)
  const scenarios: Scenario[] = [];
  if (sig !== null) {
    const s = sig * Math.sqrt(hz.bars);
    const mv = (k: number) => (Math.exp(k * s) - 1) * 100;
    scenarios.push(
      { id: 'optymistyczny', label: 'Optymistyczny', low: price * Math.exp(0.5 * s), high: price * Math.exp(s), movePct: [mv(0.5), mv(1)], description: `Ruch w górę o 0,5–1 odchylenia standardowego zmienności w horyzoncie ${hz.label}.` },
      { id: 'bazowy', label: 'Bazowy', low: price * Math.exp(-0.5 * s), high: price * Math.exp(0.5 * s), movePct: [mv(-0.5), mv(0.5)], description: `Cena pozostaje w paśmie ±0,5 odchylenia standardowego (brak kierunku narzuconego).` },
      { id: 'pesymistyczny', label: 'Pesymistyczny', low: price * Math.exp(-s), high: price * Math.exp(-0.5 * s), movePct: [mv(-1), mv(-0.5)], description: `Ruch w dół o 0,5–1 odchylenia standardowego; ruchy większe są możliwe (grube ogony rozkładu).` },
    );
  }
  const sc = (id: Scenario['id']) => scenarios.find((x) => x.id === id);
  const scLines = (x?: Scenario) => (x ? [`Zakres cen ${n2(x.low)} – ${n2(x.high)} ${inst.currency} (${pct(x.movePct[0])} do ${pct(x.movePct[1])}). ${x.description}`] : ['Za mało danych do oszacowania zmienności.']);
  const mech = 'Scenariusz mechaniczny (oparty na zmienności z ostatnich 20 świec), nie prognoza. Prawdopodobieństwa nie są znane.';
  add('scen_opt', 'Scenariusz optymistyczny', 'wyliczenie', [...scLines(sc('optymistyczny')), mech]);
  add('scen_base', 'Scenariusz bazowy', 'wyliczenie', [...scLines(sc('bazowy')), mech]);
  add('scen_pes', 'Scenariusz pesymistyczny', 'wyliczenie', [...scLines(sc('pesymistyczny')), mech]);

  // 11. Poziomy wejścia i wyjścia
  const sup = pack.levels.filter((l: Level) => l.kind === 'support').sort((a, b) => b.price - a.price)[0];
  const res = pack.levels.filter((l: Level) => l.kind === 'resistance').sort((a, b) => a.price - b.price)[0];
  const plan: AnalystReport['plan'] = {};
  const planLines: string[] = [];
  if (sup) plan.support = sup.price;
  if (res) plan.resistance = res.price;
  if (atrV !== null) {
    if (sup && Math.abs(sup.distancePct) <= 12) { plan.entryPullback = [sup.price, sup.price + 0.5 * atrV]; planLines.push(`Strefa wejścia „na cofnięciu”: ${n2(plan.entryPullback[0])} – ${n2(plan.entryPullback[1])} (wsparcie ${n2(sup.price)}, ${sup.touches} dotknięć).`); }
    else planLines.push('Brak bliskiego, potwierdzonego wsparcia — trudno wskazać strefę wejścia „na cofnięciu”.');
    if (res) { plan.entryBreakout = res.price + 0.25 * atrV; planLines.push(`Wejście „na wybiciu”: zamknięcie powyżej ${n2(plan.entryBreakout)} (opór ${n2(res.price)}); część wybić okazuje się fałszywa.`); }
    plan.stop = sup ? sup.price - 0.5 * atrV : price - 2 * atrV;
    plan.target = res ? res.price : price + 2 * atrV;
    const risk = price - plan.stop;
    plan.rewardRisk = risk > 0 ? (plan.target - price) / risk : undefined;
    planLines.push(`Poziom unieważnienia (stop): ${n2(plan.stop)}; poziom odniesienia do realizacji zysku: ${n2(plan.target)}${plan.rewardRisk !== undefined ? `; stosunek zysku do ryzyka ≈ ${n2(plan.rewardRisk, 1)}` : ''}.`);
    if (plan.rewardRisk !== undefined && plan.rewardRisk < 1.5) planLines.push('Stosunek zysku do ryzyka poniżej 1,5 — układ niekorzystny z perspektywy ryzyka.');
  } else planLines.push('ATR niedostępny (źródło podaje tylko kursy zamknięcia lub historia jest za krótka) — nie wyznaczam poziomów wejścia i stopu.');
  planLines.push('Poziomy techniczne do rozważenia, nie rekomendacja. Stop nie gwarantuje wyjścia po zadanej cenie (luki).');
  add('plan', 'Potencjalne poziomy wejścia i wyjścia', 'wyliczenie', planLines);

  // 12. Warunki unieważniające
  const inv: string[] = [];
  if (pack.trend.direction === 'spadkowy') inv.push('Przeważa trend spadkowy: hipoteza wzrostowa wymagałaby co najmniej zamknięcia powyżej SMA50 i dodatniego histogramu MACD.');
  else {
    if (plan.stop !== undefined) inv.push(`Zamknięcie poniżej ${n2(plan.stop)} (poziom unieważnienia).`);
    if (pack.last.sma50 != null) inv.push(`Zamknięcie poniżej SMA50 (${n2(pack.last.sma50)}) przy ujemnym histogramie MACD.`);
    inv.push('Wybicie, które w ciągu kilku świec wraca pod poziom oporu (fałszywe wybicie).');
  }
  if (inst.kind === 'stock') inv.push('Zdarzenia fundamentalne (wyniki, prognozy spółki) mogą unieważnić analizę techniczną z dnia na dzień — przed publikacją wyników ryzyko luk rośnie.');
  add('invalidation', 'Warunki unieważniające hipotezę', 'interpretacja', inv.map((x) => `• ${x}`));

  // 13. Ocena ryzyka
  const cls: AnalystReport['risk']['class'] = annualVol === null ? 'nieokreślone' : annualVol < 15 ? 'niskie' : annualVol < 30 ? 'umiarkowane' : annualVol < 50 ? 'wysokie' : 'bardzo wysokie';
  const riskLines = [
    `Zmienność zrealizowana: ${annualVol !== null ? `≈${n2(annualVol, 0)}% rocznie` : 'brak danych'}; ATR: ${atrPct !== null ? `${n2(atrPct)}% ceny` : 'niedostępny'}; maksymalne obsunięcie w oknie: ${pct(mdd)}. Klasa ryzyka (wg zmienności): ${cls}.`,
  ];
  if (sig !== null && i.maxLossPct) {
    const sh = (Math.exp(sig * Math.sqrt(hz.bars)) - 1) * 100;
    riskLines.push(`Ruch o 1 odchylenie standardowe w horyzoncie ${hz.label} to ok. ${n2(sh)}% ceny. Przy pełnej alokacji kapitału w ten instrument Twój limit straty (${i.maxLossPct}%) odpowiadałby ruchowi ≈${n2(i.maxLossPct / sh, 1)}σ — im mniejsza pozycja, tym większy zapas.`);
  }
  if (pack.gaps.length) riskLines.push(`W oknie wystąpiło ${pack.gaps.length} luk cenowych ≥0,5% — stop-lossy mogą być realizowane po gorszych cenach.`);
  add('risk', 'Ocena ryzyka', 'wyliczenie', riskLines);

  // 14. Źródła i aktualność
  add('sources', 'Źródła i aktualność danych', 'fakt', [
    `Dostawca: ${i.source}; tryb danych: ${i.mode === 'demo' ? 'DEMO (syntetyczne — nie są notowaniami)' : 'LIVE'}; liczba świec: ${candles.length}; interwał: ${interval}; ostatnia świeca: ${new Date(asOf).toISOString()}.`,
    `Raport wygenerowany: ${new Date(now).toISOString()}. Wskaźniki obliczone deterministycznie w kodzie; model językowy nie generował liczb.`,
    ...(i.notice ? [i.notice] : []),
  ]);

  return {
    symbol: inst.id, name: inst.name, interval, generatedAt: now, asOf, mode: i.mode, source: i.source, notice: i.notice, engine: 'rules',
    disclaimer: 'Materiał edukacyjny, nie jest rekomendacją inwestycyjną ani doradztwem. Wyniki historyczne i scenariusze nie gwarantują przyszłych rezultatów.',
    sections, scenarios, plan, risk: { annualVolPct: annualVol, atrPct, maxDrawdownWindowPct: mdd, class: cls },
  };
}

/** Kompaktowy kontekst dla modelu AI — liczby i krótkie opisy, bez surowych serii (oszczędność tokenów). */
export function compactContext(r: AnalystReport, pack: TechnicalPack, news: NewsItem[]) {
  return {
    symbol: r.symbol, name: r.name, interval: r.interval, dataMode: r.mode, asOf: new Date(r.asOf).toISOString(),
    price: pack.last.price, trend: pack.trend, signals: pack.signals.map((s) => ({ id: s.id, bias: s.bias, value: s.value })),
    conflict: pack.conflict.hasConflict, levels: pack.levels.map((l) => ({ kind: l.kind, price: +l.price.toFixed(4), touches: l.touches })),
    scenarios: r.scenarios.map((s) => ({ id: s.id, low: +s.low.toFixed(4), high: +s.high.toFixed(4) })), plan: r.plan, risk: r.risk,
    news: news.slice(0, 4).map((n) => ({ t: new Date(n.publishedAt).toISOString(), title: n.title, source: n.source })),
    fundamentals: 'brak danych',
  };
}
