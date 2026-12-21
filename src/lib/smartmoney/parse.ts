// Parsery XML z SEC EDGAR: tabela informacyjna 13F-HR oraz Form 4. Czyste funkcje (bez sieci) — testowane na przykładach.
// XML z EDGAR bywa z przestrzenią nazw (ns1:, n1:) lub bez — dopasowanie jest odporne na prefiks.

export interface Holding {
  cusip: string;
  issuer: string;
  titleOfClass: string;
  /** Wartość w USD (od 2023 r. raporty podają pełne dolary; wcześniej tysiące — patrz normalizeValueUnit). */
  valueUsd: number;
  shares: number;
  /** SH = akcje, PRN = obligacje; putCall dla opcji. */
  type: 'SH' | 'PRN';
  putCall: 'Put' | 'Call' | null;
}

const decode = (s: string) => s.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#39;/g, "'").trim();

/** Pierwsza wartość tekstowa tagu (z dowolnym prefiksem przestrzeni nazw) wewnątrz bloku. */
export function tag(block: string, name: string): string | null {
  const m = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'i').exec(block);
  return m ? decode(m[1].replace(/<[^>]+>/g, '')) : null;
}
export function blocks(xml: string, name: string): string[] {
  const out: string[] = [];
  const re = new RegExp(`<(?:[\\w-]+:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)</(?:[\\w-]+:)?${name}>`, 'gi');
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) out.push(m[1]);
  return out;
}
const toNum = (s: string | null): number => {
  if (!s) return NaN;
  const n = Number(s.replace(/[,\s$]/g, ''));
  return Number.isFinite(n) ? n : NaN;
};

export function parseInfoTable(xml: string): Holding[] {
  const out: Holding[] = [];
  for (const b of blocks(xml, 'infoTable')) {
    const cusip = (tag(b, 'cusip') ?? '').toUpperCase();
    const value = toNum(tag(b, 'value'));
    const shares = toNum(tag(b, 'sshPrnamt'));
    if (!/^[0-9A-Z]{8,9}$/.test(cusip) || !Number.isFinite(value) || !Number.isFinite(shares)) continue; // wiersz niepełny — pomijamy, nie zgadujemy
    const pc = (tag(b, 'putCall') ?? '').toLowerCase();
    out.push({
      cusip, issuer: tag(b, 'nameOfIssuer') ?? '?', titleOfClass: tag(b, 'titleOfClass') ?? '', valueUsd: value, shares,
      type: (tag(b, 'sshPrnamtType') ?? 'SH').toUpperCase() === 'PRN' ? 'PRN' : 'SH',
      putCall: pc === 'put' ? 'Put' : pc === 'call' ? 'Call' : null,
    });
  }
  return out;
}

/**
 * Do 2022 r. wartość w raportach 13F była podawana w TYSIĄCACH USD, od raportów za 2023 r. w pełnych dolarach.
 * Rozstrzygamy po dacie okresu raportu (reportDate), a nie zgadujemy z danych.
 */
export const valueMultiplier = (reportDate: string): number => (reportDate < '2023-01-01' ? 1000 : 1);

/** Łączy wiele wierszy tej samej pozycji (ten sam CUSIP + typ + put/call) — fundusze raportują je per zarządzający. */
export function aggregate(h: Holding[], mult = 1): Holding[] {
  const m = new Map<string, Holding>();
  for (const x of h) {
    const k = `${x.cusip}|${x.type}|${x.putCall ?? ''}`;
    const cur = m.get(k);
    if (cur) { cur.valueUsd += x.valueUsd * mult; cur.shares += x.shares; } else m.set(k, { ...x, valueUsd: x.valueUsd * mult });
  }
  return [...m.values()].sort((a, b) => b.valueUsd - a.valueUsd);
}

// ---------- Form 4 ----------
export interface InsiderTx {
  owner: string;
  role: string;
  issuer: string;
  ticker: string;
  date: string; // YYYY-MM-DD
  /** P = zakup na rynku, S = sprzedaż na rynku, A = przyznanie, M = wykonanie opcji, F = podatek, G = darowizna itd. */
  code: string;
  acquired: boolean; // A (nabycie) / D (zbycie)
  shares: number;
  price: number | null;
  planned10b51: boolean;
}

export function parseForm4(xml: string): InsiderTx[] {
  const issuer = tag(xml, 'issuerName') ?? '?';
  const ticker = (tag(xml, 'issuerTradingSymbol') ?? '').toUpperCase();
  const ownerBlock = blocks(xml, 'reportingOwner')[0] ?? '';
  const owner = tag(ownerBlock, 'rptOwnerName') ?? '?';
  const rel = blocks(ownerBlock, 'reportingOwnerRelationship')[0] ?? '';
  const roles: string[] = [];
  if (/true|1/i.test(tag(rel, 'isDirector') ?? '')) roles.push('Dyrektor');
  if (/true|1/i.test(tag(rel, 'isOfficer') ?? '')) roles.push(tag(rel, 'officerTitle') ?? 'Członek zarządu');
  if (/true|1/i.test(tag(rel, 'isTenPercentOwner') ?? '')) roles.push('Właściciel >10%');
  const planned = /10b5-1/i.test(xml);
  const out: InsiderTx[] = [];
  for (const b of blocks(xml, 'nonDerivativeTransaction')) {
    const shares = toNum(tag(blocks(b, 'transactionShares')[0] ?? '', 'value'));
    const priceRaw = tag(blocks(b, 'transactionPricePerShare')[0] ?? '', 'value');
    const date = (tag(blocks(b, 'transactionDate')[0] ?? '', 'value') ?? '').slice(0, 10);
    const code = (tag(b, 'transactionCode') ?? '').toUpperCase();
    const ad = (tag(blocks(b, 'transactionAcquiredDisposedCode')[0] ?? '', 'value') ?? '').toUpperCase();
    if (!Number.isFinite(shares) || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !code) continue;
    const price = priceRaw ? toNum(priceRaw) : NaN;
    out.push({ owner, role: roles.join(', ') || 'brak danych', issuer, ticker, date, code, acquired: ad === 'A', shares, price: Number.isFinite(price) ? price : null, planned10b51: planned });
  }
  return out;
}
