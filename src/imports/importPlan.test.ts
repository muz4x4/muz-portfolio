import { describe, expect, it } from 'vitest';
import { cashNow, createInstrument, EMPTY_PORTFOLIO, positionOf, saveSplit, splitId, typeCash, type Movement, type Portfolio, type Trade } from '../domain';
import { addHomeTotals, combineFiles } from './importContents';
import { planImport, type ImportChoices } from './importPlan';
import { readImportFile } from './readImportFile';
import { igCash, igCashFile, igTradesFile, orderId, yahooFile, yahooLot, type MadeUpTrade } from './testing';

const one = createInstrument('stock', 'DEMA', 'Demo Company One', 'USD');
const other = createInstrument('stock', 'DEMB.TO', 'Demo listed elsewhere', 'CAD', 'typed');
const NOW = Date.UTC(2026, 1, 1);

function plan(files: string[], saved: Portfolio = EMPTY_PORTFOLIO, choices: Partial<ImportChoices> = {}) {
  const contents = addHomeTotals(combineFiles(files.map((text) => readImportFile(text, { name: 'demo.csv', savedOn: null, today: '2026-01-31' })), saved), () => 1.5);
  return planImport(saved, contents, { stocks: { 'Demo Company One': one, DEMA: one, 'DEMB.TO': other }, answers: {}, withMovements: true, withCash: true, ...choices }, NOW);
}
const load = (files: string[], saved?: Portfolio, choices?: Partial<ImportChoices>) => plan(files, saved, choices).portfolio;

const typed = (extra: Partial<Trade> = {}): Trade => ({
  id: 'typed', instrumentId: one.id, side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: null, source: 'typed', enteredAt: 1, ...extra,
});
const holding = (...trades: Trade[]): Portfolio => ({ ...EMPTY_PORTFOLIO, instruments: { [one.id]: one, [other.id]: other }, trades });
const money = (extra: Partial<Movement> = {}): Movement => ({
  id: 'typed', kind: 'money-in', amount: 10000, date: '2026-01-02', note: 'Mine', reference: null, source: 'typed', enteredAt: 1, ...extra,
});

const DEPOSIT = igCash('02/01/26', 'Cash In', 'Bank Deposit', '10,000.00', '11');
const PENSION = igCash('08/01/26', 'Cash Out', 'EFT Payment Sent', '-2,000.00', '12');
const BUY: MadeUpTrade = {};
const SELL: MadeUpTrade = { side: 'SELL', units: 40, total: 700, day: '07-01-2026', order: 2 };

describe('a first load', () => {
  it('adds every trade and movement, remembers the name, and works cash out from the records', () => {
    const { portfolio, addedTrades, addedMovements, problems, questions } = plan([igTradesFile(SELL, BUY), igCashFile(PENSION, DEPOSIT)]);
    expect(addedTrades).toHaveLength(2);
    expect(addedMovements).toHaveLength(2);
    expect([problems, questions]).toEqual([[], []]);
    expect(portfolio.brokerNames).toEqual({ 'Demo Company One': one.id });
    expect(cashNow(portfolio)).toMatchObject({ balance: 10000 - 2000 - 1500 + 700, source: 'records' });
    expect(portfolio.cashEntries).toEqual([]);
  });

  it('leaves an override in use', () => {
    const files = [igTradesFile(BUY), igCashFile(DEPOSIT)];
    const overridden = typeCash(load(files), { id: 'mine', balance: 8000, enteredAt: 1, note: null });
    expect(cashNow(load([...files, igTradesFile(SELL)], overridden))).toMatchObject({ balance: 8000, source: 'override' });
  });

  it('leaves cash alone when there is no cash file', () => {
    expect(load([igTradesFile(BUY)]).cashEntries).toEqual([]);
  });

  it('says when a sale has no earlier buy in the files', () => {
    expect(plan([igTradesFile(SELL)]).problems).toEqual([{ instrument: one, text: expect.stringContaining('sells 40') }]);
  });

  it('leaves a price unknown rather than give it the wrong currency', () => {
    const { trades } = load([igTradesFile(BUY)], undefined, { stocks: { 'Demo Company One': other } });
    expect(trades[0]).toMatchObject({ priceEach: null, totalHome: 1500 });
  });
});

