// Porównanie portfeli 13F między kwartałami + metryki koncentracji + konsensus między funduszami. Czyste funkcje.
import type { Holding } from './parse';

export type ChangeKind = 'nowa' | 'zwiększona' | 'zmniejszona' | 'zlikwidowana' | 'bez zmian';
export interface PositionChange {
  cusip: string; issuer: string; kind: ChangeKind;
  sharesNow: number; sharesPrev: number; sharesChangePct: number | null;
  valueNowUsd: number; valuePrevUsd: number; weightNowPct: number; weightPrevPct: number;
}

const key = (h: Holding) => `${h.cusip}|${h.putCall ?? ''}`;
const equity = (h: Holding[]) => h.filter((x) => x.type === 'SH');
const total = (h: Holding[]) => h.reduce((s, x) => s + x.valueUsd, 0);

/** Zmiana ilości akcji < 1% traktujemy jako „bez zmian” (korekty, splity nie są transakcją — patrz uwaga w UI). */
const EPS = 0.01;

export function comparePortfolios(now: Holding[], prev: Holding[]): PositionChange[] {
  const a = equity(now), b = equity(prev);
  const ta = total(a) || 1, tb = total(b) || 1;
  const pm = new Map(b.map((x) => [key(x), x]));
  const nm = new Map(a.map((x) => [key(x), x]));
  const out: PositionChange[] = [];
  for (const x of a) {
    const p = pm.get(key(x));
    const pct = p && p.shares > 0 ? (x.shares - p.shares) / p.shares : null;
    const kind: ChangeKind = !p ? 'nowa' : pct! > EPS ? 'zwiększona' : pct! < -EPS ? 'zmniejszona' : 'bez zmian';
    out.push({ cusip: x.cusip, issuer: x.issuer, kind, sharesNow: x.shares, sharesPrev: p?.shares ?? 0, sharesChangePct: pct === null ? null : pct * 100, valueNowUsd: x.valueUsd, valuePrevUsd: p?.valueUsd ?? 0, weightNowPct: (x.valueUsd / ta) * 100, weightPrevPct: p ? (p.valueUsd / tb) * 100 : 0 });
  }
  for (const p of b) if (!nm.has(key(p))) out.push({ cusip: p.cusip, issuer: p.issuer, kind: 'zlikwidowana', sharesNow: 0, sharesPrev: p.shares, sharesChangePct: -100, valueNowUsd: 0, valuePrevUsd: p.valueUsd, weightNowPct: 0, weightPrevPct: (p.valueUsd / tb) * 100 });
  return out.sort((x, y) => Math.max(y.weightNowPct, y.weightPrevPct) - Math.max(x.weightNowPct, x.weightPrevPct));
}

export interface PortfolioStats { positions: number; totalUsd: number; top1Pct: number; top5Pct: number; top10Pct: number; hhi: number; optionsPct: number }
export function portfolioStats(h: Holding[]): PortfolioStats {
  const all = total(h) || 1;
  const eq = equity(h).filter((x) => !x.putCall).sort((a, b) => b.valueUsd - a.valueUsd);
  const w = eq.map((x) => x.valueUsd / all);
  const sum = (n: number) => w.slice(0, n).reduce((s, x) => s + x, 0) * 100;
  return { positions: h.length, totalUsd: all === 1 && !h.length ? 0 : all, top1Pct: sum(1), top5Pct: sum(5), top10Pct: sum(10), hhi: Math.round(w.reduce((s, x) => s + x * x, 0) * 10000), optionsPct: (h.filter((x) => x.putCall).reduce((s, x) => s + x.valueUsd, 0) / all) * 100 };
}

/** Obrót: udział wartości pozycji nowych/zlikwidowanych/zmienionych w portfelu — przybliżenie, nie realny turnover (brak cen transakcji). */
export function turnoverPct(ch: PositionChange[]): number {
  const moved = ch.filter((c) => c.kind !== 'bez zmian').reduce((s, c) => s + Math.abs(c.valueNowUsd - c.valuePrevUsd), 0);
  const base = ch.reduce((s, c) => s + Math.max(c.valueNowUsd, c.valuePrevUsd), 0) || 1;
  return (moved / base) * 100;
}

export interface FundView { id: string; name: string; reportDate: string; changes: PositionChange[] }
export interface ConsensusRow {
  cusip: string; issuer: string; funds: number; adding: number; reducing: number; opened: number; closed: number;
  holders: { fund: string; weightPct: number; kind: ChangeKind }[]; avgWeightPct: number;
}
/** Konsensus: ile funduszy z listy trzyma / zwiększa / otwiera / zamyka daną spółkę. Brak funduszu w danych ≠ „nie trzyma”. */
export function consensus(funds: FundView[]): ConsensusRow[] {
  const m = new Map<string, ConsensusRow>();
  for (const f of funds) {
    for (const c of f.changes) {
      let r = m.get(c.cusip);
      if (!r) m.set(c.cusip, (r = { cusip: c.cusip, issuer: c.issuer, funds: 0, adding: 0, reducing: 0, opened: 0, closed: 0, holders: [], avgWeightPct: 0 }));
      if (c.kind === 'zlikwidowana') { r.closed++; continue; }
      r.funds++;
      if (c.kind === 'zwiększona') r.adding++;
      if (c.kind === 'zmniejszona') r.reducing++;
      if (c.kind === 'nowa') r.opened++;
      r.holders.push({ fund: f.name, weightPct: c.weightNowPct, kind: c.kind });
    }
  }
  const rows = [...m.values()];
  for (const r of rows) r.avgWeightPct = r.holders.length ? r.holders.reduce((s, x) => s + x.weightPct, 0) / r.holders.length : 0;
  return rows.sort((a, b) => b.funds - a.funds || (b.adding + b.opened) - (a.adding + a.opened) || b.avgWeightPct - a.avgWeightPct);
}

