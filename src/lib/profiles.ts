// „Karta instrumentu”: skąd się wziął, po co istnieje, jak działa, co porusza ceną i jakie niesie ryzyka.
// To opis redakcyjny z wiedzy ogólnej (stan: czerwiec 2026), NIE z feedu danych i bez bieżących liczb (cen, wycen).
// Fakty historyczne weryfikuj w źródłach pierwotnych podanych przy karcie. Brak karty → opis ogólny dla rodzaju instrumentu.
import type { Instrument } from './types';

export interface Source { label: string; url: string }
export interface Profile {
  oneLiner: string; genesis: string; purpose: string; model: string;
  drivers: string[]; risks: string[]; myths?: string[]; sources?: Source[];
}
const edgar = (t: string): Source => ({ label: `Raporty ${t} w SEC EDGAR (10-K: opis działalności i ryzyka)`, url: `https://www.sec.gov/cgi-bin/browse-edgar?action=getcompany&CIK=${t}&type=10-K` });

export const PROFILES: Record<string, Profile> = {
  'BTC/USD': {
    oneLiner: 'Pierwsza kryptowaluta: cyfrowy „pieniądz” bez banku i bez emitenta, z twardo ograniczoną podażą.',
    genesis: 'Opisany 31.10.2008 w dokumencie „Bitcoin: A Peer-to-Peer Electronic Cash System” przez osobę/grupę o pseudonimie Satoshi Nakamoto, w środku kryzysu bankowego. Pierwszy blok (3.01.2009) ma zapisany nagłówek gazety o ratowaniu banków — czytany jako komentarz do systemu opartego na zaufaniu do instytucji.',
    purpose: 'Pierwotny cel: elektroniczna gotówka między dwiema stronami bez zaufanego pośrednika. Problem do rozwiązania: jak zapobiec wydaniu tej samej cyfrowej monety dwa razy (double-spending) bez centralnego rejestru. Z czasem dominującą narracją stało się „cyfrowe złoto” — magazyn wartości, a nie codzienne płatności.',
    model: 'Rozproszona księga (blockchain) utrzymywana przez górników, którzy zużywają energię (proof-of-work), by dopisywać bloki i dostają nagrodę. Łączna podaż to 21 mln monet; nagroda za blok spada o połowę mniej więcej co 4 lata (halving, ostatni w kwietniu 2024). Bitcoin nie generuje przepływów pieniężnych ani zysków — jego wartość wynika wyłącznie z tego, ile inni są gotowi zapłacić.',
    drivers: ['płynność na rynkach i realne stopy procentowe (tani pieniądz sprzyja aktywom ryzykownym)', 'napływy i odpływy z funduszy ETF na bitcoina (amerykańskie spot ETF-y od stycznia 2024)', 'apetyt na ryzyko — w kryzysach bitcoin zwykle zachowuje się jak aktywo ryzykowne, nie jak bezpieczna przystań', 'regulacje i decyzje organów nadzoru', 'dźwignia na giełdach: kaskady likwidacji przesadzają ruchy w obie strony', 'cykl halvingu (historycznie wiązany z hossami, ale to kilka obserwacji, nie prawo)'],
    risks: ['zmienność: spadki o 70–80% od szczytu zdarzały się wielokrotnie (np. 2018, 2022)', 'brak wartości „fundamentalnej”: nie da się jej wyliczyć jak dla spółki', 'ryzyko przechowywania: utrata kluczy, upadek giełdy (FTX 2022)', 'ryzyko regulacyjne i podatkowe', 'koncentracja posiadania i wpływ dużych graczy'],
    myths: ['„Ograniczona podaż = cena musi rosnąć” — podaż to tylko jedna strona; bez popytu cena spada mimo rzadkości.', '„To anonimowe” — transakcje są publiczne i śledzone, pseudonimowe, nie anonimowe.'],
    sources: [{ label: 'Oryginalny dokument Nakamoto (PDF)', url: 'https://bitcoin.org/bitcoin.pdf' }],
  },
  'ETH/USD': {
    oneLiner: 'Platforma do programów (smart kontraktów) na wspólnej blockchainowej księdze; ETH to „paliwo” do ich uruchamiania.',
    genesis: 'Pomysł Vitalika Buterina (2013), uruchomiona w lipcu 2015. Powstała jako odpowiedź na ograniczenia bitcoina: zamiast jednej funkcji (przelewy) — uniwersalny komputer, na którym każdy może publikować aplikacje.',
    purpose: 'Umożliwić zdecentralizowane finanse (DeFi), tokeny, NFT i inne aplikacje działające bez jednego operatora.',
    model: 'Użytkownicy płacą opłaty (gas) w ETH za wykonanie transakcji i kontraktów. Od 2022 r. sieć działa w modelu proof-of-stake (przejście zwane „Merge”): walidatorzy blokują ETH jako zabezpieczenie i dostają nagrody. Od sierpnia 2021 (EIP-1559) część opłat jest spalana, co przy dużym ruchu może zmniejszać podaż.',
    drivers: ['popyt na aplikacje i opłaty w sieci', 'ilość ETH zablokowanego w stakingu', 'napływy do funduszy ETF (amerykańskie spot ETF-y od 2024)', 'ruchy całego rynku krypto i bitcoina (silna korelacja)', 'konkurencja innych sieci i rozwiązań warstwy 2 (przenoszą ruch i opłaty poza główną sieć)'],
    risks: ['zmienność podobna lub większa niż bitcoin', 'ryzyko błędów w kontraktach i włamań do protokołów', 'niepewność regulacyjna (czy ETH jest papierem wartościowym)', 'konkurencja'],
    sources: [{ label: 'Whitepaper Ethereum', url: 'https://ethereum.org/en/whitepaper/' }],
  },
  'SOL/USD': {
    oneLiner: 'Szybka i tania sieć blockchain konkurująca z Ethereum o aplikacje, płatności i handel.',
    genesis: 'Zaprojektowana przez Anatolija Jakowienkę (wcześniej inżyniera Qualcomm), sieć główna ruszyła w 2020 r. Nacisk na przepustowość i niskie opłaty.',
    purpose: 'Obsłużyć aplikacje wymagające tysięcy szybkich transakcji (giełdy, płatności, gry) na jednej warstwie.',
    model: 'Opłaty transakcyjne płacone w SOL, staking dla walidatorów; mechanizm „proof of history” porządkuje transakcje w czasie. Cena zależy od aktywności w sieci i nastrojów na rynku krypto.',
    drivers: ['aktywność aplikacji i opłaty w sieci', 'ruchy całego rynku krypto', 'wiadomości o regulacjach i ewentualnych funduszach ETF', 'stabilność sieci'],
    risks: ['historia przerw w działaniu sieci', 'duża zmienność i silna zależność od bitcoina', 'koncentracja walidatorów i inwestorów', 'ryzyko regulacyjne', 'upadek FTX w 2022 pokazał zależność od jednego dużego sponsora'],
  },
  'XAU/USD': {
    oneLiner: 'Złoto: tysiącletni pieniądz i dziś głównie „ubezpieczenie” portfela przed kryzysem i spadkiem wartości walut.',
    genesis: 'Używane jako pieniądz i skarb od starożytności. Do XX w. waluty były wymienialne na złoto (standard złota); system z Bretton Woods upadł w 1971 r., gdy USA zawiesiły wymienialność dolara. Od tej pory cena złota „pływa”.',
    purpose: 'Dziś głównie magazyn wartości i zabezpieczenie na czas strachu; część popytu to biżuteria, przemysł i rezerwy banków centralnych.',
    model: 'Złoto nie wypłaca odsetek ani dywidend — w przeciwieństwie do obligacji nie daje przepływów, więc jego koszt alternatywny rośnie, gdy rosną realne stopy procentowe.',
    drivers: ['realne rentowności obligacji USA (odwrotna zależność)', 'siła dolara', 'zakupy banków centralnych', 'napięcia geopolityczne i strach na rynkach', 'oczekiwania inflacyjne'],
    risks: ['długie okresy bez wzrostu (np. 2011–2015 spadek)', 'brak przepływów pieniężnych', 'zmienność większa niż się zwykle zakłada'],
    myths: ['„Złoto zawsze rośnie w kryzysie” — w gwałtownej panice (np. marzec 2020) bywało wyprzedawane razem z resztą rynku.'],
  },
  'XAG/USD': {
    oneLiner: 'Srebro: metal szlachetny i zarazem przemysłowy — zachowuje się jak złoto z większą zmiennością.',
    genesis: 'Pieniądz i biżuteria od starożytności; wiele walut opierało się na srebrze, zanim przeszły na złoto.',
    purpose: 'Magazyn wartości (jak złoto) oraz surowiec: elektronika, panele fotowoltaiczne, medycyna.',
    model: 'Popyt jest dwoistny: inwestycyjny (podobny do złota) i przemysłowy (zależny od koniunktury). Rynek jest dużo mniejszy niż rynek złota, stąd większe wahania.',
    drivers: ['te same czynniki co dla złota', 'koniunktura przemysłowa, zwłaszcza fotowoltaika i elektronika', 'relacja złoto/srebro (ile uncji srebra kosztuje uncja złota)'],
    risks: ['zmienność zwykle wyraźnie większa niż złota', 'wrażliwość na spowolnienie gospodarcze'],
  },
  'WTI': {
    oneLiner: 'Ropa WTI: amerykański punkt odniesienia ceny ropy naftowej.',
    genesis: 'West Texas Intermediate to gatunek ropy z USA, a kontrakty terminowe na nią notowane są na giełdzie NYMEX od lat 80. Dostawa fizyczna odbywa się w Cushing w Oklahomie.',
    purpose: 'Wyznaczać cenę ropy dla producentów, rafinerii i inwestorów oraz pozwalać na zabezpieczanie ryzyka.',
    model: 'Cena wynika z równowagi podaży (OPEC+, wydobycie łupkowe w USA) i popytu (transport, przemysł, światowy wzrost gospodarczy). Dane o zapasach z USA publikowane co tydzień potrafią ruszyć ceną.',
    drivers: ['decyzje OPEC+ o limitach wydobycia', 'wzrost gospodarczy i popyt (Chiny, USA)', 'zapasy w USA', 'napięcia geopolityczne (Bliski Wschód, Rosja)', 'siła dolara'],
    risks: ['kontrakty terminowe mają daty wygaśnięcia: przedłużanie (roll) wpływa na wyniki', 'w kwietniu 2020 cena WTI na krótko spadła poniżej zera', 'silna zmienność po zdarzeniach geopolitycznych'],
    myths: ['Notowanie „ciągłe” z darmowych źródeł to sklejka kolejnych kontraktów — może zawierać skoki przy zmianie kontraktu.'],
  },
  'BRENT': {
    oneLiner: 'Ropa Brent: główny światowy punkt odniesienia ceny ropy, z Morza Północnego.',
    genesis: 'Nazwa pochodzi od pola naftowego na Morzu Północnym; kontrakty terminowe notowane są w Europie (ICE). Z czasem w koszyku gatunków wyceniających kontrakt znalazło się kilka północnomorskich ropy.',
    purpose: 'Bazowa cena, do której odnosi się znaczna część światowego handlu ropą (często podaje się ok. dwie trzecie).',
    model: 'Jak WTI, ale bardziej odzwierciedla rynek morski i światowy; różnica Brent–WTI zależy m.in. od kosztów transportu i eksportu z USA.',
    drivers: ['OPEC+ i polityka produkcyjna', 'światowy popyt', 'zakłócenia dostaw (Bliski Wschód, szlaki morskie)', 'dolar'],
    risks: ['roll kontraktów w danych ciągłych', 'wrażliwość na wydarzenia polityczne'],
  },
  'NATGAS': {
    oneLiner: 'Gaz ziemny w USA (Henry Hub): paliwo do ogrzewania i prądu, o bardzo zmiennej cenie.',
    genesis: 'Henry Hub w Luizjanie to węzeł gazociągowy, od którego pochodzi amerykański benchmark; kontrakty terminowe notuje NYMEX od 1990 r.',
    purpose: 'Wyznaczać cenę gazu w USA; od rewolucji łupkowej i eksportu LNG łączy się też z rynkami światowymi.',
    model: 'Cena zależy głównie od pogody (zima, upały zwiększają popyt na ogrzewanie i klimatyzację), poziomu zapasów w magazynach i produkcji. Gazu nie da się łatwo przesłać przez ocean bez skraplania, więc ceny regionalne mocno się różnią (USA, Europa, Azja).',
    drivers: ['pogoda i prognozy', 'cotygodniowe dane o zapasach', 'eksport LNG', 'wydobycie łupkowe', 'ceny w Europie i Azji'],
    risks: ['bardzo duża zmienność i sezonowość', 'roll kontraktów potrafi zniekształcać długie wykresy', 'ryzyko skokowych ruchów po zmianie prognozy pogody'],
  },
  'COPPER': {
    oneLiner: 'Miedź: metal przemysłowy zwany „doktorem Miedzią” — jej cena bywa barometrem światowej koniunktury.',
    genesis: 'Jeden z najstarszych metali używanych przez człowieka; kontrakty terminowe na COMEX od XX w. Dziś kluczowa dla elektryfikacji.',
    purpose: 'Surowiec do kabli, silników, budownictwa, samochodów elektrycznych, sieci energetycznych i odnawialnych źródeł energii.',
    model: 'Popyt zależy od przemysłu i budownictwa (Chiny to około połowy światowego popytu), a podaż od kopalń w kilku krajach i inwestycji, które trwają latami.',
    drivers: ['koniunktura w Chinach', 'transformacja energetyczna', 'zapasy na giełdach metali', 'zakłócenia w kopalniach', 'dolar'],
    risks: ['wrażliwość na recesję', 'ryzyko polityczne krajów wydobywczych', 'taryfy i handel międzynarodowy'],
    sources: [],
  },
  'PLTR': {
    oneLiner: 'Palantir: firma oprogramowania, która łączy rozproszone dane (rządowe i firmowe) w jedną analizę, od niedawna z AI.',
    genesis: 'Założona w 2003 r. m.in. przez Petera Thiela, Alexa Karpa, Stephena Cohena i Joego Lonsdale’a; wczesnym inwestorem był fundusz CIA In-Q-Tel. Nazwa pochodzi z „Władcy Pierścieni” (palantíry — kamienie widzące). Pomysł wyrósł z technik wykrywania oszustw w płatnościach, przeniesionych na wywiad i bezpieczeństwo. Wejście na giełdę w 2020 r. (bezpośrednia sprzedaż akcji), w 2024 r. spółka trafiła do S&P 500.',
    purpose: 'Pomagać organizacjom podejmować decyzje na bazie danych z wielu systemów, które normalnie ze sobą nie rozmawiają.',
    model: 'Zarabia na licencjach i subskrypcjach, często na długich kontraktach. Produkty: Gotham (rządy, obronność, wywiad), Foundry (firmy), Apollo (wdrażanie) i AIP — platforma wdrażania AI w organizacjach (od 2023). Duża część przychodów pochodzi od rządu USA i jego sojuszników, a coraz większa od klientów komercyjnych.',
    drivers: ['kontrakty rządowe i budżety obronne', 'tempo wzrostu klientów komercyjnych i marże', 'entuzjazm wokół AI', 'wyniki kwartalne i prognozy zarządu', 'sprzedaże akcji przez insiderów i kompensacja akcyjna'],
    risks: ['wycena historycznie bardzo wysoka względem sprzedaży — nawet dobre wyniki mogą nie wystarczyć', 'zależność od kontraktów rządowych i decyzji politycznych', 'duży koszt wynagrodzeń w akcjach (rozwadnianie)', 'wysoka zmienność kursu', 'ryzyko reputacyjne i etyczne (zastosowania wojskowe i nadzorcze)'],
    myths: ['„Palantir sprzedaje dane” — dostarcza oprogramowanie do analizy danych klientów; to klient jest właścicielem danych.'],
    sources: [edgar('PLTR')],
  },
  'NVDA': {
    oneLiner: 'NVIDIA: projektuje procesory graficzne (GPU), które stały się standardem do trenowania i uruchamiania AI.',
    genesis: 'Założona w 1993 r. przez Jensena Huanga, Chrisa Malachowskiego i Curtisa Priema, by robić karty graficzne do gier (GeForce, 1999). Przełom: w 2006 r. platforma CUDA otworzyła GPU na obliczenia ogólne, co dekadę później okazało się idealne dla sieci neuronowych.',
    purpose: 'Dostarczać moc obliczeniową do grafiki, centrów danych i AI.',
    model: 'Nie produkuje chipów sama (fabless) — zleca je głównie TSMC. Przychody to dziś w większości centra danych (układy i całe systemy dla AI), reszta to gry, grafika profesjonalna i motoryzacja. Przewagę buduje ekosystem oprogramowania CUDA, nie sam sprzęt.',
    drivers: ['wydatki inwestycyjne dużych firm chmurowych na AI', 'nowe generacje układów i harmonogram dostaw', 'ograniczenia eksportu do Chin', 'konkurencja (AMD, własne chipy dużych klientów)', 'wyniki kwartalne i prognozy'],
    risks: ['koncentracja klientów (kilku gigantów)', 'cykliczność popytu na układy', 'zależność od TSMC i ryzyko Tajwanu', 'regulacje eksportowe', 'wysoka wycena oparta na kontynuacji boomu na AI'],
    sources: [edgar('NVDA')],
  },
  'MSFT': {
    oneLiner: 'Microsoft: oprogramowanie biznesowe i chmura (Azure) — dziś jeden z największych dostawców infrastruktury AI.',
    genesis: 'Założony w 1975 r. przez Billa Gatesa i Paula Allena; Windows i Office zrobiły z niego standard na biurkach. Od 2014 r. pod kierownictwem Satyi Nadelli ciężar przesunął się na chmurę i subskrypcje.',
    purpose: 'Dawać firmom narzędzia pracy, platformę chmurową i AI.',
    model: 'Przychody z subskrypcji (Microsoft 365), chmury Azure, licencji, gier (Xbox), reklam i LinkedIn. Ma duży udział kapitałowy w OpenAI i integruje AI z produktami.',
    drivers: ['tempo wzrostu Azure', 'monetyzacja AI (Copilot)', 'wydatki inwestycyjne na centra danych', 'regulacje antymonopolowe'],
    risks: ['wysokie nakłady na infrastrukturę AI mogą obniżyć marże', 'zależność od partnerstwa z OpenAI', 'cyberbezpieczeństwo', 'wycena zakłada utrzymanie wzrostu'],
    sources: [edgar('MSFT')],
  },
  'AAPL': {
    oneLiner: 'Apple: sprzęt (iPhone, Mac) i rosnące usługi (App Store, iCloud, subskrypcje) w jednym ekosystemie.',
    genesis: 'Założony w 1976 r. przez Steve’a Jobsa, Steve’a Wozniaka i Rona Waynea. iPhone (2007) zmienił firmę z producenta komputerów w giganta konsumenckiego.',
    purpose: 'Sprzedawać urządzenia i usługi spięte w spójny, zamknięty ekosystem.',
    model: 'Większość przychodów daje iPhone; coraz ważniejsze są usługi o wysokiej marży. Produkcja zlecona głównie w Azji.',
    drivers: ['cykl sprzedaży nowych iPhone’ów', 'rozwój usług', 'sprawy antymonopolowe dotyczące App Store', 'Chiny jako rynek i fabryka', 'skup akcji własnych'],
    risks: ['uzależnienie od jednego produktu', 'zależność od łańcucha dostaw w Azji', 'regulacje', 'wysoka wycena przy niskim tempie wzrostu'],
    sources: [edgar('AAPL')],
  },
  'AMZN': {
    oneLiner: 'Amazon: handel internetowy, ale większość zysku daje chmura AWS.',
    genesis: 'Założony w 1994 r. przez Jeffa Bezosa jako księgarnia internetowa; w 2006 r. uruchomił AWS, sprzedając infrastrukturę, którą zbudował dla siebie.',
    purpose: 'Być „sklepem ze wszystkim” oraz dostawcą infrastruktury obliczeniowej.',
    model: 'Sprzedaż detaliczna ma niskie marże; zyski generują AWS i reklama. Logistyka własna to przewaga i duży koszt.',
    drivers: ['wzrost i marże AWS', 'reklama', 'koszty logistyki', 'wydatki na AI i centra danych', 'sprawy regulacyjne'],
    risks: ['intensywne inwestycje', 'konkurencja w chmurze', 'regulacje i spory pracownicze'],
    sources: [edgar('AMZN')],
  },
  'TSM': {
    oneLiner: 'TSMC: największy na świecie kontraktowy producent zaawansowanych chipów — produkuje dla Apple, NVIDII i innych.',
    genesis: 'Założona w 1987 r. na Tajwanie przez Morrisa Changa jako pierwsza „czysta” odlewnia półprzewodników (pure-play foundry): nie projektuje własnych chipów, tylko produkuje cudze.',
    purpose: 'Pozwolić firmom bez fabryk projektować chipy; to rozdzieliło branżę na projektantów i producentów.',
    model: 'Przychody z wytwarzania układów na zamówienie; przewaga w najnowszych procesach technologicznych wymaga ogromnych nakładów inwestycyjnych.',
    drivers: ['popyt na układy dla AI i smartfonów', 'wykorzystanie mocy produkcyjnych', 'nakłady inwestycyjne', 'kurs dolara do dolara tajwańskiego', 'napięcia wokół Tajwanu'],
    risks: ['ryzyko geopolityczne Tajwanu', 'koncentracja klientów', 'cykliczność branży', 'duże nakłady kapitałowe'],
  },
  'ASML': {
    oneLiner: 'ASML: holenderska firma, jedyny producent maszyn EUV potrzebnych do najnowocześniejszych chipów.',
    genesis: 'Powstała w 1984 r. jako spółka z Philipsem i ASM International. Dekady badań nad litografią w ekstremalnym ultrafiolecie dały jej w praktyce monopol.',
    purpose: 'Dostarczać maszyny, które „drukują” wzory układów scalonych na krzemie.',
    model: 'Sprzedaje bardzo drogie maszyny (i serwis) producentom chipów: TSMC, Samsung, Intel. Zamówienia są cykliczne i zależą od planów inwestycyjnych klientów.',
    drivers: ['plany inwestycyjne producentów chipów', 'popyt na AI', 'ograniczenia eksportu do Chin', 'terminy dostaw i portfel zamówień'],
    risks: ['koncentracja klientów', 'ryzyko regulacji eksportowych', 'cykliczność', 'zależność od złożonego łańcucha dostaw'],
  },
  'SAP.DE': {
    oneLiner: 'SAP: niemiecki dostawca oprogramowania do zarządzania firmą (ERP), największy w Europie.',
    genesis: 'Założona w 1972 r. w Niemczech przez byłych pracowników IBM; stworzyła standard systemów, które spinają finanse, produkcję i logistykę w jednej bazie.',
    purpose: 'Dawać dużym organizacjom jeden system do prowadzenia procesów biznesowych.',
    model: 'Przychody coraz bardziej z subskrypcji chmurowych zamiast jednorazowych licencji; zmiana modelu obniżyła krótkoterminowe zyski, ale zwiększyła przewidywalność.',
    drivers: ['tempo migracji klientów do chmury', 'backlog zamówień chmurowych', 'AI w produktach', 'kurs euro'],
    risks: ['wysoki koszt przejścia klientów', 'konkurencja chmurowa', 'wrażliwość na budżety IT'],
  },
  '7203.T': { oneLiner: 'Toyota: największy producent samochodów na świecie, pionier hybryd.', genesis: 'Wywodzi się z fabryki krosien Toyoda; dział samochodowy powstał w 1937 r. Znana z systemu produkcji „Toyota Production System”.', purpose: 'Produkować niezawodne samochody masowo i tanio.', model: 'Sprzedaż aut i finansowanie sprzedaży. Strategia „wszystkich napędów”: hybrydy, elektryki, wodór.', drivers: ['kurs jena (słaby jen zwiększa zyski eksportu)', 'popyt w USA i Chinach', 'tempo przejścia na elektryki', 'koszty surowców i dostaw'], risks: ['opóźnienie względem liderów aut elektrycznych', 'cła i handel', 'ryzyka jakości i skandale certyfikacyjne'] },
  '6758.T': { oneLiner: 'Sony: elektronika, gry (PlayStation), muzyka, filmy i czujniki obrazu.', genesis: 'Założona w 1946 r. w Tokio (Masaru Ibuka, Akio Morita). Z producenta radioodbiorników stała się koncernem rozrywki i elektroniki.', purpose: 'Łączyć sprzęt i treści w jeden ekosystem.', model: 'Największe zyski dają gry, muzyka i czujniki obrazu do smartfonów; telewizory mają mniejsze marże.', drivers: ['cykl konsoli PlayStation i sprzedaż gier', 'zamówienia na czujniki obrazu (m.in. od Apple)', 'kurs jena'], risks: ['zależność od cyklu konsol', 'konkurencja', 'koncentracja klientów w czujnikach'] },
  '0700.HK': { oneLiner: 'Tencent: chiński gigant internetowy — komunikator WeChat, gry i płatności.', genesis: 'Założony w 1998 r. w Shenzhen przez Pony Ma. WeChat (2011) stał się „super aplikacją”: komunikator, płatności i usługi w jednym.', purpose: 'Utrzymać użytkowników w ekosystemie społecznościowym i monetyzować go.', model: 'Przychody z gier, reklam, płatności i usług chmurowych oraz z udziałów w innych spółkach.', drivers: ['regulacje w Chinach (gry, platformy)', 'konsumpcja w Chinach', 'wydatki reklamowe', 'napięcia USA–Chiny'], risks: ['ryzyko regulacyjne i polityczne', 'przepisy dla spółek chińskich notowanych za granicą', 'kurs juana/HKD'] },
  '005930.KS': { oneLiner: 'Samsung Electronics: smartfony, telewizory i jeden z największych producentów pamięci.', genesis: 'Grupa Samsung powstała w 1938 r., dział elektroniczny w 1969 r. w Korei Południowej.', purpose: 'Być liderem w sprzęcie konsumenckim i w pamięciach DRAM/NAND.', model: 'O wynikach decyduje cykl cen pamięci i popyt na smartfony; rośnie znaczenie pamięci dla AI.', drivers: ['ceny pamięci', 'popyt na układy dla AI', 'konkurencja (SK Hynix, TSMC)', 'kurs wona'], risks: ['silna cykliczność', 'koncentracja rodziny założycieli (ład korporacyjny)', 'napięcia geopolityczne'] },
  'PKN.WA': { oneLiner: 'Orlen: polski koncern paliwowo-energetyczny kontrolowany przez Skarb Państwa.', genesis: 'Płock to największa polska rafineria; koncern powstał w 1999 r., a w 2022 r. połączył się z Lotosem i PGNiG, budując grupę rafineryjną, petrochemiczną i gazowo-energetyczną.', purpose: 'Zapewniać paliwa i energię w Polsce i regionie.', model: 'Zysk zależy od marż rafineryjnych (różnica między ceną produktów a ropy), cen gazu i energii oraz polityki rządu.', drivers: ['marże rafineryjne i petrochemiczne', 'ceny ropy i gazu', 'regulacje cen paliw i decyzje polityczne', 'inwestycje w energetykę i OZE', 'kurs złotego i dolara'], risks: ['wpływ polityki państwa', 'cykliczność', 'duże nakłady inwestycyjne'] },
  'PKO.WA': { oneLiner: 'PKO BP: największy polski bank.', genesis: 'Wywodzi się z Pocztowej Kasy Oszczędności z 1919 r.; dziś bank uniwersalny kontrolowany przez Skarb Państwa.', purpose: 'Obsługa klientów indywidualnych i firm.', model: 'Zyski głównie z marży odsetkowej, prowizji i opłat; wrażliwy na stopy procentowe i koszty ryzyka kredytowego.', drivers: ['stopy procentowe NBP', 'koszty sporów kredytów frankowych', 'dywidendy i regulacje (podatek bankowy)'], risks: ['ryzyko regulacyjne i polityczne', 'spadek stóp zmniejsza marżę', 'jakość portfela kredytowego'] },
  'PZU.WA': { oneLiner: 'PZU: największy ubezpieczyciel w Polsce i Europie Środkowo-Wschodniej.', genesis: 'Historia sięga 1803 r. (Powszechny Zakład Ubezpieczeń); dziś grupa z bankiem Pekao, kontrolowana przez Skarb Państwa.', purpose: 'Ubezpieczenia majątkowe i na życie oraz usługi finansowe.', model: 'Zysk z różnicy składek i wypłat oraz z inwestowania zgromadzonych środków.', drivers: ['szkody (pogoda, wypadki)', 'stopy procentowe', 'regulacje i dywidendy', 'wyniki banku Pekao'], risks: ['ryzyko polityczne', 'duże szkody katastrofalne', 'zależność od rynku polskiego'] },
  'KGH.WA': { oneLiner: 'KGHM: polski producent miedzi i srebra.', genesis: 'Powstał w 1961 r. (Zagłębie Miedziowe na Dolnym Śląsku), po odkryciu złóż miedzi w latach 50.; największym akcjonariuszem jest Skarb Państwa.', purpose: 'Wydobycie i przerób rud miedzi, srebra i innych metali.', model: 'Wyniki zależą od cen miedzi i srebra, kursu USD/PLN i kosztów (energia, robocizna, podatek od wydobycia).', drivers: ['cena miedzi i srebra', 'kurs dolara do złotego', 'koszty energii i podatek od wydobycia', 'koniunktura w Chinach'], risks: ['silna zależność od cen surowców', 'ryzyko polityczne i podatkowe', 'koszty wydobycia z głębokich złóż'] },
  'CDR.WA': { oneLiner: 'CD Projekt: polski producent gier („Wiedźmin”, „Cyberpunk 2077”).', genesis: 'Założony w 1994 r. jako dystrybutor gier, stworzył serię „Wiedźmin” według książek Andrzeja Sapkowskiego. Premiera „Cyberpunka 2077” w grudniu 2020 r. była problematyczna technicznie, co mocno uderzyło w kurs.', purpose: 'Tworzyć duże gry fabularne i sprzedawać je przez własną platformę GOG i dystrybutorów.', model: 'Przychody skokowe: największe wokół premier, między nimi mniejsze. Wycena opiera się na oczekiwaniach co do kolejnych tytułów.', drivers: ['harmonogram i odbiór premier', 'sprzedaż katalogu', 'kursy walut', 'informacje o produkcji nowych części'], risks: ['ryzyko pojedynczej produkcji', 'opóźnienia premier', 'duża zmienność kursu'] },
  'XOM': { oneLiner: 'Exxon Mobil: jeden z największych na świecie koncernów naftowo-gazowych.', genesis: 'Wywodzi się ze Standard Oil Johna D. Rockefellera (rozbitego w 1911 r.); obecna spółka powstała z połączenia Exxon i Mobil w 1999 r.', purpose: 'Wydobycie, rafinacja i sprzedaż ropy, gazu i produktów chemicznych.', model: 'Zyski zależą od cen ropy i gazu oraz marż rafineryjnych; zwykle wypłaca stabilną dywidendę.', drivers: ['ceny ropy i gazu', 'marże rafineryjne', 'dywidendy i skupy akcji', 'regulacje klimatyczne'], risks: ['cykliczność cen surowców', 'ryzyko transformacji energetycznej', 'ryzyko geopolityczne'], sources: [edgar('XOM')] },
  'CVX': { oneLiner: 'Chevron: amerykański koncern naftowo-gazowy z silną dywidendą.', genesis: 'Wywodzi się ze Standard Oil of California; obecna forma po połączeniach m.in. z Texaco (2001).', purpose: 'Wydobycie, przerób i sprzedaż paliw oraz gazu.', model: 'Podobnie jak Exxon: wyniki podąża za cenami ropy i gazu; duża dyscyplina kapitałowa i zwroty dla akcjonariuszy.', drivers: ['ceny ropy i gazu', 'projekty wydobywcze (np. Permian, Guajana)', 'dywidendy i skupy'], risks: ['cykliczność', 'ryzyko transformacji energetycznej', 'ryzyko geopolityczne'], sources: [edgar('CVX')] },
  '^GSPC': { oneLiner: 'S&P 500: indeks 500 dużych spółek z USA, wagi według kapitalizacji.', genesis: 'Obecna forma indeksu z 500 spółkami działa od 1957 r. (S&P Dow Jones Indices).', purpose: 'Być wskaźnikiem kondycji amerykańskiego rynku akcji i bazą dla funduszy indeksowych.', model: 'Spółki o największej kapitalizacji mają największy wpływ na wynik — dziś kilka gigantów technologicznych waży bardzo dużo.', drivers: ['zyski spółek', 'stopy procentowe Fed', 'wzrost gospodarczy', 'duże spółki technologiczne'], risks: ['koncentracja w wąskiej grupie spółek', 'wycena względem historii'] },
  '^IXIC': { oneLiner: 'Nasdaq Composite: indeks tysięcy spółek giełdy Nasdaq, silnie technologiczny.', genesis: 'Powstał w 1971 r. wraz z giełdą Nasdaq, pierwszą w pełni elektroniczną giełdą świata.', purpose: 'Pokazywać wyniki spółek technologicznych i wzrostowych.', model: 'Ważony kapitalizacją; wrażliwy na stopy procentowe, bo wycena spółek wzrostowych mocno zależy od stopy dyskontowej.', drivers: ['stopy procentowe', 'wyniki wielkich spółek technologicznych', 'entuzjazm wokół AI'], risks: ['większa zmienność niż S&P 500', 'koncentracja'] },
  '^DJI': { oneLiner: 'Dow Jones: 30 dużych spółek z USA, wagi według ceny akcji.', genesis: 'Stworzony w 1896 r. przez Charlesa Dowa — jeden z najstarszych indeksów.', purpose: 'Historyczny wskaźnik nastrojów na Wall Street.', model: 'Ważony ceną, nie kapitalizacją: akcja o wyższej cenie ma większy wpływ, co jest przestarzałą cechą.', drivers: ['wyniki największych spółek przemysłowych i finansowych', 'stopy procentowe'], risks: ['wąska próbka 30 spółek'] },
  '^N225': { oneLiner: 'Nikkei 225: indeks 225 spółek japońskiej giełdy w Tokio, ważony ceną.', genesis: 'Publikowany od 1950 r.; szczyt z 1989 r. został przekroczony dopiero w 2024 r.', purpose: 'Główny wskaźnik japońskiego rynku akcji.', model: 'Zależy od eksporterów, więc silnie od kursu jena (słaby jen wspiera zyski).', drivers: ['kurs USD/JPY', 'polityka Banku Japonii', 'wyniki eksporterów'], risks: ['wrażliwość na gwałtowne umocnienie jena'] },
  '^GDAXI': { oneLiner: 'DAX: 40 największych spółek notowanych we Frankfurcie.', genesis: 'Wprowadzony w 1988 r.; w 2021 r. rozszerzony z 30 do 40 spółek.', purpose: 'Wskaźnik niemieckiej gospodarki i europejskiego przemysłu.', model: 'Indeks całkowitego zwrotu (zawiera dywidendy), co odróżnia go od wielu innych.', drivers: ['koniunktura w przemyśle i eksporcie', 'EBC', 'Chiny jako rynek zbytu'], risks: ['koncentracja w przemyśle i motoryzacji'] },
  'WIG20': { oneLiner: 'WIG20: 20 największych i najpłynniejszych spółek warszawskiej giełdy.', genesis: 'Indeks GPW działa od 1994 r.', purpose: 'Wskaźnik polskich blue chipów.', model: 'Silnie obciążony bankami i spółkami energetyczno-surowcowymi, często z udziałem Skarbu Państwa.', drivers: ['banki i stopy NBP', 'surowce i energetyka', 'decyzje polityczne'], risks: ['koncentracja sektorowa', 'wpływ państwa'] },
  'VIX': { oneLiner: 'VIX: „wskaźnik strachu” — oczekiwana zmienność S&P 500 w najbliższych 30 dniach.', genesis: 'Wprowadzony przez giełdę Cboe w 1993 r.; kontrakty terminowe od 2004 r.', purpose: 'Mierzyć, jak drogie są opcje ubezpieczające portfel akcji.', model: 'Wylicza się z cen opcji na S&P 500. Rośnie w panice i zwykle wraca do średniej; nie da się go kupić bezpośrednio, a produkty na niego tracą na kontraktach terminowych.', drivers: ['spadki rynku akcji', 'niepewność (wybory, wojny, decyzje banków centralnych)'], risks: ['produkty pochodne na VIX systematycznie tracą na rolowaniu kontraktów'], myths: ['„VIX wysoki = rynek spadnie dalej” — to miara strachu, nie prognoza.'], sources: [{ label: 'Cboe: indeks VIX', url: 'https://www.cboe.com/tradable_products/vix/' }] },
  'US10Y': { oneLiner: 'Rentowność 10-letnich obligacji USA: „cena pieniądza” na świecie.', genesis: 'Rząd USA finansuje deficyt, emitując obligacje; 10-letnia jest uznawanym punktem odniesienia.', purpose: 'Bazowa stopa dla kredytów hipotecznych, wycen spółek i wielu innych aktywów.', model: 'Cena obligacji i jej rentowność poruszają się w przeciwnych kierunkach. Wzrost rentowności zwykle obniża wyceny spółek wzrostowych.', drivers: ['oczekiwania wobec stóp Fed', 'inflacja', 'deficyt i podaż obligacji', 'ucieczka do bezpieczeństwa'], risks: ['gwałtowny wzrost rentowności uderza w akcje i obligacje'], sources: [{ label: 'Skarb USA: dzienne rentowności', url: 'https://home.treasury.gov/resource-center/data-chart-center/interest-rates' }] },
  'USD/PLN': { oneLiner: 'Kurs dolara do złotego: ile złotych kosztuje dolar.', genesis: 'Złoty ma płynny kurs od 2000 r.', purpose: 'Przelicza ceny w dolarach (surowce, akcje USA) na złote; ważny dla każdego, kto inwestuje w aktywa w USD.', model: 'Zależy od różnicy stóp NBP i Fed, nastrojów wobec ryzyka i bilansu handlowego.', drivers: ['stopy procentowe w Polsce i USA', 'apetyt na ryzyko (w panice złoty zwykle słabnie)', 'sytuacja w regionie'], risks: ['kurs może zmienić wynik inwestycji w aktywa zagraniczne mocniej niż sam instrument'] },
  'EUR/PLN': { oneLiner: 'Kurs euro do złotego.', genesis: 'Euro wprowadzono w 1999 r. (gotówka w 2002).', purpose: 'Główna para dla polskiego handlu z Europą.', model: 'Zależy od decyzji NBP i EBC oraz sytuacji w Polsce.', drivers: ['różnica stóp NBP–EBC', 'wzrost gospodarczy', 'ryzyko polityczne'], risks: ['wahania wpływają na koszt rat i wynik inwestycji w euro'] },
  'USD/JPY': { oneLiner: 'Kurs dolara do jena — klucz do tak zwanego carry trade.', genesis: 'Jen był przez dekady walutą o bardzo niskich stopach, więc inwestorzy pożyczali w jenach, by inwestować gdzie indziej.', purpose: 'Odzwierciedla różnicę polityki Banku Japonii i Fed.', model: 'Wzrost pary to słabszy jen. Gwałtowne umocnienie jena (zamykanie carry trade) potrafi wywołać wyprzedaż na giełdach, jak w sierpniu 2024.', drivers: ['stopy Fed i BoJ', 'interwencje japońskiego ministerstwa finansów', 'apetyt na ryzyko'], risks: ['nagłe odwrócenie pozycji'] },
  'USD/HKD': { oneLiner: 'Dolar do dolara hongkońskiego — waluta w sztywnym przedziale.', genesis: 'Powiązanie z dolarem USA obowiązuje od 1983 r.', purpose: 'Zapewnić stabilność finansowemu centrum Azji.', model: 'Kurs może wahać się tylko w wąskim paśmie (około 7,75–7,85); utrzymuje go władza monetarna Hongkongu.', drivers: ['różnica stóp Hongkong–USA', 'przepływy kapitału'], risks: ['zmiana reżimu kursowego jest mało prawdopodobna, ale możliwa'] },
  'USD/KRW': { oneLiner: 'Dolar do wona południowokoreańskiego.', genesis: 'Won ma płynny kurs od kryzysu azjatyckiego 1997 r.', purpose: 'Wskaźnik apetytu na ryzyko wobec azjatyckich rynków wschodzących i cyklu technologicznego (chipy).', model: 'Słabnie w okresach awersji do ryzyka i przy silnym dolarze.', drivers: ['cykl branży półprzewodników', 'dolar', 'napięcia na Półwyspie Koreańskim'], risks: ['wysoka wrażliwość na globalne nastroje'] },
};