describe('loading again', () => {
  const files = [igTradesFile(SELL, BUY), igCashFile(PENSION, DEPOSIT)];
  const saved = load(files);

  it('changes nothing when nothing is new', () => {
    const again = plan(files, saved);
    expect(again.portfolio).toBe(saved);
    expect(again.unchanged).toBe(4);
  });

  it('adds only what is new, also from files that overlap', () => {
    const newer = { side: 'SELL' as const, units: 10, cents: 1000, total: 150, day: '20-01-2026', order: 3 };
    const next = plan([igTradesFile(newer, SELL), igTradesFile(SELL, BUY)], saved);
    expect(next.addedTrades.map((trade) => trade.reference)).toEqual([orderId(3)]);
    expect(next.unchanged).toBe(2);
  });

  it.each([[10, 1], [1, 10]])('still matches after a %i-for-%i split, and checks later sales in the new units', (newUnits, oldUnits) => {
    const result = saveSplit(load([igTradesFile(BUY)]), { id: splitId(one.id, '2026-01-07'), instrumentId: one.id, date: '2026-01-07', newUnits, oldUnits, enteredAt: 1 });
    if (!result.ok) throw new Error(result.problem);
    const held = (100 * newUnits) / oldUnits;
    expect(positionOf(result.portfolio, one.id)).toMatchObject({ units: held, costHome: 1500 });
    expect(plan([igTradesFile(BUY)], result.portfolio)).toMatchObject({ addedTrades: [], questions: [], problems: [] });
    const all = plan([igTradesFile(BUY, { ...SELL, units: held })], result.portfolio);
    expect(all.problems).toEqual([]);
    expect(positionOf(all.portfolio, one.id).units).toBe(0);
    expect(plan([igTradesFile(BUY, { ...SELL, units: held + 1 })], result.portfolio).problems).toHaveLength(1);
  });

  it('counts a split once when the file that loads later holds it as a sale and a new buy', () => {
    const result = saveSplit(load([igTradesFile(BUY)]), { id: splitId(one.id, '2026-01-07'), instrumentId: one.id, date: '2026-01-07', newUnits: 10, oldUnits: 1, enteredAt: 1 });
    if (!result.ok) throw new Error(result.problem);
    const out: MadeUpTrade = { ...SELL, units: 100, total: 1500 };
    const back: MadeUpTrade = { units: 1000, cents: 100, total: 1500, day: '07-01-2026', order: 3 };
    const loaded = plan([igTradesFile(back, out, BUY)], result.portfolio);
    expect(loaded.addedTrades).toHaveLength(2);
    expect(loaded.problems).toEqual([]);
    expect(positionOf(loaded.portfolio, one.id)).toMatchObject({ units: 1000, costHome: 1500, salesProfit: 0 });
    expect(plan([igTradesFile(back, out, BUY)], loaded.portfolio).addedTrades).toEqual([]);
  });

  it('notes how recent the cash file is, even when it adds nothing', () => {
    const cashFile = (to: string) => combineFiles([readImportFile(files[1] ?? '', { name: `History-01-01-2026-${to}.csv`, savedOn: null, today: '2026-01-31' })], saved);
    const again = (to: string, from = saved) => planImport(from, cashFile(to), { stocks: {}, answers: {}, withMovements: true, withCash: true }, NOW);
    expect(saved.cashFileOn).toBe('2026-01-08');
    const newer = again('20-01-2026');
    expect(newer.portfolio).toEqual({ ...saved, cashFileOn: '2026-01-20' });
    expect(again('10-01-2026', newer.portfolio).portfolio).toBe(newer.portfolio);
  });

  it('warns of a hole between one cash file and the next', () => {
    const late = igCashFile(igCash('25/01/26', 'Cash In', 'Bank Deposit', '10.00', '15'));
    const warningsFor = (from: string) =>
      combineFiles([readImportFile(late, { name: `History-${from}-30-01-2026.csv`, savedOn: null, today: '2026-01-31' })], saved).warnings.join();
    expect(warningsFor('12-01-2026')).toContain('went up to 08/01/2026, and this one starts on 12/01/2026');
    expect(warningsFor('08-01-2026')).not.toContain('went up to');
  });

  it('keeps two fills that are exactly alike but for the reference', () => {
    expect(load([igTradesFile(BUY, { order: 5 }, { order: 6 })]).trades).toHaveLength(3);
  });

  it('asks before undoing a change the user made to a loaded trade', () => {
    const edited = { ...saved, trades: saved.trades.map((trade) => (trade.side === 'buy' ? { ...trade, units: 200 } : trade)) };
    const asked = plan(files, edited);
    expect(asked.questions).toMatchObject([{ kind: 'changed-trade' }]);
    expect(asked.portfolio).toBe(edited);
    const [question] = asked.questions;
    const used = load(files, edited, { answers: { [question?.id ?? '']: true } });
    expect(used.trades.find((trade) => trade.side === 'buy')?.units).toBe(100);
  });

  it('keeps the user’s own kind and note for a payment', () => {
    const relabelled = { ...saved, movements: saved.movements.map((movement) => ({ ...movement, note: 'Pension' })) };
    expect(load(files, relabelled)).toBe(relabelled);
  });
});