// ---------- Insiderzy ----------
import type { InsiderTx } from './parse';
export interface InsiderSummary {
  windowDays: number; openMarketBuys: number; openMarketSells: number; distinctBuyers: number; distinctSellers: number;
  buyValueUsd: number; sellValueUsd: number; cluster: boolean; note: string;
}
/** Tylko kody P (zakup) i S (sprzedaż) na rynku jawnym niosą informację; przyznania (A), wykonanie opcji (M), podatek (F), darowizny (G) pomijamy. */
export function summarizeInsiders(tx: InsiderTx[], now: number, windowDays = 90): InsiderSummary {
  const from = now - windowDays * 86400_000;
  const w = tx.filter((t) => Date.parse(t.date) >= from && (t.code === 'P' || t.code === 'S'));
  const buys = w.filter((t) => t.code === 'P'), sells = w.filter((t) => t.code === 'S');
  const val = (a: InsiderTx[]) => a.reduce((s, t) => s + (t.price ? t.price * t.shares : 0), 0);
  const db = new Set(buys.map((t) => t.owner)).size, ds = new Set(sells.map((t) => t.owner)).size;
  const cluster = db >= 3;
  return {
    windowDays, openMarketBuys: buys.length, openMarketSells: sells.length, distinctBuyers: db, distinctSellers: ds, buyValueUsd: val(buys), sellValueUsd: val(sells), cluster,
    note: cluster ? 'Zakupy kilku różnych insiderów w krótkim czasie (klaster) — historycznie ciekawszy sygnał niż pojedyncza transakcja, ale to nadal tylko hipoteza.' : 'Sprzedaże insiderów bywają planowane (podatki, dywersyfikacja, plany 10b5-1) i same w sobie rzadko coś znaczą; zakupy na rynku jawnym są rzadsze i bardziej informacyjne.',
  };
}

// ---------- Streszczenie regułowe (bez AI): zawsze dostępne, wyłącznie fakty wyliczone z raportu ----------
export function digest(changes: PositionChange[], stats: PortfolioStats, hasPrev: boolean): string[] {
  const nm = (c: PositionChange) => `${c.issuer} (${c.weightNowPct.toFixed(1)}%)`;
  const by = (k: ChangeKind) => changes.filter((c) => c.kind === k);
  const out: string[] = [];
  out.push(`Portfel 13F ma ${stats.positions} pozycji; 10 największych to ${stats.top10Pct.toFixed(0)}% wartości, największa ${stats.top1Pct.toFixed(0)}%${stats.top5Pct >= 70 ? ' — portfel bardzo skoncentrowany' : stats.top10Pct < 30 ? ' — portfel szeroko rozproszony' : ''}.`);
  if (!hasPrev) return out.concat('Brak poprzedniego raportu — nie można pokazać zmian.');
  const n = by('nowa').sort((a, b) => b.weightNowPct - a.weightNowPct).slice(0, 3);
  const up = by('zwiększona').sort((a, b) => b.weightNowPct - a.weightNowPct).slice(0, 3);
  const dn = by('zmniejszona').sort((a, b) => b.weightPrevPct - a.weightPrevPct).slice(0, 3);
  const cl = by('zlikwidowana').sort((a, b) => b.weightPrevPct - a.weightPrevPct).slice(0, 3);
  if (n.length) out.push(`Największe nowe pozycje: ${n.map(nm).join(', ')}.`);
  if (up.length) out.push(`Zwiększone największe pozycje: ${up.map((c) => `${nm(c)} ${c.sharesChangePct! > 0 ? '+' : ''}${c.sharesChangePct!.toFixed(0)}% akcji`).join(', ')}.`);
  if (dn.length) out.push(`Zmniejszone: ${dn.map((c) => `${c.issuer} ${c.sharesChangePct!.toFixed(0)}% akcji`).join(', ')}.`);
  if (cl.length) out.push(`Całkowicie sprzedane: ${cl.map((c) => `${c.issuer} (było ${c.weightPrevPct.toFixed(1)}%)`).join(', ')}.`);
  if (!n.length && !up.length && !dn.length && !cl.length) out.push('Brak istotnych zmian ilości akcji względem poprzedniego kwartału.');
  out.push('To opis zmian, nie ocena: nie wiemy po jakich cenach fundusz kupował ani czy pozycja jest zabezpieczona.');
  return out;
}
