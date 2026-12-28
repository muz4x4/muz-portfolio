import { describe, expect, it } from 'vitest';
import { readCsv, readNumber } from './csv';
import type { ImportFile } from './importedRecords';
import { readImportFile } from './readImportFile';
import { igActivityFile, igCash, igCashFile, igTrade, igTradesFile, orderId, rawIgTradesFile, yahooFile, yahooLot } from './testing';

const read = (text: string, name = 'demo.csv') => readImportFile(text, { name: name, savedOn: null, today: '2026-01-31' });
function expectKind<K extends ImportFile['kind']>(file: ImportFile, kind: K): Extract<ImportFile, { kind: K }> {
  if (file.kind !== kind) throw new Error(`read as ${file.kind}`);
  return file as Extract<ImportFile, { kind: K }>;
}

describe('readCsv', () => {
  it('reads quotes, commas, line breaks, blanks and either line ending', () => {
    expect(readCsv('\uFEFFa,b\r\n"1,000","say ""hi""\nthere"\n,\n3,\n').rows).toEqual([{ a: '1,000', b: 'say "hi"\nthere' }, { a: '3', b: '' }]);
  });
  it.each([['-1,234.56', -1234.56], ['A$-12.34', -12.34], ['+20', 20], ['-', null], ['', null], ['1O0', null]])('reads the number %s', (text, value) => {
    expect(readNumber(text)).toBe(value);
  });
});

describe('the days a cash file covers', () => {
  const line = (day: string) => igCash(day, 'Cash In', 'Bank Deposit', '10.00', day);
  const covers = (name: string, savedOn: string | null = null) =>
    expectKind(readImportFile(igCashFile(line('08/01/26'), line('02/01/26')), { name, savedOn, today: '2026-01-31' }), 'broker-cash').covers;

  it('comes from the file’s name, however the browser changed it', () => {
    expect(covers('TransactionHistory-DEMO-(01-01-2026)-(20-01-2026).csv')).toEqual({ from: '2026-01-01', to: '2026-01-20' });
    expect(covers('TransactionHistory-DEMO-01-01-2026-20-01-2026 (1).csv', '2026-01-30').to).toBe('2026-01-20');
  });
  it('falls back to the day it was saved, then to its newest line', () => {
    expect(covers('renamed.csv', '2026-01-15')).toEqual({ from: '2026-01-02', to: '2026-01-15' });
    expect(covers('renamed.csv')).toEqual({ from: '2026-01-02', to: '2026-01-08' });
  });
  it('never ends before its newest line or after today', () => {
    expect(covers('renamed.csv', '2026-01-03').to).toBe('2026-01-08');
    expect(covers('TransactionHistory-DEMO-01-01-2026-31-12-2027.csv').to).toBe('2026-01-31');
  });
});

describe('IG trade history', () => {
  it('reads a buy, turning US cents into US dollars and taking the A$ total from the file', () => {
    expect(expectKind(read(igTradesFile({})), 'broker-trades').trades).toEqual([{
      id: `ig:${orderId(1)}`, stock: 'Demo Company One', side: 'buy', units: 100, priceEach: 10, currency: 'USD', totalHome: 1500,
      date: '2026-01-05', time: Date.UTC(2026, 0, 5, 15, 30, 1), reference: orderId(1),
    }]);
  });
  it('reads a sale, whose quantity is negative', () => {
    expect(expectKind(read(igTradesFile({ side: 'SELL' })), 'broker-trades').trades[0]).toMatchObject({ side: 'sell', units: 100, totalHome: 1500 });
  });
  it('keeps a price that is already in dollars', () => {
    const line = igTrade().replace(',100,1000,USD,-1000,', ',100,10,USD,-1000,');
    expect(expectKind(read(rawIgTradesFile(line)), 'broker-trades').trades[0]?.priceEach).toBe(10);
  });
  it.each([
    ['units that don’t fit the value', igTrade().replace(',100,1000,', ',700,1000,'), 'multiply'],
    ['a total that doesn’t fit the rate', igTrade({ total: 1500 }).replace('-1500,1.5,', '-15000,1.5,'), 'exchange rate'],
    ['a buy that adds cash', igTrade().replace('-1500', '1500'), 'wrong way'],
    ['an unsettled trade', igTrade().replace('-1500', '-'), 'settled'],
    ['another currency', igTrade().replace('USD', 'GBP'), 'GBP'],
    ['something else', igTrade().replace('TRADE', 'TRANSFER'), 'not a buy'],
    ['an impossible date', igTrade({ day: '31-02-2026' }), 'missing'],
  ])('leaves out %s, and says why', (_name, line, reason) => {
    const { trades, leftOut } = expectKind(read(rawIgTradesFile(line)), 'broker-trades');
    expect(trades).toEqual([]);
    expect(leftOut).toEqual([expect.stringContaining(reason)]);
  });
});