describe('a trade typed or read from a photo first', () => {
  it('is replaced by the file when the reference matches, and keeps its id', () => {
    const { portfolio, replacedTrades, questions } = plan([igTradesFile(BUY)], holding(typed({ reference: orderId(1).toLowerCase(), units: 90, totalHome: 1400 })));
    expect(portfolio.trades).toMatchObject([{ id: 'typed', units: 100, totalHome: 1500, source: 'file', reference: orderId(1) }]);
    expect(replacedTrades).toHaveLength(1);
    expect(questions).toEqual([]);
  });

  it.each([
    ['no reference', {}],
    ['a misread reference', { reference: 'DEMO1:1000007~1001' }],
    ['a date one day out, from the time zone', { date: '2026-01-06' }],
    ['a rounded total', { totalHome: 1490 }],
  ])('is replaced without asking, with %s', (_name, extra) => {
    const { portfolio, questions } = plan([igTradesFile(BUY)], holding(typed(extra)));
    expect(questions).toEqual([]);
    expect(portfolio.trades).toMatchObject([{ id: 'typed', source: 'file', reference: orderId(1) }]);
  });

  it('is replaced once by one of several fills alike', () => {
    expect(load([igTradesFile(BUY, { order: 5 })], holding(typed())).trades).toHaveLength(2);
  });

  it.each([
    ['the date is days out', { date: '2026-01-09' }],
    ['the units differ but the money and day fit', { units: 10 }],
    ['it is under another ticker', { instrumentId: other.id, priceEach: 14 }],
  ])('is asked about when %s', (_name, extra) => {
    const saved = holding(typed(extra));
    const asked = plan([igTradesFile(BUY)], saved);
    expect(asked.questions).toMatchObject([{ kind: 'same-trade' }]);
    expect(asked.portfolio.trades).toHaveLength(2);
    const answers = { [asked.questions[0]?.id ?? '']: true };
    expect(load([igTradesFile(BUY)], saved, { answers }).trades).toMatchObject([{ id: 'typed', instrumentId: one.id, units: 100, date: '2026-01-05' }]);
  });

  it('is left alone when nothing in the file is like it', () => {
    const { portfolio, questions } = plan([igTradesFile(BUY)], holding(typed({ units: 7, totalHome: 99, date: '2026-01-20' })));
    expect(questions).toEqual([]);
    expect(portfolio.trades).toHaveLength(2);
  });
});

describe('a position typed as already held', () => {
  it.each([['the same ticker', one.id], ['another ticker with the same units', other.id]])('is replaced by the buys behind it, if the user says so, under %s', (_name, instrumentId) => {
    const saved = holding(typed({ side: 'opening', units: 60, totalHome: 800, date: '2026-01-15', instrumentId }));
    const asked = plan([igTradesFile(SELL, BUY)], saved);
    expect(asked.questions).toMatchObject([{ kind: 'opening' }]);
    expect(asked.portfolio.trades).toEqual(saved.trades); // Never both, so nothing is counted twice.
    const { trades } = load([igTradesFile(SELL, BUY)], saved, { answers: { 'opening typed': true } });
    expect(trades.map((trade) => trade.side).sort()).toEqual(['buy', 'sell']);
  });

  it('needs no question when it came before everything in the file', () => {
    const { questions, problems } = plan([igTradesFile(SELL)], holding(typed({ side: 'opening', date: '2026-01-01' })));
    expect([questions, problems]).toEqual([[], []]);
  });
});

describe('money typed first', () => {
  it('is matched by amount within a day, and keeps the user’s kind', () => {
    const saved = { ...EMPTY_PORTFOLIO, movements: [money({ kind: 'other', date: '2026-01-03' })] };
    expect(load([igCashFile(DEPOSIT)], saved).movements).toMatchObject([{ id: 'typed', kind: 'other', source: 'file', reference: '11', date: '2026-01-02' }]);
  });
  it('is asked about when the date is days out', () => {
    const saved = { ...EMPTY_PORTFOLIO, movements: [money({ date: '2026-01-06' })] };
    const asked = plan([igCashFile(DEPOSIT)], saved);
    expect(asked.questions).toMatchObject([{ kind: 'same-movement' }]);
    expect(asked.portfolio.movements).toHaveLength(2);
    expect(load([igCashFile(DEPOSIT)], saved, { answers: { [asked.questions[0]?.id ?? '']: true } }).movements).toHaveLength(1);
  });
});

