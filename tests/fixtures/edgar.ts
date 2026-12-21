// Atrapa SEC EDGAR do testów i lokalnych przeglądów UI. Dane są WYMYŚLONE (nie pochodzą z SEC); format odtwarza strukturę EDGAR.
const row = (n: string, c: string, v: number, s: number, extra = '') => `<infoTable><nameOfIssuer>${n}</nameOfIssuer><titleOfClass>COM</titleOfClass><cusip>${c}</cusip><value>${v}</value><shrsOrPrnAmt><sshPrnamt>${s}</sshPrnamt><sshPrnamtType>SH</sshPrnamtType></shrsOrPrnAmt>${extra}</infoTable>`;
const table = (rows: string[]) => `<?xml version="1.0"?><informationTable xmlns="http://www.sec.gov/edgar/document/thirteenf/informationtable">${rows.join('')}</informationTable>`;
const NOW = table([row('APPLE INC', '037833100', 600_000_000, 1_000_000), row('NVIDIA CORP', '67066G104', 300_000_000, 500_000), row('COCA COLA CO', '191216100', 100_000_000, 400_000), row('TESTOWA SPOLKA INC', '111111AA1', 50_000_000, 10_000, '<putCall>Call</putCall>')]);
const PREV = table([row('APPLE INC', '037833100', 500_000_000, 1_200_000), row('COCA COLA CO', '191216100', 200_000_000, 800_000), row('STARA SPOLKA CORP', '222222BB2', 200_000_000, 100_000)]);
const f4 = (code: string, who: string, date: string) => `<ownershipDocument><issuer><issuerName>NVIDIA CORP</issuerName><issuerTradingSymbol>NVDA</issuerTradingSymbol></issuer><reportingOwner><reportingOwnerId><rptOwnerName>${who}</rptOwnerName></reportingOwnerId><reportingOwnerRelationship><isOfficer>1</isOfficer><officerTitle>CFO</officerTitle></reportingOwnerRelationship></reportingOwner><nonDerivativeTable><nonDerivativeTransaction><transactionDate><value>${date}</value></transactionDate><transactionCoding><transactionCode>${code}</transactionCode></transactionCoding><transactionAmounts><transactionShares><value>1000</value></transactionShares><transactionPricePerShare><value>120.5</value></transactionPricePerShare><transactionAcquiredDisposedCode><value>${code === 'P' ? 'A' : 'D'}</value></transactionAcquiredDisposedCode></transactionAmounts></nonDerivativeTransaction></nonDerivativeTable></ownershipDocument>`;

const recent = (forms: string[], dates: string[], reports: string[], docs: string[]) => ({ accessionNumber: forms.map((_, i) => `0000000000-26-00000${i}`), form: forms, filingDate: dates, reportDate: reports, primaryDocument: docs });
export const calls: string[] = [];

export function fakeEdgar(real: typeof fetch): typeof fetch {
  return (async (input: any, init?: any) => {
    const url = String(input?.url ?? input);
    if (!/sec\.gov/.test(url)) return real(input, init);
    calls.push(url);
    const json = (o: unknown) => new Response(JSON.stringify(o), { status: 200, headers: { 'content-type': 'application/json' } });
    const text = (t: string) => new Response(t, { status: 200 });
    if (url.includes('/submissions/CIK0001067983.json')) return json({ cik: '1067983', name: 'BERKSHIRE HATHAWAY INC', filings: { recent: recent(['8-K', '13F-HR', '13F-HR'], ['2026-11-20', '2026-11-16', '2026-08-14'], ['', '2026-09-30', '2026-06-30'], ['', 'x.xml', 'x.xml']) } });
    if (url.includes('/submissions/CIK0000000001.json')) return json({ cik: '1', name: 'COS INNEGO', filings: { recent: recent(['10-K'], ['2026-01-01'], [''], ['']) } });
    if (url.includes('/submissions/CIK0001045810.json')) return json({ cik: '1045810', name: 'NVIDIA CORP', filings: { recent: recent(['4', '4', '4', '4', '10-Q'], ['2026-12-05', '2026-12-04', '2026-12-03', '2026-12-02', '2026-11-20'], ['', '', '', '', ''], ['xslF345X05/a.xml', 'xslF345X05/b.xml', 'xslF345X05/c.xml', 'xslF345X05/d.xml', 'q.htm']) } });
    if (url.includes('company_tickers.json')) return json({ 0: { cik_str: 1045810, ticker: 'NVDA', title: 'NVIDIA CORP' }, 1: { cik_str: 320193, ticker: 'AAPL', title: 'Apple Inc.' } });
    if (/\/1067983\/000000000026000001\/index\.json/.test(url) || /\/1067983\/000000000026000002\/index\.json/.test(url)) return json({ directory: { item: [{ name: 'primary_doc.xml', size: '4000' }, { name: 'infotable.xml', size: '90000' }] } });
    if (/\/1067983\/000000000026000001\/infotable\.xml/.test(url)) return text(NOW);
    if (/\/1067983\/000000000026000002\/infotable\.xml/.test(url)) return text(PREV);
    const m = /\/1045810\/00000000002600000(\d)\/([a-d])\.xml/.exec(url);
    if (m) return text(m[1] === '0' ? f4('P', 'Anna K', '2026-12-04') : m[1] === '1' ? f4('P', 'Piotr L', '2026-12-03') : m[1] === '2' ? f4('P', 'Ewa M', '2026-12-02') : f4('S', 'Jan N', '2026-12-01'));
    return new Response('not found', { status: 404 });
  }) as typeof fetch;
}
