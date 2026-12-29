import { describe, expect, it } from 'vitest';
import { cashNow, createInstrument, EMPTY_PORTFOLIO, latestCash, type Movement, type Portfolio, type Trade } from '../domain';
import { readIgStatement } from './igStatement';
import { addHomeTotals, combineFiles } from './importContents';
import { planImport, type ImportChoices, type ImportPlan } from './importPlan';
import { readImportFile } from './readImportFile';
import { boughtLine, depositLine, dividendLine, igCash, igCashFile, igTradesFile, orderId, paymentLine, soldLine, statementPages, yahooFile, yahooLot, type MadeUpStatement } from './testing';

const one = createInstrument('stock', 'DEMA', 'Demo Company One', 'USD');
const two = createInstrument('stock', 'DEMB', 'Demo Company Two', 'USD');
const NOW = Date.UTC(2026, 1, 1);

type Source = MadeUpStatement | string;
const contentsOf = (files: Source[], saved = EMPTY_PORTFOLIO) => addHomeTotals(combineFiles(files.map((file) => (typeof file === 'string'
  ? readImportFile(file, { name: 'demo.csv', savedOn: null, today: '2026-01-31' })
  : readIgStatement(statementPages(file), 'demo.pdf'))), saved), () => 1.5);
const plan = (files: Source[], saved: Portfolio = EMPTY_PORTFOLIO, choices: Partial<ImportChoices> = {}): ImportPlan =>
  planImport(saved, contentsOf(files, saved), { stocks: { 'Demo Company One': one, 'Demo Company Two': two, DEMA: one }, answers: {}, withMovements: true, withCash: true, ...choices }, NOW);
const load = (files: Source[], saved?: Portfolio, choices?: Partial<ImportChoices>) => plan(files, saved, choices).portfolio;

const statement: MadeUpStatement = { lines: [boughtLine(), dividendLine(), paymentLine()] };
const DEPOSIT = igCash('02/01/26', 'Cash In', 'Bank Deposit', '10,000.00', '11');
const DIVIDEND = igCash('07/01/26', 'Dividend', 'Demo Company One (24 Hours) DIVIDEND 100@0.1 converted at 1.5', '15.00', '10000001');
const PAYMENT = igCash('08/01/26', 'Cash Out', 'EFT Payment Sent', '-2,000.00', '10000002');
/** The same trade in full: its exact price is US$10.0036, which the statement rounds. */
const trades = igTradesFile({ cents: 1000.36 });
const cash = igCashFile(DEPOSIT, DIVIDEND, PAYMENT);
const history = load([igCashFile(DEPOSIT)]);

const record = ({ trades: bought, movements }: Portfolio) => ({
  trades: bought.map(({ units, priceEach, totalHome, date, reference }) => ({ units, priceEach, totalHome, date, reference })),
  movements: movements.map(({ kind, amount, date, note, reference }) => ({ kind, amount, date, note, reference })).sort((a, b) => a.date.localeCompare(b.date)),
});
const typed = (extra: Partial<Trade> = {}): Trade => ({
  id: 'typed', instrumentId: one.id, side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: null, source: 'typed', enteredAt: 1, ...extra,
});
const holding = (...held: Trade[]): Portfolio => ({ ...EMPTY_PORTFOLIO, instruments: { [one.id]: one, [two.id]: two }, trades: held });

describe('a statement and the full history', () => {
  const expected = record(load([trades, cash]));

  it.each<[string, Source[][]]>([
    ['the statement first', [[statement], [trades, cash]]],
    ['the statement last', [[trades, cash], [statement]]],
    ['all together', [[statement, trades, cash]]],
    ['all together and then again', [[trades, statement, cash], [statement, cash, trades]]],
    ['one file at a time', [[cash], [statement], [trades], [statement]]],
    ['the statement twice over', [[statement, { ...statement }], [statement], [trades, cash], [statement]]],
  ])('end up the same with %s, and ask nothing', (_name, loads) => {
    let saved = EMPTY_PORTFOLIO;
    for (const files of loads) {
      const { portfolio, questions, problems } = plan(files, saved);
      expect([questions, problems]).toEqual([[], []]);
      saved = portfolio;
    }
    expect(record(saved)).toEqual(expected);
  });

  it('counts what is new only once, and says when nothing is', () => {
    const together = plan([statement, trades, cash]);
    expect([together.addedTrades.length, together.addedMovements.length, together.unchanged]).toEqual([1, 3, 0]);
    const saved = load([trades, cash]);
    expect(plan([statement], saved)).toMatchObject({ addedTrades: [], replacedTrades: [], unchanged: 3 });
    const corrected = plan([trades, cash], load([statement]));
    expect([corrected.addedTrades.length, corrected.replacedTrades.length, corrected.addedMovements.length, corrected.replacedMovements.length]).toEqual([0, 1, 1, 2]);
  });

  it('keeps the user’s own kind and note for a payment, whichever file comes next', () => {
    const saved = load([statement]);
    const relabelled = { ...saved, movements: saved.movements.map((movement): Movement => ({ ...movement, kind: 'other', note: 'Mine' })) };
    const { movements } = load([statement, cash], relabelled);
    expect(movements.filter(({ note }) => note === 'Mine')).toMatchObject([{ kind: 'other', reference: '10000001' }, { kind: 'other', reference: '10000002' }]);
  });

  it('asks before undoing the user’s change to a statement’s trade', () => {
    const saved = load([statement]);
    const edited = { ...saved, trades: saved.trades.map((trade) => ({ ...trade, units: 90 })) };
    expect(plan([trades], edited).questions).toMatchObject([{ kind: 'changed-trade' }]);
    expect(plan([statement], edited).questions).toMatchObject([{ kind: 'changed-trade' }]);
    expect(load([trades], edited, { answers: { [`changed ${saved.trades[0]?.id ?? ''}`]: true } }).trades).toMatchObject([{ units: 100, reference: orderId(1) }]);
  });
  it('leaves alone a trade from the history that the user has changed since', () => {
    const saved = load([trades]);
    const edited = { ...saved, trades: saved.trades.map((trade) => ({ ...trade, units: 90 })) };
    expect(load([statement], edited).trades).toEqual(edited.trades);
  });
});

