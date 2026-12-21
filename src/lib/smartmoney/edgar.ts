// Klient SEC EDGAR (publiczne API, bez klucza; wymagany identyfikujący User-Agent, limit ~10 zapytań/s).
// Uwaga: ten adapter NIE był uruchamiany na żywym EDGAR w środowisku budowy (brak sieci); parsery są testowane na przykładach.
import type { AppConfig } from '../config';
import { ProviderError, TtlCache, fetchJson, fetchText } from '../http';
import { sharedGet, sharedSet } from '../sharedCache';
import { nozero, pad10 } from './funds';
import { aggregate, parseForm4, parseInfoTable, valueMultiplier, type Holding, type InsiderTx } from './parse';

const cache = new TtlCache(300);
const H = (cfg: AppConfig) => ({ 'User-Agent': cfg.secUserAgent, Accept: 'application/json, text/xml, */*' });
const P = 'sec-edgar';

interface Recent { accessionNumber: string[]; form: string[]; filingDate: string[]; reportDate: string[]; primaryDocument: string[] }
export interface Submissions { cik: string; name: string; filings: { recent: Recent } }

export const accNoDash = (a: string) => a.replace(/-/g, '');

export async function submissions(cik: string, cfg: AppConfig): Promise<Submissions> {
  return cache.get(`sub:${cik}`, 3600_000, () => fetchJson<Submissions>(`https://data.sec.gov/submissions/CIK${pad10(cik)}.json`, { provider: P, headers: H(cfg), timeoutMs: 12000 }));
}

export interface FilingRef { accession: string; filingDate: string; reportDate: string; primaryDocument: string }
export function pickFilings(s: Submissions, form: string, max: number): FilingRef[] {
  const r = s.filings?.recent;
  if (!r || !Array.isArray(r.form)) throw new ProviderError('Niepoprawna odpowiedź SEC (brak listy zgłoszeń).', P, 'bad_response');
  const out: FilingRef[] = [];
  for (let i = 0; i < r.form.length && out.length < max; i++) if (r.form[i] === form) out.push({ accession: r.accessionNumber[i], filingDate: r.filingDate[i], reportDate: r.reportDate?.[i] ?? '', primaryDocument: r.primaryDocument?.[i] ?? '' });
  return out;
}

/** Plik tabeli informacyjnej 13F to XML inny niż primary_doc.xml — wybieramy największy. */
export function pickInfoTableFile(index: any): string | null {
  const items: { name: string; size?: string | number }[] = index?.directory?.item ?? [];
  const xml = items.filter((x) => /\.xml$/i.test(x.name) && !/primary_doc/i.test(x.name));
  if (!xml.length) return null;
  xml.sort((a, b) => Number(b.size ?? 0) - Number(a.size ?? 0));
  return xml[0].name;
}

export async function loadHoldings(cik: string, f: FilingRef, cfg: AppConfig): Promise<Holding[]> {
  const key = `13f:${cik}:${f.accession}`;
  const hit = await sharedGet<Holding[]>(key);
  if (hit) return hit;
  const base = `https://www.sec.gov/Archives/edgar/data/${nozero(cik)}/${accNoDash(f.accession)}`;
  const index = await fetchJson<any>(`${base}/index.json`, { provider: P, headers: H(cfg), timeoutMs: 12000 });
  const file = pickInfoTableFile(index);
  if (!file) throw new ProviderError('W zgłoszeniu 13F nie znaleziono pliku z tabelą pozycji.', P, 'not_found');
  const xml = await fetchText(`${base}/${file}`, { provider: P, headers: H(cfg), timeoutMs: 20000 });
  const rows = aggregate(parseInfoTable(xml), valueMultiplier(f.reportDate));
  if (!rows.length) throw new ProviderError('Nie udało się odczytać pozycji z raportu 13F (nieznany format).', P, 'bad_response');
  await sharedSet(key, rows, 90 * 86400); // raport się nie zmienia — długi cache
  return rows;
}

let tickerMap: Promise<Map<string, { cik: string; title: string }>> | undefined;
export function loadTickers(cfg: AppConfig) {
  return (tickerMap ??= fetchJson<Record<string, { cik_str: number; ticker: string; title: string }>>('https://www.sec.gov/files/company_tickers.json', { provider: P, headers: H(cfg), timeoutMs: 15000 })
    .then((j) => new Map(Object.values(j).map((x) => [x.ticker.toUpperCase(), { cik: String(x.cik_str), title: x.title }])))
    .catch((e) => { tickerMap = undefined; throw e; }));
}

export async function loadInsiders(ticker: string, cfg: AppConfig, max = 12): Promise<{ tx: InsiderTx[]; issuer: string; filings: number }> {
  const t = (await loadTickers(cfg)).get(ticker.toUpperCase());
  if (!t) throw new ProviderError(`Nie znaleziono ${ticker} w rejestrze spółek SEC (tylko spółki amerykańskie).`, P, 'not_found');
  const s = await submissions(t.cik, cfg);
  const filings = pickFilings(s, '4', max);
  const tx: InsiderTx[] = [];
  const base = `https://www.sec.gov/Archives/edgar/data/${nozero(t.cik)}`;
  for (let i = 0; i < filings.length; i += 4) {
    const batch = await Promise.all(filings.slice(i, i + 4).map(async (f) => {
      const file = f.primaryDocument.split('/').pop() ?? '';
      if (!/\.xml$/i.test(file)) return [];
      const key = `f4:${f.accession}`;
      let rows = await sharedGet<InsiderTx[]>(key);
      if (!rows) { rows = parseForm4(await fetchText(`${base}/${accNoDash(f.accession)}/${file}`, { provider: P, headers: H(cfg), timeoutMs: 10000 })); await sharedSet(key, rows, 90 * 86400); }
      return rows;
    }).map((p) => p.catch(() => [] as InsiderTx[])));
    for (const b of batch) tx.push(...b);
  }
  return { tx: tx.sort((a, b) => b.date.localeCompare(a.date)), issuer: t.title, filings: filings.length };
}

/** Normalizacja nazwy emitenta do dopasowania 13F → ticker. Dopasowanie po nazwie jest heurystyczne i tak jest oznaczane. */
export const normName = (s: string) => s.toLowerCase().replace(/[.,'’]/g, ' ').replace(/\b(inc|corp|corporation|co|company|ltd|plc|holdings?|group|class [a-z]|cl [a-z]|com|common stock|new|the|sa|nv|ag|lp)\b/g, ' ').replace(/[^a-z0-9]+/g, ' ').trim();
export async function tickerByName(cfg: AppConfig): Promise<Map<string, string>> {
  const m = new Map<string, string>();
  for (const [tk, v] of await loadTickers(cfg)) { const k = normName(v.title); if (k && !m.has(k)) m.set(k, tk); }
  return m;
}
