import { describe, expect, it } from 'vitest';
import { cashNow, createInstrument, EMPTY_PORTFOLIO, setCash, type Portfolio, type Trade } from '../domain';
import { readIgStatement } from './igStatement';
import { addHomeTotals, combineFiles } from './importContents';
import type { ImportFile } from './importedRecords';
import { planImport, type ImportChoices, type ImportPlan } from './importPlan';
import { judgeStatement } from './judgeStatement';
import { readImportFile } from './readImportFile';
import { tradeFromSlip, type Slip, type SlipValues } from './slip';
import { boughtLine, igCash, igCashFile, igTradesFile, orderId, statementPages, type MadeUpStatement } from './testing';

const one = createInstrument('stock', 'DEMA', 'Demo Company One', 'USD');
const NOW = Date.UTC(2026, 1, 1);
const VALUES: SlipValues = { stock: 'Demo Company One', side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: orderId(1) };

function slip(change: Partial<SlipValues> = {}): ImportFile {
  const values = { ...VALUES, ...change };
  const read: Slip = { stock: values.stock, entry: { side: values.side, units: '', priceEach: '', totalHome: '', date: values.date, reference: '' }, time: Date.parse(`${values.date}T15:30:01Z`), doubts: [], lines: { first: 0, last: 1 } };
  return { kind: 'broker-slip', trade: tradeFromSlip(values, read) };
}
const file = (text: string) => readImportFile(text, { name: 'demo.csv', savedOn: null, today: '2026-01-31' });
const statement = (source: MadeUpStatement) => readIgStatement(statementPages(source), 'demo.pdf');

function plan(files: ImportFile[], saved: Portfolio = EMPTY_PORTFOLIO, choices: Partial<ImportChoices> = {}): ImportPlan {
  return planImport(saved, addHomeTotals(combineFiles(files, saved), () => 1.5), { stocks: { 'Demo Company One': one }, answers: {}, withMovements: true, withCash: true, ...choices }, NOW);
}
const load = (files: ImportFile[], saved?: Portfolio, choices?: Partial<ImportChoices>) => plan(files, saved, choices).portfolio;

const history = load([file(igCashFile(igCash('02/01/26', 'Cash In', 'Bank Deposit', '10,000.00', '11')))]);
const typed = (extra: Partial<Trade> = {}): Portfolio => ({
  ...EMPTY_PORTFOLIO, instruments: { [one.id]: one },
  trades: [{ id: 'typed', instrumentId: one.id, side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: null, source: 'typed', enteredAt: 1, ...extra }],
});

describe('trades from screenshots', () => {
  it('are added at once, several together, and count as typed until the broker’s record comes', () => {
    const { portfolio, addedTrades, questions } = plan([slip(), slip({ side: 'sell', units: 40, totalHome: 700, date: '2026-01-06', reference: orderId(2) })], history);
    expect([addedTrades.length, questions.length]).toEqual([2, 0]);
    expect(portfolio.trades[0]).toEqual({
      id: `slip:${orderId(1)}`, instrumentId: one.id, side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: orderId(1), source: 'typed', enteredAt: Date.UTC(2026, 0, 5, 15, 30, 1),
    });
    expect(cashNow(portfolio)?.balance).toBe(9_200);
  });

  it('are counted once when the same one is chosen twice, or loaded again', () => {
    const saved = load([slip(), slip()], history);
    expect(saved.trades).toHaveLength(1);
    expect(plan([slip()], saved)).toMatchObject({ portfolio: saved, unchanged: 1, addedTrades: [] });
  });

  it('never bring back what the user has corrected since', () => {
    const saved = load([slip()], history);
    const corrected = { ...saved, trades: saved.trades.map((trade) => ({ ...trade, totalHome: 1_510 })) };
    expect(load([slip()], corrected).trades).toEqual(corrected.trades);
  });

  it('tie to their reference however it was typed', () => {
    expect(load([slip({ reference: ` ${orderId(1).toLowerCase()} ` })]).trades[0]?.reference).toBe(orderId(1));
  });
});