describe('sales and deposits on a statement', () => {
  const lines = [boughtLine(), soldLine({ code: '001~10001', units: '-40', amount: '620.00', fees: '-0.02' }), depositLine()];
  /** Order numbers above 9999 leave only 3 digits before the ~ on a statement. */
  const sale = { side: 'SELL', units: 40, total: 620, order: 9001 } as const;
  const file = igCashFile(DEPOSIT, igCash('08/01/26', 'Cash In', 'Bank Deposit', '500.00', '10000003'));

  it.each<[string, Source[][]]>([
    ['first', [[{ lines }], [igTradesFile({}, sale), file]]],
    ['last', [[igTradesFile({}, sale), file], [{ lines }]]],
    ['with them', [[{ lines }, igTradesFile({}, sale), file]]],
  ])('are counted once when it comes %s', (_name, loads) => {
    const saved = loads.reduce((data, files) => load(files, data), EMPTY_PORTFOLIO);
    expect(saved.trades.map(({ side, units, reference }) => [side, units, reference]).sort()).toEqual([['buy', 100, orderId(1)], ['sell', 40, orderId(9001)]]);
    expect(saved.movements.map(({ amount, reference }) => [amount, reference]).sort()).toEqual([[10000, '11'], [500, '10000003']]);
  });

  it('are asked about when a deposit’s number doesn’t fit its reference', () => {
    const other = { lines: [depositLine({ code: '699999999' })] };
    const [question] = plan([other], load([file])).questions;
    expect(question).toMatchObject({ kind: 'same-movement', saved: { reference: '10000003' }, incoming: { reference: '699999999' } });
    const answers = (isSame: boolean) => ({ answers: { [question?.id ?? '']: isSame } });
    expect(load([other], load([file]), answers(true)).movements).toHaveLength(2);
    const both = load([other], load([file]), answers(false));
    expect(both.movements).toHaveLength(3);
    // The answer isn't asked for again.
    expect(plan([other], both).questions).toEqual([]);
    expect(plan([file], both).questions).toEqual([]);
  });
});

describe('a short deal code', () => {
  it('that comes round again years later is another trade', () => {
    const { portfolio, questions } = plan([statement], load([igTradesFile({ day: '05-01-2024', units: 50, total: 750 })]));
    expect(questions).toEqual([]);
    expect(portfolio.trades).toHaveLength(2);
  });
  it('tells two alike buys on one day apart', () => {
    const lines = [boughtLine(), boughtLine({ code: '0002~1002' })];
    const saved = load([{ lines }]);
    expect(saved.trades).toHaveLength(2);
    expect(plan([igTradesFile({}, { order: 2 }, { order: 3 })], saved)).toMatchObject({ questions: [], addedTrades: [{ reference: orderId(3) }] });
  });
  it('never makes a question of two trades that both came from the broker', () => {
    const { portfolio, questions } = plan([igTradesFile({ order: 9, day: '07-01-2026' })], load([statement]));
    expect(questions).toEqual([]);
    expect(portfolio.trades).toHaveLength(2);
  });
});

