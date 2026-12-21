// Agregacja wiadomości: parsowanie RSS/Atom, deduplikacja i grupowanie, klasyfikacja regułowa, reakcja rynku.
// Zasada: FAKT (źródło, tytuł, czas publikacji, czas wykrycia) oddzielony od INTERPRETACJI (pole `interpretation`).
// Klasyfikacja regułowa NIE zgaduje kierunku wpływu (direction = 'unknown'), a niepewność jest zawsze 'wysoka'.
import { CATALOG } from './catalog';
import type { AppConfig } from './config';
import { ProviderError, fetchText, redact } from './http';
import type { Candle, DataMode, NewsItem } from './types';

export interface RawItem { title: string; summary?: string; url?: string; source: string; publishedAt: number }

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(parseInt(d, 10)))
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim();

const tag = (block: string, name: string): string | undefined => {
  const m = block.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'));
  return m ? decode(m[1]) : undefined;
};

export function parseFeed(xml: string, source: string): RawItem[] {
  const blocks = [...xml.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
  const out: RawItem[] = [];
  for (const b of blocks) {
    const title = tag(b, 'title');
    if (!title) continue;
    let url = tag(b, 'link');
    if (!url || !/^https?:/.test(url)) {
      const href = b.match(/<link[^>]*\shref=["']([^"']+)["']/i);
      url = href ? href[1] : undefined;
    }
    const dateStr = tag(b, 'pubDate') ?? tag(b, 'published') ?? tag(b, 'updated') ?? tag(b, 'dc:date');
    const t = dateStr ? Date.parse(dateStr) : NaN;
    if (!Number.isFinite(t)) continue; // bez daty publikacji nie da się mierzyć opóźnienia — pomijamy
    out.push({ title, summary: tag(b, 'description') ?? tag(b, 'summary'), url, source, publishedAt: t });
  }
  return out;
}

const STOP = new Set(['the', 'a', 'an', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'at', 'by', 'with', 'is', 'are', 'as', 'its', 'from', 'says', 'said', 'w', 'i', 'na', 'z', 'do', 'o', 'po', 'dla', 'się']);
export const tokens = (t: string) => new Set(t.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, ' ').split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)));
export function jaccard(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let inter = 0;
  for (const x of a) if (b.has(x)) inter++;
  return inter / (a.size + b.size - inter);
}

export interface Group { items: RawItem[] }

/** Grupuje publikacje o tym samym wydarzeniu (ten sam URL lub podobny tytuł, Jaccard ≥ próg). Reprezentant = najwcześniejsza publikacja. */
export function groupItems(items: RawItem[], threshold = 0.6): Group[] {
  const sorted = [...items].sort((a, b) => a.publishedAt - b.publishedAt);
  const groups: { items: RawItem[]; tok: Set<string>; urls: Set<string> }[] = [];
  for (const it of sorted) {
    const tk = tokens(it.title);
    const g = groups.find((x) => (it.url && x.urls.has(it.url)) || jaccard(tk, x.tok) >= threshold);
    if (g) { g.items.push(it); if (it.url) g.urls.add(it.url); }
    else groups.push({ items: [it], tok: tk, urls: new Set(it.url ? [it.url] : []) });
  }
  return groups.map((g) => ({ items: g.items }));
}

