import { describe, expect, it } from 'vitest';
import { readIgStatement } from './igStatement';
import { openImportFile } from './readImportFile';
import { boughtLine, depositLine, dividendLine, makePdf, paymentLine, soldLine, statementPages, type MadeUpStatement, type StatementLine } from './testing';

const read = (statement: MadeUpStatement) => readIgStatement(statementPages(statement), 'demo.pdf');
const lines = [boughtLine(), dividendLine(), paymentLine()];

describe('a daily statement', () => {
  it('gives its day, its cash, and each buy, dividend and payment', () => {
    expect(read({ lines })).toEqual({
      kind: 'broker-statement', account: 'Demo Holder 1 Demo Street, account D****', printedOn: '2026-01-09', printedAt: Date.UTC(2026, 0, 8, 18), opening: 10000, closing: 6515,
      trades: [{
        id: 'statement:0001~1001:2026-01-05:100:1500', stock: 'Demo Company One', side: 'buy', units: 100, priceEach: 10, currency: 'USD', totalHome: 1500,
        // Sydney's early morning is still the day before in UTC, which Trade history uses.
        date: '2026-01-05', time: Date.UTC(2026, 0, 5, 15, 30, 1), reference: '0001~1001',
      }],
      movements: [
        // The Transactions file dates cash by Sydney's calendar.
        { id: 'ig:10000001:15', kind: 'dividend', amount: 15, date: '2026-01-07', time: Date.UTC(2026, 0, 6, 15), note: 'Demo Company One DIVIDEND 100@0.1', reference: '210000001' },
        { id: 'ig:10000002:-2000', kind: 'money-out', amount: -2000, date: '2026-01-08', time: Date.UTC(2026, 0, 7, 20), note: 'EFT Payment Sent', reference: '210000002' },
      ],
    });
  });

  it('reads a trade whose charges are blank, and a number that starts with any digit', () => {
    expect(read({ lines: [boughtLine({ fees: '' }), paymentLine({ code: '110000002' })] })).toMatchObject({ trades: [{ totalHome: 1500 }], movements: [{ id: 'ig:10000002:-2000' }] });
  });

  it('gives a deposit the id that the Transactions file would', () => {
    expect(read({ lines: [depositLine()] }).movements).toMatchObject([{ id: 'ig:10000003:500', kind: 'money-in', amount: 500, note: 'Bank Deposit', reference: '610000003' }]);
  });

  it('can have nothing on it', () => {
    expect(read({})).toMatchObject({ opening: 10000, closing: 10000, trades: [], movements: [] });
  });

  it('allows for winter, when Sydney is an hour less ahead', () => {
    const { trades, printedAt } = read({ printed: '9 July 2026', lines: [boughtLine({ day: '07Jul26' })] });
    expect(trades[0]?.time).toBe(Date.UTC(2026, 6, 6, 16, 30, 1));
    expect(printedAt).toBe(Date.UTC(2026, 6, 8, 19));
  });

  it('reads a sale, whose units are below zero, for the cash it brought in after charges', () => {
    const { trades, closing } = read({ lines: [soldLine()] });
    expect(trades).toEqual([{
      id: 'statement:0002~1002:2026-01-05:-100:1499.97', stock: 'Demo Company One', side: 'sell', units: 100, priceEach: 10, currency: 'USD', totalHome: 1499.97,
      date: '2026-01-05', time: Date.UTC(2026, 0, 5, 15, 30, 1), reference: '0002~1002',
    }]);
    expect(closing).toBe(11499.97);
    expect(read({ lines: [soldLine({ rate: '', gst: '0.00' })] }).trades).toHaveLength(1);
  });

  it('reads a buy with no exchange rate, and one whose price was rounded', () => {
    expect(read({ lines: [boughtLine({ rate: '' })] }).trades).toHaveLength(1);
    expect(read({ lines: [boughtLine({ units: '20,000', price: '0.01', amount: '-420.00' })] }).trades[0]).toMatchObject({ units: 20000, totalHome: 420 });
  });

  it('tells joined numbers apart', () => {
    const pages = statementPages({ lines: [boughtLine()] });
    // As a PDF reader gives a rate that sits close to the tax before it.
    const joined = pages.map((page) => page.filter(({ text }) => text !== '1.5000').map((item) => (item.text === '0.00' && item.x > 440 ? { ...item, text: '0.00 1.5000', width: 41 } : item)));
    expect(readIgStatement(joined, 'demo.pdf').trades).toHaveLength(1);
  });

  it('carries on over a page', () => {
    const { trades, movements } = read({ lines, breakBefore: 1 });
    expect([trades.length, movements.length]).toEqual([1, 2]);
  });
});