describe('what the user typed first', () => {
  it('is replaced by the statement, and then by the history, and keeps its id', () => {
    const paid: Movement = { id: 'paid', kind: 'money-out', amount: -2000, date: '2026-01-08', note: 'Pension', reference: null, source: 'typed', enteredAt: 1 };
    const first = plan([statement], { ...holding(typed({ totalHome: 1490 })), movements: [paid] });
    expect(first.questions).toEqual([]);
    expect(first.portfolio.trades).toMatchObject([{ id: 'typed', totalHome: 1500, reference: '0001~1001', source: 'file' }]);
    expect(first.portfolio.movements).toHaveLength(2);
    const next = plan([trades, cash], first.portfolio);
    expect(next.questions).toEqual([]);
    expect(next.portfolio.trades).toMatchObject([{ id: 'typed', reference: orderId(1), priceEach: 10.0036 }]);
    expect(next.portfolio.movements).toHaveLength(3);
  });

  it('as already held is never replaced by one day’s trades, but the user says if it counts them', () => {
    const saved = holding(typed({ side: 'opening', units: 500, date: '2026-01-15' }));
    const { questions } = plan([statement], saved);
    expect(questions).toMatchObject([{ kind: 'in-opening', incoming: [{ units: 100 }] }]);
    const answers = (answer: boolean) => ({ answers: { [questions[0]?.id ?? '']: answer } });
    expect(load([statement], saved, answers(true)).trades).toEqual(saved.trades);
    expect(load([statement], saved, answers(false)).trades).toHaveLength(2);
    expect(plan([statement], holding(typed({ side: 'opening', date: '2026-01-02' }))).questions).toEqual([]);
  });
});

describe('Yahoo', () => {
  const lots = yahooFile(yahooLot('DEMA', '20260102', 9, 30), yahooLot('DEMA', '20260106', 10, 100));

  it('keeps the trades a statement doesn’t cover, and gives way on the one it does', () => {
    const later = plan([statement], load([lots]));
    expect(later.questions).toEqual([]);
    expect(later.portfolio.trades.map(({ units, reference }) => [units, reference]).sort()).toEqual([[100, '0001~1001'], [30, null]]);
    expect(load([lots, statement]).trades).toHaveLength(2);
    expect(load([lots], load([statement])).trades).toHaveLength(2);
  });
});

describe('cash', () => {
  it('is offered from the newest statement, and brings the records up to the day before it', () => {
    const { portfolio, cash: offered } = plan([statement], history);
    expect(offered).toEqual({ balance: 6515, shortOn: null, statementOn: '2026-01-09', statementOutBy: 0, isWorkedOut: true, isFromTyped: false, isSuggested: true });
    expect(cashNow(portfolio)).toMatchObject({ balance: 6515, source: 'records' });
    expect(portfolio.cashFileOn).toBe('2026-01-08');
  });

  it('brings a quiet day’s records up to date too', () => {
    expect(load([{ printed: '12 January 2026' }], history).cashFileOn).toBe('2026-01-11');
  });

  it('leaves the date alone when something is missing, and says how much by', () => {
    const { portfolio, cash: offered } = plan([{ ...statement, opening: 9000 }], history);
    expect(portfolio.cashFileOn).toBe(history.cashFileOn);
    expect(offered).toMatchObject({ balance: 5515, statementOutBy: -1000 });
  });

  it('expects no match from someone who never loaded their history', () => {
    const { portfolio, cash: offered } = plan([statement]);
    expect(portfolio.cashFileOn).toBeNull();
    expect(offered).toMatchObject({ balance: 6515, shortOn: null, statementOutBy: 0, isWorkedOut: false, isSuggested: true });
    expect(latestCash(portfolio)?.balance).toBe(6515);
  });

  it('is not offered from a statement older than something already here', () => {
    const later: MadeUpStatement = { printed: '16 January 2026', opening: 6515, lines: [paymentLine({ day: '15Jan26', code: '210000003' })] };
    const saved = load([statement, later], history);
    expect(cashNow(saved)?.balance).toBe(4515);
    expect(plan([statement], saved)).toMatchObject({ cash: null, portfolio: saved });
    expect(plan([statement], holding(typed({ date: '2026-01-20', units: 5 }))).cash).toBeNull();
  });

  it('is only suggested over a balance typed since if the user says so', () => {
    const at = (enteredAt: number): Portfolio => ({ ...history, cashEntries: [{ id: 'typed', balance: 6500, enteredAt, note: null }] });
    expect(plan([statement], at(Date.UTC(2026, 0, 20))).cash?.isSuggested).toBe(false);
    expect(plan([statement], at(Date.UTC(2026, 0, 3))).cash?.isSuggested).toBe(true);
  });
});

describe('several statements', () => {
  const next: MadeUpStatement = { printed: '10 January 2026', opening: 6515 };
  it('run on from one to the next, in any order', () => {
    expect(contentsOf([next, statement])).toMatchObject({ warnings: [], statements: { closing: 6515, printedOn: '2026-01-10' } });
  });
  it('are warned about when one seems missing', () => {
    expect(contentsOf([statement, { ...next, opening: 6000 }]).warnings).toEqual([expect.stringContaining('09/01/2026 and 10/01/2026 don’t join up')]);
  });
});

it('explains a trade in the Transactions file when only a statement has it', () => {
  const line = igCash('09/01/26', 'Client Consideration', `Demo Company One CONS 100@1000.36 ${orderId(1)}`, '-1,500.00', '21');
  expect(contentsOf([statement, igCashFile(line)]).warnings).toEqual([]);
  expect(contentsOf([igCashFile(line)], load([statement])).warnings).toEqual([]);
});