interface Rule { re: RegExp; sectors: string[]; importance: 1 | 2 | 3 | 4 | 5; mechanism: string }
const RULES: Rule[] = [
  { re: /\b(fomc|federal reserve|fed funds|federal funds|interest rates?|rate (cut|hike|decision)|monetary policy|stopy procentowe|rada polityki pieniężnej)\b/i, sectors: ['Finanse', 'Technologia', 'Nieruchomości'], importance: 5, mechanism: 'Decyzje banku centralnego zmieniają oczekiwania co do stóp. Wyższe stopy zwykle obniżają wyceny spółek wzrostowych (wyższa stopa dyskontowa) i poprawiają marże banków; niższe działają odwrotnie. Kierunek zależy od zaskoczenia względem oczekiwań rynku.' },
  { re: /\b(ecb|european central bank|ezb|lagarde)\b/i, sectors: ['Finanse'], importance: 4, mechanism: 'Komunikaty EBC wpływają na stopy w strefie euro, kurs EUR i rentowności obligacji; banki i spółki zadłużone reagują najsilniej.' },
  { re: /\b(bank of japan|boj|yen|jpy|ueda)\b/i, sectors: ['Eksporterzy japońscy', 'Finanse'], importance: 4, mechanism: 'Polityka BoJ kształtuje kurs jena. Silniejszy jen zwykle obciąża wyniki eksporterów (niższa wartość przychodów zagranicznych po przeliczeniu), słabszy je wspiera.' },
  { re: /\b(oil|crude|opec|brent|wti|ropa)\b/i, sectors: ['Energia', 'Transport i linie lotnicze'], importance: 4, mechanism: 'Cena ropy jest kosztem dla transportu i przemysłu, a przychodem dla producentów surowca — zmiana ceny rozkłada się nierówno między sektorami.' },
  { re: /\b(semiconductors?|chips?|gpu|data cent(?:er|re)s?|artificial intelligence|\bai\b)\b/i, sectors: ['Technologia'], importance: 3, mechanism: 'Popyt na infrastrukturę AI przekłada się kolejno na zamówienia układów, pamięci, chłodzenia i energii; łańcuch dostaw reaguje z opóźnieniami i nierówno.' },
  { re: /\b(earnings|quarterly results|guidance|revenue|eps|wyniki kwartalne)\b/i, sectors: [], importance: 3, mechanism: 'Wyniki i prognozy zmieniają oczekiwania co do przyszłych zysków. Reakcja ceny zależy od różnicy względem konsensusu, a nie od samego wyniku.' },
  { re: /\b(tariffs?|sanctions?|embargo|export controls?|cła)\b/i, sectors: ['Przemysł', 'Technologia'], importance: 4, mechanism: 'Cła i ograniczenia handlu zmieniają koszty łańcuchów dostaw i dostęp do rynków; skutki są zwykle nierówne między krajami i sektorami.' },
  { re: /\b(8-k|10-k|10-q|form 4|13f|sec filing|schedule 13[dg])\b/i, sectors: [], importance: 2, mechanism: 'Dokument regulacyjny: sam fakt publikacji nie wskazuje kierunku — wymaga przeczytania treści.' },
];

const NAME_HINTS: [RegExp, string][] = CATALOG.filter((i) => i.kind === 'stock').map((i) => [new RegExp(`\\b${i.name.split(' ')[0].replace(/[()]/g, '')}\\b`, 'i'), i.id]);

export function classify(raw: RawItem, detectedAt: number, mode: DataMode, group?: Group): NewsItem {
  const text = `${raw.title} ${raw.summary ?? ''}`;
  const hits = RULES.filter((r) => r.re.test(text));
  const sectors = [...new Set(hits.flatMap((h) => h.sectors))];
  const symbols = new Set<string>();
  for (const [re, id] of NAME_HINTS) if (re.test(text)) symbols.add(id);
  for (const i of CATALOG) if (i.kind === 'stock' && new RegExp(`\\b${i.id.replace('.', '\\.')}\\b`).test(raw.title)) symbols.add(i.id);
  for (const id of symbols) {
    const sec = CATALOG.find((c) => c.id === id)?.sector;
    if (sec && !sectors.includes(sec)) sectors.push(sec);
  }
  const importance = (hits.length ? Math.max(...hits.map((h) => h.importance)) : 1) as NewsItem['interpretation']['importance'];
  const id = `${Math.abs(hashStr(raw.url ?? raw.title)).toString(36)}`;
  const others = group ? [...new Set(group.items.filter((x) => x !== raw).map((x) => x.source))] : [];
  return {
    id, title: raw.title, summary: raw.summary?.slice(0, 400), url: raw.url, source: raw.source, publishedAt: raw.publishedAt, detectedAt,
    latencySec: Math.max(0, Math.round((detectedAt - raw.publishedAt) / 1000)), mode,
    relatedSymbols: [...symbols], relatedSectors: sectors,
    interpretation: {
      by: hits.length ? 'rules' : 'none', direction: 'unknown', importance,
      uncertainty: 'wysoka',
      mechanism: hits.length ? hits.map((h) => h.mechanism).join(' ') : 'Brak dopasowanych reguł — znaczenie wiadomości nie zostało ocenione.',
    },
    groupId: id, groupSize: group ? group.items.length : 1, alsoReportedBy: others,
  };
}

function hashStr(s: string): number {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return h;
}

export function buildNews(raws: RawItem[], detectedAt: number, mode: DataMode): NewsItem[] {
  return groupItems(raws)
    .map((g) => classify(g.items[0], detectedAt, mode, g))
    .sort((a, b) => b.publishedAt - a.publishedAt);
}