describe('Yahoo', () => {
  const lots = yahooFile(yahooLot('$$CASH_TX', '20260102', '', 5000, 'DEPOSIT'), yahooLot('DEMA', '20260106', 10, 100));

  it('works out A$ totals, and adds nothing when loaded again', () => {
    const saved = load([lots]);
    expect(saved.trades).toMatchObject([{ totalHome: 1500, side: 'buy' }]);
    expect(load([lots], saved)).toBe(saved);
  });

  it('can leave its cash lines out', () => {
    expect(load([lots], undefined, { withMovements: false }).movements).toEqual([]);
  });

  it('leaves out and names a trade with no exchange rate', () => {
    const contents = addHomeTotals(combineFiles([readImportFile(lots, { name: 'demo.csv', savedOn: null, today: '2026-01-31' })], EMPTY_PORTFOLIO), () => null);
    expect(contents.trades).toEqual([]);
    expect(contents.leftOut).toEqual([expect.stringContaining('no exchange rate')]);
  });

  it('is replaced by the broker’s file, whichever comes first', () => {
    const both = load([igTradesFile(BUY)], load([lots]));
    expect(both.trades).toMatchObject([{ reference: orderId(1), date: '2026-01-05' }]);
    expect(load([lots], both, { withMovements: false })).toBe(both);
    expect(load([lots], load([igTradesFile(BUY)])).trades).toHaveLength(1);
  });

  it('is asked about once, however much of it the broker’s files don’t explain', () => {
    const more = yahooFile(yahooLot('$$CASH_TX', '20260102', '', 5000, 'DEPOSIT'), yahooLot('DEMA', '20260106', 10, 100), yahooLot('DEMB.TO', '20260106', 7, 20), yahooLot('DEMB.TO', '20260107', 7, 30));
    const saved = load([more]);
    const files = [igTradesFile(BUY), igCashFile(DEPOSIT)];
    const asked = plan(files, saved);
    expect(asked.questions).toMatchObject([{ kind: 'yahoo', trades: [{ units: 30 }, { units: 20 }], movements: [{ amount: 5000 }] }]);
    const cleared = load(files, saved, { answers: { yahoo: true } });
    expect(cleared.trades).toMatchObject([{ reference: orderId(1) }]);
    expect(cleared.movements).toMatchObject([{ amount: 10000 }]);
    expect(cleared.instruments).not.toHaveProperty([other.id]);
  });

  it('is only used for tickers when chosen beside a broker’s files', () => {
    const contents = combineFiles([lots, igTradesFile(BUY)].map((text) => readImportFile(text, { name: 'demo.csv', savedOn: null, today: '2026-01-31' })), EMPTY_PORTFOLIO);
    expect(contents).toMatchObject({ source: 'broker', movements: [], yahooHints: [{ stock: 'DEMA' }] });
    expect(contents.trades).toHaveLength(1);
  });
});

describe('the two IG files are checked against each other', () => {
  const consideration = (amount: string) => igCash('06/01/26', 'Client Consideration', `Demo Company One CONS 100@1000 ${orderId(1)}`, amount, '21');
  const warnings = (...files: string[]) => combineFiles(files.map((text) => readImportFile(text, { name: 'demo.csv', savedOn: null, today: '2026-01-31' })), EMPTY_PORTFOLIO).warnings;

  it('says nothing when they agree', () => {
    expect(warnings(igTradesFile(BUY), igCashFile(consideration('-1,500.00')))).toEqual([]);
  });
  it('warns of a trade missing from one, a total that differs, and a file not chosen', () => {
    expect(warnings(igCashFile(consideration('-1,500.00')))).toEqual([expect.stringContaining('1 trade in your Transactions file isn’t')]);
    expect(warnings(igTradesFile(BUY), igCashFile(consideration('-1,400.00')))).toEqual([expect.stringContaining('different total')]);
    expect(warnings(igTradesFile(BUY))).toEqual([expect.stringContaining('no Transactions file')]);
  });
});

it('works cash out from the file, even over a balance typed before', () => {
  const portfolio = load([igTradesFile(SELL, BUY), igCashFile(PENSION, DEPOSIT)], { ...holding(typed()), cashEntries: [{ id: 'c', balance: 5, enteredAt: 1, note: null }] });
  expect(cashNow(portfolio)).toMatchObject({ balance: 7200, source: 'records' });
});