describe('a statement is refused whole', () => {
  it.each<[string, StatementLine, RegExp]>([
    ['a sale that takes cash', soldLine({ amount: '-1,500.00' }), /hasn’t learnt to read: “Sold”/],
    ['a sale with its units above zero', soldLine({ units: '100' }), /“Sold”/],
    ['a sale whose total is nothing like its value', soldLine({ amount: '150.00' }), /“Sold”/],
    ['a sale with tax that isn’t a number', soldLine({ gst: 'n/a' }), /“Sold”/],
    ['a buy with its units below zero', boughtLine({ units: '-100' }), /“Bought”/],
    ['a deposit with a longer number', depositLine({ code: '6100000033' }), /“Cash In”/],
    ['a deposit that takes cash', depositLine({ amount: '-100.00' }), /“Cash In”/],
    ['a fee', paymentLine({ type: 'Exchange Fees', amount: '-0.50' }), /“Exchange Fees”/],
    ['a line with no type', paymentLine({ type: '' }), /“EFT Payment Sent”/],
    ['a buy that adds cash', boughtLine({ amount: '1,500.00' }), /“Bought”/],
    ['a buy with no units', boughtLine({ units: '' }), /“Bought”/],
    ['a buy in a currency the app can’t hold', boughtLine({ currency: 'GBP' }), /“Bought”/],
    ['a buy whose total is nothing like its value', boughtLine({ units: '900' }), /“Bought”/],
    ['a dividend taken back', dividendLine({ amount: '-15.00' }), /“Dividend”/],
    ['a dividend with units', dividendLine({ units: '100' }), /“Dividend”/],
    ['a payment with a shorter number', paymentLine({ code: '10000002' }), /“Cash Out”/],
    ['an impossible day', paymentLine({ day: '31Feb26' }), /“Cash Out”/],
  ])('for %s', (_name, line, reason) => {
    expect(() => read({ lines: [line] })).toThrow(reason);
  });

  it('when its amounts don’t reach its closing cash, or a balance on the way', () => {
    expect(() => read({ lines, closing: 6515.01 })).toThrow(/don’t add up/);
    expect(() => read({ lines: [boughtLine({ balance: '8,499.99' }), dividendLine()] })).toThrow(/don’t add up/);
  });

  it('when a heading or the closing line isn’t where it should be', () => {
    const change = (from: string, to: string) => statementPages({ lines }).map((page) => page.map((item) => (item.text === from ? { ...item, text: to } : item)));
    expect(() => readIgStatement(change('Quantity', 'Amount'), 'demo.pdf')).toThrow(/laid out/);
    expect(() => readIgStatement(change('Balance', 'Total'), 'demo.pdf')).toThrow(/laid out/);
    expect(() => readIgStatement(change('Account No. D****', 'Account'), 'demo.pdf')).toThrow(/laid out/);
  });

  it('when it also has cash in another currency', () => {
    const pages = statementPages({ lines });
    pages[1]?.push({ text: 'USD ACCOUNT ACTIVITY', x: 30, y: 300, width: 100 });
    expect(() => readIgStatement(pages, 'demo.pdf')).toThrow(/laid out/);
  });

  it('when it is some other PDF', () => {
    expect(() => readIgStatement([[{ text: 'Trade history', x: 30, y: 700, width: 60 }]], 'TradeHistory.pdf')).toThrow(/TradeHistory.pdf isn’t one.*download the CSV/);
  });
});

describe('a PDF file', () => {
  const open = (contents: string, name = 'demo.pdf') => openImportFile(new File([contents], name), '2026-01-31');

  it('is read like any other, whatever its name', async () => {
    expect(await open(makePdf(statementPages({ lines, breakBefore: 2 })), 'statement')).toEqual(read({ lines }));
  });
  it('says so when it is damaged', async () => {
    await expect(open('%PDF-1.4\nnothing else')).rejects.toThrow(/couldn’t be read/);
  });
});
