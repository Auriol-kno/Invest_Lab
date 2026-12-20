import test from 'node:test';
import assert from 'node:assert/strict';
import { createPortfolio, executeTrade, valuePortfolio, sizePosition, simulateScenario, PortfolioError, recordEquity, createExperiment, closeExperiment, addJournal, compareToBenchmark, updateSettings } from '../src/lib/portfolio';

const T0 = Date.UTC(2026, 11, 19);
const near = (a: number, b: number, eps = 1e-6) => assert.ok(Math.abs(a - b) <= eps, `oczekiwano ≈${b}, jest ${a}`);
const base = () => createPortfolio({ commissionPct: 0, fxSpreadPct: 0, minCommissionLocal: 0 }, T0);

test('domyślne parametry: 1000 PLN, limit straty 20%, eksperyment 19.12.2026–19.01.2027', () => {
  const p = createPortfolio({}, T0);
  assert.equal(p.cashPLN, 1000);
  assert.equal(p.settings.maxLossPct, 20);
  assert.equal(p.settings.platform, 'Revolut');
  assert.equal(p.settings.experiment.start, '2026-12-19');
  assert.equal(p.settings.experiment.end, '2027-01-19');
});

test('kupno ułamkowe za kwotę PLN (waluta obca, bez kosztów)', () => {
  const s = base();
  const { state, trade } = executeTrade(s, { symbol: 'NVDA', side: 'buy', amountPLN: 400, priceLocal: 100, currency: 'USD', fxRate: 4, ts: T0 });
  near(trade.qty, 1, 1e-6); // 400 PLN / (100*4) = 1 szt.
  near(state.cashPLN, 600, 1e-4);
  const t2 = executeTrade(state, { symbol: 'NVDA', side: 'buy', amountPLN: 200, priceLocal: 100, currency: 'USD', fxRate: 4, ts: T0 + 1 });
  near(t2.trade.qty, 0.5, 1e-6);
  assert.equal(t2.state.positions.length, 1);
  near(t2.state.positions[0].qty, 1.5, 1e-6);
});

test('koszty: prowizja i spread FX zmniejszają ilość i zwiększają koszt', () => {
  const s = createPortfolio({ commissionPct: 0.25, fxSpreadPct: 0.5 }, T0);
  const { state, trade } = executeTrade(s, { symbol: 'AAPL', side: 'buy', qty: 2, priceLocal: 100, currency: 'USD', fxRate: 4, ts: T0 });
  // notional 200 USD, prowizja 0.5 USD, kurs 4*1.005=4.02 → (200+0.5)*4.02 = 806.01
  near(trade.totalPLN, 806.01, 1e-6);
  near(state.cashPLN, 1000 - 806.01, 1e-6);
  near(trade.fxApplied, 4.02, 1e-12);
});

test('kupno za kwotę nie przekracza kwoty ani gotówki (z kosztami)', () => {
  const s = createPortfolio({ commissionPct: 0.25, fxSpreadPct: 0.5 }, T0);
  const { state, trade } = executeTrade(s, { symbol: 'AAPL', side: 'buy', amountPLN: 1000, priceLocal: 173.37, currency: 'USD', fxRate: 3.91, ts: T0 });
  assert.ok(trade.totalPLN <= 1000 + 1e-9);
  assert.ok(state.cashPLN >= -1e-9 && state.cashPLN < 0.01 * 1000);
});

test('błędy: brak środków, za mało sztuk, brak pozycji, zła cena, zbyt mała kwota', () => {
  const s = base();
  assert.throws(() => executeTrade(s, { symbol: 'X', side: 'buy', qty: 1000, priceLocal: 10, currency: 'PLN', fxRate: 1, ts: T0 }), (e: any) => e instanceof PortfolioError && e.code === 'insufficient_cash');
  assert.throws(() => executeTrade(s, { symbol: 'X', side: 'sell', qty: 1, priceLocal: 10, currency: 'PLN', fxRate: 1, ts: T0 }), (e: any) => e.code === 'no_position');
  assert.throws(() => executeTrade(s, { symbol: 'X', side: 'buy', qty: 1, priceLocal: 0, currency: 'PLN', fxRate: 1, ts: T0 }), (e: any) => e.code === 'bad_price');
  assert.throws(() => executeTrade(s, { symbol: 'X', side: 'buy', amountPLN: 0.0000001, priceLocal: 1e6, currency: 'PLN', fxRate: 1, ts: T0 }), (e: any) => e.code === 'too_small');
  const b = executeTrade(s, { symbol: 'X', side: 'buy', qty: 5, priceLocal: 10, currency: 'PLN', fxRate: 1, ts: T0 }).state;
  assert.throws(() => executeTrade(b, { symbol: 'X', side: 'sell', qty: 6, priceLocal: 10, currency: 'PLN', fxRate: 1, ts: T0 }), (e: any) => e.code === 'insufficient_qty');
});

