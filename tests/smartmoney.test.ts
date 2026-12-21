import test from 'node:test';
import assert from 'node:assert/strict';
import { aggregate, parseForm4, parseInfoTable, valueMultiplier } from '../src/lib/smartmoney/parse';
import { comparePortfolios, consensus, portfolioStats, summarizeInsiders, turnoverPct } from '../src/lib/smartmoney/compare';
import { pickFilings, pickInfoTableFile, normName } from '../src/lib/smartmoney/edgar';
import { investScore, momentumComponent, riskComponent, smartMoneyComponent, trendComponent, fundamentalsMissing } from '../src/lib/score';
import { analyze } from '../src/lib/indicators';

const row = (n: string, c: string, v: number, s: number, extra = '') => `<infoTable><nameOfIssuer>${n}</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>${c}</cusip><value>${v}</value><shrsOrPrnAmt><sshPrnamt>${s}</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt>${extra}</infoTable>`;
const xmlNow = `<?xml version="1.0"?><informationTable xmlns="http://www.sec.gov/edgar/document/thirteenf/informationtable">${row('APPLE INC', '037833100', 600, 100)}${row('NVIDIA CORP', '67066G104', 300, 50)}${row('COCA COLA CO', '191216100', 100, 400)}${row('APPLE INC', '037833100', 100, 20)}</informationTable>`;
const xmlPrev = `<ns1:informationTable xmlns:ns1="x">${['<ns1:infoTable><ns1:nameOfIssuer>APPLE INC</ns1:nameOfIssuer><ns1:titleOfClass>COM</ns1:titleOfClass><ns1:cusip>037833100</ns1:cusip><ns1:value>500</ns1:value><ns1:shrsOrPrnAmt><ns1:sshPrnamt>120</ns1:sshPrnamt><ns1:sshPrnamtType>SH</ns1:sshPrnamtType></ns1:shrsOrPrnAmt></ns1:infoTable>', row('COCA COLA CO', '191216100', 200, 800), row('OLD CO', '000000AA1', 200, 10)].join('')}</ns1:informationTable>`;

test('parseInfoTable: z przestrzenią nazw i bez, pomija wiersze niepełne', () => {
  assert.equal(parseInfoTable(xmlNow).length, 4);
  assert.equal(parseInfoTable(xmlPrev).length, 3);
  assert.equal(parseInfoTable('<infoTable><nameOfIssuer>X</nameOfIssuer><cusip>BAD</cusip></infoTable>').length, 0);
  assert.equal(parseInfoTable('nie xml').length, 0);
});

test('aggregate łączy te same CUSIP-y; wartość wg mnożnika okresu', () => {
  const a = aggregate(parseInfoTable(xmlNow));
  const apple = a.find((x) => x.cusip === '037833100')!;
  assert.equal(apple.shares, 120); assert.equal(apple.valueUsd, 700);
  assert.equal(aggregate(parseInfoTable(xmlNow), valueMultiplier('2022-09-30'))[0].valueUsd, 700_000);
  assert.equal(valueMultiplier('2023-03-31'), 1);
});

test('comparePortfolios: nowa / zwiększona / zmniejszona / zlikwidowana + wagi', () => {
  const now = aggregate(parseInfoTable(xmlNow)), prev = aggregate(parseInfoTable(xmlPrev));
  const ch = comparePortfolios(now, prev);
  const k = (c: string) => ch.find((x) => x.cusip === c)!;
  assert.equal(k('037833100').kind, 'bez zmian'); // 120 → 120
  assert.equal(k('67066G104').kind, 'nowa');
  assert.equal(k('191216100').kind, 'zmniejszona');
  assert.equal(k('191216100').sharesChangePct, -50);
  assert.equal(k('000000AA1').kind, 'zlikwidowana');
  assert.ok(Math.abs(ch.filter((c) => c.kind !== 'zlikwidowana').reduce((s, c) => s + c.weightNowPct, 0) - 100) < 1e-9);
  assert.ok(turnoverPct(ch) > 0 && turnoverPct(ch) <= 100);
});

test('portfolioStats: koncentracja', () => {
  const s = portfolioStats(aggregate(parseInfoTable(xmlNow)));
  assert.equal(s.positions, 3); assert.equal(s.totalUsd, 1100);
  assert.ok(Math.abs(s.top1Pct - (700 / 1100) * 100) < 1e-9); assert.ok(s.hhi > 0 && s.hhi <= 10000);
});

test('consensus: liczy fundusze trzymające/zwiększające; „zlikwidowana” nie liczy się jako trzymanie', () => {
  const ch = comparePortfolios(aggregate(parseInfoTable(xmlNow)), aggregate(parseInfoTable(xmlPrev)));
  const rows = consensus([{ id: 'a', name: 'A', reportDate: '', changes: ch }, { id: 'b', name: 'B', reportDate: '', changes: ch.filter((c) => c.cusip !== '000000AA1') }]);
  const nv = rows.find((r) => r.cusip === '67066G104')!;
  assert.equal(nv.funds, 2); assert.equal(nv.opened, 2);
  const old = rows.find((r) => r.cusip === '000000AA1')!;
  assert.equal(old.funds, 0); assert.equal(old.closed, 1);
});

