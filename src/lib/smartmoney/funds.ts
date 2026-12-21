// Lista startowa znanych zarządzających (publiczne raporty 13F). To NIE jest ranking „najlepszych”: raport 13F nie zawiera
// wyników inwestycyjnych, więc nie da się z niego uczciwie ocenić skuteczności. Lista jest redakcyjna i edytowalna przez użytkownika.
// Numery CIK są sprawdzane w locie: aplikacja porównuje nazwę z EDGAR z oczekiwaną i pokazuje ostrzeżenie przy niezgodności.
export interface FundDef { cik: string; label: string; expect: string; style: string }

export const FUNDS: FundDef[] = [
  { cik: '1067983', label: 'Berkshire Hathaway (Buffett)', expect: 'berkshire', style: 'Długoterminowe wartościowe, skoncentrowany portfel dużych spółek.' },
  { cik: '1336528', label: 'Pershing Square (Ackman)', expect: 'pershing', style: 'Aktywistyczny, bardzo skoncentrowany (kilkanaście pozycji).' },
  { cik: '1649339', label: 'Scion Asset Mgmt (Burry)', expect: 'scion', style: 'Kontrariańskie zakłady, często opcje; mały portfel.' },
  { cik: '1536411', label: 'Duquesne Family Office (Druckenmiller)', expect: 'duquesne', style: 'Makro + akcje wzrostowe; dynamiczne zmiany pozycji.' },
  { cik: '1029160', label: 'Soros Fund Management', expect: 'soros', style: 'Makro/akcje; family office.' },
  { cik: '1656456', label: 'Appaloosa (Tepper)', expect: 'appaloosa', style: 'Event-driven/dystresowe + duże spółki.' },
  { cik: '1040273', label: 'Third Point (Loeb)', expect: 'third point', style: 'Aktywizm i event-driven.' },
  { cik: '1061768', label: 'Baupost Group (Klarman)', expect: 'baupost', style: 'Value, margines bezpieczeństwa, nietypowe okazje.' },
  { cik: '1079114', label: 'Greenlight Capital (Einhorn)', expect: 'greenlight', style: 'Value z krótkimi pozycjami (shorty nie są widoczne w 13F).' },
  { cik: '1167483', label: 'Tiger Global', expect: 'tiger global', style: 'Wzrost/technologia, duża rotacja.' },
  { cik: '1135730', label: 'Coatue Management', expect: 'coatue', style: 'Technologia i wzrost.' },
  { cik: '1103804', label: 'Viking Global', expect: 'viking', style: 'Long/short fundamentalny, wiele sektorów.' },
  { cik: '1350694', label: 'Bridgewater Associates (Dalio)', expect: 'bridgewater', style: 'Makro/systemowy; w 13F głównie ETF-y i duże spółki.' },
  { cik: '1037389', label: 'Renaissance Technologies', expect: 'renaissance', style: 'Kwantowy; tysiące pozycji, szybki obrót — 13F słabo odzwierciedla strategię.' },
  { cik: '1179392', label: 'Two Sigma Investments', expect: 'two sigma', style: 'Kwantowy; tysiące pozycji.' },
];

export const CIK_RE = /^\d{1,10}$/;
export const pad10 = (cik: string) => cik.replace(/^0+/, '').padStart(10, '0');
export const nozero = (cik: string) => cik.replace(/^0+/, '');