test('sprzedaż częściowa i całkowita: zrealizowany wynik w PLN', () => {
  let s = base();
  s = executeTrade(s, { symbol: 'NVDA', side: 'buy', qty: 4, priceLocal: 50, currency: 'USD', fxRate: 4, ts: T0 }).state; // koszt 800 PLN
  const half = executeTrade(s, { symbol: 'NVDA', side: 'sell', qty: 2, priceLocal: 60, currency: 'USD', fxRate: 4.5, ts: T0 + 1 });
  near(half.trade.totalPLN, 2 * 60 * 4.5, 1e-9); // 540
  near(half.trade.realizedPnlPLN!, 540 - 400, 1e-9); // 140 (w tym efekt kursu)
  near(half.state.positions[0].qty, 2);
  near(half.state.positions[0].costBasisPLN, 400, 1e-9);
  const all = executeTrade(half.state, { symbol: 'NVDA', side: 'sell', qty: 'all', priceLocal: 40, currency: 'USD', fxRate: 4, ts: T0 + 2 });
  assert.equal(all.state.positions.length, 0);
  near(all.trade.realizedPnlPLN!, 2 * 40 * 4 - 400, 1e-9); // -80
  near(all.state.realizedPnlPLN, 140 - 80, 1e-9);
  near(all.state.cashPLN, 1000 - 800 + 540 + 320, 1e-6);
});

test('wycena: wynik w PLN i walucie instrumentu, ekspozycje, koncentracja', () => {
  let s = base();
  s = executeTrade(s, { symbol: 'NVDA', sector: 'Technologia', side: 'buy', qty: 4, priceLocal: 50, currency: 'USD', fxRate: 4, ts: T0 }).state; // 800 PLN
  s = executeTrade(s, { symbol: '7203.T', sector: 'Motoryzacja', side: 'buy', qty: 10, priceLocal: 1000, currency: 'JPY', fxRate: 0.02, ts: T0 }).state; // 200 PLN
  const v = valuePortfolio(s, { NVDA: { price: 55, currency: 'USD', fxRate: 4 }, '7203.T': { price: 1000, currency: 'JPY', fxRate: 0.02 } });
  near(v.equityPLN, 880 + 200, 1e-6);
  near(v.pnlPLN, 80, 1e-6);
  near(v.pnlPct, 8, 1e-6);
  const nv = v.positions.find((p) => p.symbol === 'NVDA')!;
  near(nv.pnlLocalPct, 10, 1e-6);
  near(nv.weightPct, (880 / 1080) * 100, 1e-6);
  assert.equal(v.concentration.label, 'wysoka');
  assert.ok(v.exposureByCurrency.some((e) => e.key === 'USD'));
  assert.ok(Math.abs(v.exposureBySector.reduce((a, e) => a + e.pct, 0) - 100) < 1e-6);
});

test('wycena bez notowania: po koszcie i z ostrzeżeniem (brak danych ≠ zysk)', () => {
  let s = base();
  s = executeTrade(s, { symbol: 'NVDA', side: 'buy', qty: 4, priceLocal: 50, currency: 'USD', fxRate: 4, ts: T0 }).state;
  const v = valuePortfolio(s, {});
  near(v.pnlPLN, 0);
  assert.ok(v.positions[0].stale);
  assert.ok(v.warnings.some((w) => w.includes('Brak aktualnego notowania')));
});

test('limit straty: ok → ostrzeżenie → przekroczony; komunikat zaznacza brak gwarancji', () => {
  let s = base();
  s = executeTrade(s, { symbol: 'X', side: 'buy', qty: 100, priceLocal: 10, currency: 'PLN', fxRate: 1, ts: T0 }).state; // 1000 PLN
  const mk = (p: number) => valuePortfolio(s, { X: { price: p, currency: 'PLN', fxRate: 1 } });
  assert.equal(mk(9.5).riskLimit.status, 'ok'); // -5%
  assert.equal(mk(8.4).riskLimit.status, 'ostrzeżenie'); // -16% (>=75% limitu)
  const br = mk(7.9).riskLimit;
  assert.equal(br.status, 'przekroczony'); // -21%
  assert.ok(/nie zabezpiecza/.test(br.message));
});

test('maksymalne obsunięcie z historii kapitału', () => {
  let s = base();
  for (const [dt, eq] of [[1, 1100], [2, 880], [3, 1000]] as const) s = recordEquity(s, T0 + dt * 3600_000, eq);
  const v = valuePortfolio(s, {});
  near(v.maxDrawdownPct, -20, 1e-9);
});