const f4 = (code: string, ad: string, who: string, date: string, shares: number, price: string) => `<ownershipDocument><issuer><issuerName>ACME</issuerName><issuerTradingSymbol>acme</issuerTradingSymbol></issuer><reportingOwner><reportingOwnerId><rptOwnerName>${who}</rptOwnerName></reportingOwnerId><reportingOwnerRelationship><isDirector>1</isDirector><isOfficer>true</isOfficer><officerTitle>CEO</officerTitle></reportingOwnerRelationship></reportingOwner><nonDerivativeTable><nonDerivativeTransaction><transactionDate><value>${date}</value></transactionDate><transactionCoding><transactionCode>${code}</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>${shares}</value></transactionShares><transactionPricePerShare><value>${price}</value></transactionPricePerShare><transactionAcquiredDisposedCode><value>${ad}</value></transactionAcquiredDisposedCode></transactionAmounts></nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>`;

test('parseForm4 i summarizeInsiders: klaster zakupów; przyznania pomijane', () => {
  const t = parseForm4(f4('P', 'A', 'Jan', '2026-12-01', 1000, '12.5'));
  assert.equal(t.length, 1); assert.equal(t[0].ticker, 'ACME'); assert.equal(t[0].role, 'Dyrektor, CEO'); assert.equal(t[0].price, 12.5); assert.equal(t[0].acquired, true);
  const all = [...parseForm4(f4('P', 'A', 'A', '2026-12-01', 100, '10')), ...parseForm4(f4('P', 'A', 'B', '2026-12-02', 100, '10')), ...parseForm4(f4('P', 'A', 'C', '2026-12-03', 100, '10')), ...parseForm4(f4('A', 'A', 'D', '2026-12-03', 5000, '0')), ...parseForm4(f4('S', 'D', 'E', '2025-01-01', 100, '10'))];
  const s = summarizeInsiders(all, Date.parse('2026-12-20'));
  assert.equal(s.distinctBuyers, 3); assert.equal(s.cluster, true); assert.equal(s.openMarketSells, 0); assert.equal(s.buyValueUsd, 3000);
  assert.deepEqual(parseForm4('<x/>'), []);
});

test('pickFilings / pickInfoTableFile / normName', () => {
  const sub: any = { filings: { recent: { form: ['8-K', '13F-HR', '13F-HR/A', '13F-HR'], accessionNumber: ['a', 'b', 'c', 'd'], filingDate: ['1', '2', '3', '4'], reportDate: ['', 'r2', 'r3', 'r4'], primaryDocument: ['', 'p', 'p', 'p'] } } };
  assert.deepEqual(pickFilings(sub, '13F-HR', 5).map((f) => f.accession), ['b', 'd']);
  assert.throws(() => pickFilings({ filings: {} } as any, '13F-HR', 1));
  assert.equal(pickInfoTableFile({ directory: { item: [{ name: 'primary_doc.xml', size: '9000' }, { name: 'infotable.xml', size: '500' }, { name: 'x.txt' }, { name: 'other.xml', size: '100' }] } }), 'infotable.xml');
  assert.equal(pickInfoTableFile({ directory: { item: [] } }), null);
  assert.equal(normName('NVIDIA CORP'), normName('NVIDIA Corporation'));
});

// --- Invest Score: brak danych nigdy nie daje punktów ---
const candles = (n: number, f: (i: number) => number) => Array.from({ length: n }, (_, i) => { const c = f(i); return { t: i * 86400000, o: c, h: c * 1.01, l: c * 0.99, c, v: 1000 }; });
test('Invest Score: pokrycie, brak danych wyłączony, <50% → brak wyniku', () => {
  const pack = analyze(candles(260, (i) => 100 + i * 0.3 + Math.sin(i / 5)), { periodsPerYear: 252 });
  const comps = [trendComponent(pack), momentumComponent(pack), riskComponent(pack), smartMoneyComponent(null, null), fundamentalsMissing()];
  const sc = investScore(comps);
  assert.equal(comps[3].score, null); assert.equal(comps[4].score, null);
  assert.equal(sc.coverage, 60); assert.ok(sc.score !== null && sc.score >= 0 && sc.score <= 100);
  assert.ok(sc.caveats.some((c) => c.includes('Bez danych')));
  const few = investScore([{ ...comps[0] }, { ...comps[1], score: null, missing: 'x' }, { ...comps[2], score: null, missing: 'x' }, comps[3], comps[4]]);
  assert.equal(few.score, null);
  const up = investScore([trendComponent(analyze(candles(260, (i) => 100 + i), { periodsPerYear: 252 })), momentumComponent(pack), riskComponent(pack), smartMoneyComponent(null, null), fundamentalsMissing()]).score!;
  const dn = investScore([trendComponent(analyze(candles(260, (i) => 400 - i), { periodsPerYear: 252 })), momentumComponent(analyze(candles(260, (i) => 400 - i), { periodsPerYear: 252 })), riskComponent(pack), smartMoneyComponent(null, null), fundamentalsMissing()]).score!;
  assert.ok(up > dn, `wzrost ${up} > spadek ${dn}`);
});

test('smartMoneyComponent: klaster podnosi wynik, sama sprzedaż nie robi z niej minusa większego niż -5', () => {
  const base = { windowDays: 90, openMarketBuys: 0, openMarketSells: 0, distinctBuyers: 0, distinctSellers: 0, buyValueUsd: 0, sellValueUsd: 0, cluster: false, note: '' };
  assert.equal(smartMoneyComponent({ ...base, cluster: true, distinctBuyers: 3, openMarketBuys: 3 }, null).score, 75);
  assert.equal(smartMoneyComponent({ ...base, openMarketSells: 4, distinctSellers: 4 }, null).score, 45);
  assert.equal(smartMoneyComponent(base, null).score, 50);
});
