// Wskaźnik ogólnego ryzyka rynkowego (0–100) — HEURYSTYKA edukacyjna, nie model predykcyjny.
// Składniki: poziom VIX, odległość S&P 500 od 60-sesyjnego maksimum, zrealizowana zmienność S&P 500.
const clamp01 = (x: number) => Math.max(0, Math.min(1, x));

export interface RiskInput { vix?: number | null; spxDrawdownPct?: number | null; spxRealizedVol?: number | null }

export function marketRiskGauge(i: RiskInput) {
  const parts: { key: string; label: string; weight: number; score: number; value: string }[] = [];
  if (i.vix != null && Number.isFinite(i.vix)) parts.push({ key: 'vix', label: 'VIX', weight: 0.45, score: clamp01((i.vix - 12) / (35 - 12)) * 100, value: i.vix.toFixed(1) });
  if (i.spxDrawdownPct != null && Number.isFinite(i.spxDrawdownPct)) parts.push({ key: 'dd', label: 'Odległość S&P 500 od maksimum (60 sesji)', weight: 0.3, score: clamp01(Math.abs(i.spxDrawdownPct) / 10) * 100, value: `${i.spxDrawdownPct.toFixed(1)}%` });
  if (i.spxRealizedVol != null && Number.isFinite(i.spxRealizedVol)) parts.push({ key: 'vol', label: 'Zmienność zrealizowana S&P 500 (20 sesji, rocznie)', weight: 0.25, score: clamp01((i.spxRealizedVol - 8) / (30 - 8)) * 100, value: `${i.spxRealizedVol.toFixed(1)}%` });
  if (parts.length === 0) return { score: null as number | null, label: 'brak danych' as const, parts, note: 'Brak danych do wyliczenia wskaźnika — to nie oznacza niskiego ryzyka.' };
  const w = parts.reduce((s, p) => s + p.weight, 0);
  const score = parts.reduce((s, p) => s + p.score * p.weight, 0) / w;
  const label = score < 25 ? ('niskie' as const) : score < 50 ? ('umiarkowane' as const) : score < 75 ? ('podwyższone' as const) : ('wysokie' as const);
  return { score, label, parts, note: parts.length < 3 ? 'Wskaźnik liczony z niepełnego zestawu składników.' : 'Heurystyka edukacyjna — nie prognozuje zachowania rynku.' };
}