/** Reakcja rynku: zmiana ceny od ostatniej świecy zamkniętej przed publikacją do ostatniej świecy. Zbieżność w czasie ≠ przyczynowość. */
export function marketReaction(publishedAt: number, candles: Candle[], symbol: string): NewsItem['marketReaction'] | undefined {
  if (candles.length < 2) return undefined;
  let idx = -1;
  for (let i = 0; i < candles.length; i++) if (candles[i].t <= publishedAt) idx = i;
  if (idx < 0 || idx >= candles.length - 1) return { symbol, note: 'Brak świec po publikacji — reakcja jeszcze niedostępna.' };
  const base = candles[idx].c;
  const last = candles[candles.length - 1].c;
  return { symbol, changePctAfter: ((last - base) / base) * 100, note: 'Zmiana od zamknięcia przed publikacją do ostatniej świecy. Zbieżność w czasie nie dowodzi, że to wiadomość spowodowała ruch.' };
}

// --- Źródła ----------------------------------------------------------------------------------------
export interface FeedDef { id: string; source: string; url: string; needsUA?: boolean; verified: boolean }
export const FEEDS: FeedDef[] = [
  { id: 'fed', source: 'Federal Reserve — komunikaty', url: 'https://www.federalreserve.gov/feeds/press_all.xml', verified: false },
  { id: 'ecb', source: 'EBC — komunikaty prasowe', url: 'https://www.ecb.europa.eu/rss/press.html', verified: false },
  { id: 'boj', source: 'Bank Japonii — nowości', url: 'https://www.boj.or.jp/en/rss/whatsnew.xml', verified: false },
  { id: 'sec8k', source: 'SEC EDGAR — bieżące raporty 8-K', url: 'https://www.sec.gov/cgi-bin/browse-edgar?action=getcurrent&type=8-K&count=40&output=atom', needsUA: true, verified: false },
  { id: 'nbp', source: 'NBP — aktualności', url: 'https://nbp.pl/feed/', verified: false },
  { id: 'eia', source: 'EIA — rynek energii', url: 'https://www.eia.gov/rss/todayinenergy.xml', verified: false },
  { id: 'marketwatch', source: 'MarketWatch — najważniejsze', url: 'https://feeds.content.dowjones.io/public/rss/mw_topstories', verified: false },
  { id: 'cnbc', source: 'CNBC — najważniejsze', url: 'https://www.cnbc.com/id/100003114/device/rss/rss.html', verified: false },
  { id: 'bankier', source: 'Bankier.pl — wiadomości', url: 'https://www.bankier.pl/rss/wiadomosci.xml', verified: false },
];

export interface FeedStatus { id: string; source: string; ok: boolean; items: number; error?: string; ms: number; verifiedLive: boolean }

export async function fetchFeeds(cfg: AppConfig, now = Date.now()): Promise<{ raws: RawItem[]; status: FeedStatus[] }> {
  const results = await Promise.all(
    FEEDS.map(async (f): Promise<{ raws: RawItem[]; status: FeedStatus }> => {
      const t0 = Date.now();
      try {
        const xml = await fetchText(f.url, { provider: f.id, headers: f.needsUA ? { 'User-Agent': cfg.secUserAgent } : { 'User-Agent': 'InvestLab/0.1' } });
        const raws = parseFeed(xml, f.source).filter((r) => r.publishedAt <= now + 3600_000);
        return { raws, status: { id: f.id, source: f.source, ok: true, items: raws.length, ms: Date.now() - t0, verifiedLive: f.verified } };
      } catch (e) {
        const msg = e instanceof ProviderError ? e.message : redact(e instanceof Error ? e.message : String(e));
        return { raws: [], status: { id: f.id, source: f.source, ok: false, items: 0, error: msg, ms: Date.now() - t0, verifiedLive: f.verified } };
      }
    }),
  );
  return { raws: results.flatMap((r) => r.raws), status: results.map((r) => r.status) };
}

/** Wiadomości DEMO — jawnie syntetyczne placeholdery (bez prawdziwych źródeł i linków). */
export function demoNews(now = Date.now()): NewsItem[] {
  const mins = (m: number) => now - m * 60_000;
  const raws: RawItem[] = [
    { title: '[DEMO] Przykładowy komunikat banku centralnego o stopach procentowych', source: 'Invest Lab DEMO', publishedAt: mins(35) },
    { title: '[DEMO] Przykładowa publikacja wyników kwartalnych spółki technologicznej (earnings, guidance)', source: 'Invest Lab DEMO', publishedAt: mins(90) },
    { title: '[DEMO] Przykładowa informacja o cenie ropy (OPEC, crude)', source: 'Invest Lab DEMO', publishedAt: mins(150) },
    { title: '[DEMO] Przykładowa informacja o popycie na układy scalone i centra danych AI', source: 'Invest Lab DEMO', publishedAt: mins(240) },
    { title: '[DEMO] Przykładowa decyzja Banku Japonii a kurs jena', source: 'Invest Lab DEMO', publishedAt: mins(420) },
  ];
  return buildNews(raws, now, 'demo');
}