test('kalkulator wielkości pozycji', () => {
  const r = sizePosition({ equityPLN: 1000, riskPct: 2, entry: 100, stop: 95, fxRate: 4, currency: 'USD' });
  // ryzyko 20 PLN, strata/szt = 5*4 = 20 PLN → 1 szt., pozycja 400 PLN
  near(r.qty, 1, 1e-6);
  near(r.positionPLN, 400, 1e-6);
  near(r.lossIfStopPLN, 20, 1e-6);
  const capped = sizePosition({ equityPLN: 1000, riskPct: 10, entry: 100, stop: 99, fxRate: 4, currency: 'USD', maxPositionPct: 30 });
  assert.ok(capped.positionPLN <= 300 + 1e-6);
  assert.ok(capped.warnings.some((w) => w.includes('ograniczona')));
  assert.ok(capped.warnings.some((w) => w.includes('nie gwarantuje')));
  assert.throws(() => sizePosition({ equityPLN: 1000, riskPct: 2, entry: 100, stop: 105, fxRate: 4, currency: 'USD' }), PortfolioError);
});

test('scenariusze: szok sektora i kursu, wykrycie przekroczenia limitu', () => {
  let s = base();
  s = executeTrade(s, { symbol: 'NVDA', sector: 'Technologia', side: 'buy', qty: 4, priceLocal: 50, currency: 'USD', fxRate: 4, ts: T0 }).state; // 800 PLN, gotówka 200
  const v = valuePortfolio(s, { NVDA: { price: 50, currency: 'USD', fxRate: 4 } });
  const r = simulateScenario(v, s.settings, { Technologia: -30 }, { USD: -5 });
  near(r.equityAfter, 200 + 800 * 0.7 * 0.95, 1e-6); // 732
  assert.equal(r.breachesLimit, true); // -26.8% vs start
  assert.equal(simulateScenario(v, s.settings, { '*': -5 }).breachesLimit, false);
});

test('eksperyment: hipoteza wymagana, werdykt i zamknięcie; dziennik; benchmark', () => {
  let s = base();
  assert.throws(() => createExperiment(s, { name: 'x', hypothesis: ' ', symbols: [], infoSnapshot: '', invalidation: 'y' }, 1000), PortfolioError);
  s = createExperiment(s, { name: 'Eksp. 1', hypothesis: 'Popyt na chipy utrzyma się', symbols: ['NVDA', 'TSM'], infoSnapshot: 'Wyniki Q3, VIX 18', invalidation: 'Zamknięcie poniżej SMA50' }, 1000, T0);
  const id = s.experiments[0].id;
  const closed = closeExperiment(s, id, 1050, '', T0 + 1);
  assert.equal(closed.experiments[0].result!.verdict, 'hipoteza potwierdzona');
  assert.throws(() => closeExperiment(closed, id, 1000), (e: any) => e.code === 'closed');
  assert.equal(closeExperiment(s, id, 900).experiments[0].result!.verdict, 'hipoteza obalona');
  assert.equal(closeExperiment(s, id, 1005).experiments[0].result!.verdict, 'wynik niejednoznaczny');
  const j = addJournal(s, '  Kupiłem po raporcie  ', ['raport']);
  assert.equal(j.journal[0].text, 'Kupiłem po raporcie');
  const cmp = compareToBenchmark([{ ts: T0, equityPLN: 1000 }, { ts: T0 + 10, equityPLN: 1100 }], [{ t: T0 - 1, c: 100 }, { t: T0 + 10, c: 105 }]);
  near(cmp!.portfolioReturnPct, 10);
  near(cmp!.excessPct, 5);
});

test('zmiana ustawień: kapitał przed transakcjami przelicza gotówkę; walidacja', () => {
  const s = base();
  assert.equal(updateSettings(s, { startingCapitalPLN: 2500 }).cashPLN, 2500);
  assert.throws(() => updateSettings(s, { maxLossPct: 150 }), PortfolioError);
  const t = executeTrade(s, { symbol: 'X', side: 'buy', qty: 1, priceLocal: 10, currency: 'PLN', fxRate: 1, ts: T0 }).state;
  assert.equal(updateSettings(t, { startingCapitalPLN: 2500 }).cashPLN, t.cashPLN); // po transakcjach gotówka nie jest nadpisywana
});

test('stan jest niemutowalny (funkcje czyste)', () => {
  const s = base();
  const before = JSON.stringify(s);
  executeTrade(s, { symbol: 'X', side: 'buy', qty: 1, priceLocal: 10, currency: 'PLN', fxRate: 1, ts: T0 });
  assert.equal(JSON.stringify(s), before);
});