const SECTOR_ETF = 'Select Sector SPDR to rodzina funduszy ETF (od 1998 r.) dzieląca indeks S&P 500 na sektory; każdy fundusz odtwarza koszyk spółek jednego sektora.';
const KIND: Record<string, Profile> = {
  etf: { oneLiner: 'Fundusz ETF: koszyk spółek notowany jak jedna akcja.', genesis: SECTOR_ETF, purpose: 'Dać tani dostęp do całego sektora bez wybierania pojedynczych spółek.', model: 'Cena śledzi wartość koszyka; zarządzający pobiera niewielką opłatę roczną. Wagi według kapitalizacji powodują, że kilka największych spółek decyduje o wyniku.', drivers: ['wyniki największych spółek sektora', 'cykl gospodarczy i stopy procentowe', 'napływy do sektora'], risks: ['koncentracja w kilku spółkach', 'ryzyko sektorowe', 'ETF nie chroni przed spadkiem rynku'] },
  stock: { oneLiner: 'Akcja: udział w własności spółki.', genesis: 'Brak szczegółowej karty dla tej spółki.', purpose: 'Zysk z wzrostu wartości firmy i dywidend.', model: 'Cena odzwierciedla oczekiwania co do przyszłych zysków; wiadomości o wynikach i prognozach potrafią ją mocno przesunąć. Sprawdź raport roczny spółki.', drivers: ['wyniki kwartalne i prognozy', 'stopy procentowe', 'wiadomości branżowe'], risks: ['ryzyko spółki i sektora', 'możliwa strata całego kapitału'] },
};
export const profileFor = (i: Instrument): { profile: Profile; specific: boolean } => {
  const p = PROFILES[i.id];
  if (p) return { profile: p, specific: true };
  const k = KIND[i.kind] ?? KIND.stock;
  return { profile: { ...k, genesis: i.kind === 'etf' ? (i.sector ? `${SECTOR_ETF} Ten fund: sektor ${i.sector}.` : k.genesis) : k.genesis }, specific: false };
};