describe('the broker’s own record', () => {
  const full = file(igTradesFile({ cents: 1000.36 }));
  const daily = statement({ lines: [boughtLine()] });

  it.each<[string, ImportFile[]]>([['the full history', [full]], ['a statement', [daily]]])('in %s replaces the screenshot’s trade without a question', (_name, files) => {
    const { portfolio, replacedTrades, addedTrades, questions } = plan(files, load([slip()], history));
    expect([replacedTrades.length, addedTrades.length, questions]).toEqual([1, 0, []]);
    expect(portfolio.trades).toMatchObject([{ id: `slip:${orderId(1)}`, source: 'file' }]);
  });

  it('replaces it even when the two say exactly the same', () => {
    expect(load([file(igTradesFile({}))], load([slip()])).trades[0]?.source).toBe('file');
  });

  it('replaces it when one character of the reference was misread', () => {
    const { portfolio, questions } = plan([full], load([slip({ reference: orderId(7) })]));
    expect([portfolio.trades.length, questions.length, portfolio.trades[0]?.reference]).toEqual([1, 0, orderId(1)]);
  });

  it.each<[string, ImportFile[]]>([['the full history', [full]], ['a statement', [daily]]])('from %s is never changed by a screenshot loaded later, or with it', (_name, files) => {
    const saved = load(files, history);
    expect(load([slip({ totalHome: 1_600 })], saved)).toBe(saved);
    expect(load([slip({ totalHome: 1_600 }), ...files], history).trades).toEqual(saved.trades);
  });

  it('is asked about when a screenshot is alike in all but the reference, since two orders can be', () => {
    const saved = load([full], history);
    const { questions } = plan([slip({ reference: orderId(7) })], saved);
    expect(questions).toMatchObject([{ kind: 'slip-again' }]);
    const answer = (isSame: boolean) => load([slip({ reference: orderId(7) })], saved, { answers: { [questions[0]?.id ?? '']: isSame } });
    expect([answer(true).trades.length, answer(false).trades.length]).toEqual([1, 2]);
  });
});

describe('a statement that loads by itself', () => {
  const daily = statement({ printed: '6 January 2026', opening: 10_000, lines: [boughtLine()] });

  it('may replace a screenshot’s trade that it only confirms', () => {
    const judged = judgeStatement(load([slip()], history), daily, NOW);
    expect(judged).toMatchObject({ verdict: 'clear' });
  });

  it('waits for the user when it would change the trade', () => {
    expect(judgeStatement(load([slip({ priceEach: 9.99 })], history), daily, NOW).verdict).toBe('clear');
    expect(judgeStatement(load([slip({ totalHome: 1_490 })], history), daily, NOW)).toMatchObject({ verdict: 'unclear', doubt: { reason: 'replaces' } });
  });

  it('leaves out a screenshot’s trade made after it was printed', () => {
    const later = load([slip({ date: '2026-01-07', reference: orderId(5) })], load([slip()], history));
    // Something here is newer, so its closing cash proves nothing.
    expect(judgeStatement(later, daily, NOW)).toMatchObject({ verdict: 'unclear', doubt: { reason: 'older' } });
  });
});

describe('what the user typed', () => {
  it('gives way when it had no reference', () => {
    expect(load([slip()], typed()).trades).toMatchObject([{ id: 'typed', reference: orderId(1) }]);
  });

  it('as already held is asked about, since it may count the trade', () => {
    const saved = typed({ side: 'opening', date: '2026-01-10' });
    const { questions } = plan([slip()], saved);
    expect(questions).toMatchObject([{ kind: 'in-opening' }]);
    expect(load([slip()], saved, { answers: { [questions[0]?.id ?? '']: true } }).trades).toHaveLength(1);
  });

  it('as a cash balance moves only if the user says so, and is offered when typed before the trade', () => {
    const balance = (enteredAt: number) => setCash(EMPTY_PORTFOLIO, { id: 'cash', balance: 5_000, enteredAt, note: null });
    expect(plan([slip()], balance(1), { withCash: false }).cash).toMatchObject({ balance: 3_500, isFromTyped: true, isSuggested: true });
    expect(plan([slip()], balance(NOW - 1), { withCash: false }).cash).toMatchObject({ isSuggested: false });
    expect(cashNow(load([slip()], balance(1)))?.balance).toBe(3_500);
    expect(cashNow(load([slip()], balance(1), { withCash: false }))?.balance).toBe(5_000);
  });
});