describe('IG transactions', () => {
  it('sorts cash into money in, money out, dividends and other', () => {
    const { movements } = expectKind(read(igCashFile(
      igCash('05/01/26', 'Cash In', 'Bank Deposit', '10,000.00', '11'),
      igCash('06/01/26', 'Cash Out', 'EFT Payment Sent', '-2,000.00', '12'),
      igCash('07/01/26', 'Dividend', 'Demo Company One (24 Hours) DIVIDEND 100@0.1 converted at 1.5', '15.00', '13'),
      igCash('08/01/26', 'Exchange Fees', 'Exchange fee', '-3.00', '14'),
      igCash('09/01/26', '', 'Adjustment', '3.00', '15'),
      igCash('10/01/26', 'Dividend', 'Demo Company Two DIVIDEND 0@0.1', '0.00', '16'),
    )), 'broker-cash');
    expect(movements.map(({ kind, amount, date, note }) => [kind, amount, date, note])).toEqual([
      ['money-in', 10000, '2026-01-05', 'Bank Deposit'],
      ['money-out', -2000, '2026-01-06', 'EFT Payment Sent'],
      ['dividend', 15, '2026-01-07', 'Demo Company One DIVIDEND 100@0.1'],
      ['other', -3, '2026-01-08', 'Exchange fee'],
      ['other', 3, '2026-01-09', 'Adjustment'],
    ]);
  });
  it('counts a trade’s cash and its fees as part of the trade, never twice', () => {
    const { movements, tradeCash } = expectKind(read(igCashFile(
      igCash('06/01/26', 'Client Consideration', `Demo Company One CONS 100@1000 ${orderId(1)} Converted at 1.5`, '1,500.00', '21'),
      igCash('06/01/26', '', `Demo Company One Section 31 Fee ${orderId(1)} Converted at 1.5`, '-0.25', '22'),
    )), 'broker-cash');
    expect(movements).toEqual([]);
    expect(tradeCash.get(orderId(1))).toBeCloseTo(1499.75);
  });
});

it('takes only ticker hints from IG’s activity', () => {
  expect(expectKind(read(igActivityFile('UD.D.DEMAUS.CASH.IP', 'Demo Company One (24 Hours)')), 'broker-activity').tickers).toEqual(new Map([['Demo Company One', 'DEMA']]));
  expect(expectKind(read(igActivityFile('UB.D.EP000001E.CASH.IP', 'Demo')), 'broker-activity').tickers.size).toBe(0);
});

describe('Yahoo portfolio', () => {
  it('reads lots, cash, and stocks only watched', () => {
    const { trades, movements, watched, leftOut } = expectKind(read(yahooFile(
      yahooLot('$$CASH_TX', '20260102', '', 5000, 'DEPOSIT'),
      yahooLot('DEMA', '20260107', 12, 30, 'SELL'),
      yahooLot('DEMA', '20260105', 10, 100),
      yahooLot('DEMA', '20260105', 10, 100),
      yahooLot('DEMB.TO', '', 5, 10),
      yahooLot('DEMC.L', '20260105', 5, 10),
      yahooLot('DEMD', '', '', '', ''),
    )), 'yahoo');
    expect(trades.map(({ stock, side, units, currency, date, totalHome }) => [stock, side, units, currency, date, totalHome])).toEqual([
      ['DEMB.TO', 'opening', 10, 'CAD', '2026-01-31', null],
      ['DEMA', 'buy', 100, 'USD', '2026-01-05', null],
      ['DEMA', 'buy', 100, 'USD', '2026-01-05', null],
      ['DEMA', 'sell', 30, 'USD', '2026-01-07', null],
    ]);
    expect(new Set(trades.map((trade) => trade.id)).size).toBe(4);
    expect(movements).toMatchObject([{ kind: 'money-in', amount: 5000, date: '2026-01-02' }]);
    expect(watched).toEqual(['DEMD']);
    expect(leftOut).toEqual([expect.stringContaining('DEMC.L')]);
  });
});

it('says what is wrong with a file it can’t use', () => {
  expect(() => read('a,b\n1,2', 'notes.csv')).toThrow(/notes.csv isn’t a file/);
  expect(() => read('%PDF-1.7', 'TradeHistory.pdf')).toThrow(/Download the CSV/);
});
