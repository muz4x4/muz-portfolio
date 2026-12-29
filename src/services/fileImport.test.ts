import { beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_PORTFOLIO } from '../domain';
import type * as Imports from '../imports';
import { accountFingerprint, tradeFromSlip, type Slip, type SlipPicture, type StatementFile } from '../imports';
import { openFiles, type FileQuestions } from './fileImport';
import type { MarketData } from './marketData';

/** Stands in for reading a PDF: the file's name says whose statement it is. */
vi.mock('../imports', async (original) => ({ ...(await original<typeof Imports>()), openImportFile: async (file: File) => statementOf(file.name), readSlips: async (files: File[]) => files.map(({ name }) => pictureOf(name)) }));

const statementOf = (account: string): StatementFile =>
  ({ kind: 'broker-statement', account, printedAt: Date.UTC(2026, 0, 5), printedOn: '2026-01-06', opening: 100, closing: 100, trades: [], movements: [] });
const SLIP: Slip = { stock: 'Demo Company One', entry: { side: 'buy', units: '100', priceEach: '10', totalHome: '1500', date: '2026-01-05', reference: 'DEMO1:1000001~1001' }, time: null, doubts: [], lines: { first: 0, last: 1 } };
const TRADE = tradeFromSlip({ stock: 'Demo Company One', side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: 'DEMO1:1000001~1001' }, SLIP);
/** Stands in for reading a screenshot, going by its name too. */
const pictureOf = (fileName: string): SlipPicture => (fileName === 'slip.png' ? { fileName, slip: SLIP, picture: 'data:,' } : { fileName, problem: 'It isn’t a trade.' });
const picture = (name: string) => new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], name);
const rates = {} as MarketData['rates'];
const confirm = vi.fn<FileQuestions['confirm']>();
const checkSlips = vi.fn<FileQuestions['checkSlips']>();
const open = (files: File[], accepted: string[] = []) => openFiles(files, EMPTY_PORTFOLIO, rates, { accepted, confirm, checkSlips });
const load = (names: string[], accepted?: string[]) => open(names.map((name) => new File([], name)), accepted);

beforeEach(() => {
  confirm.mockReset();
  checkSlips.mockReset();
});

it('asks once about an account it hasn’t seen, however many statements it has', async () => {
  confirm.mockResolvedValue(true);
  await load(['Demo, D1', 'Demo, D1']);
  expect(confirm.mock.calls).toEqual([[{ account: 'Demo, D1', statements: 2, isAnother: false }, await accountFingerprint('Demo, D1')]]);
});

it('doesn’t ask about an account already agreed to, and says when another turns up', async () => {
  confirm.mockResolvedValue(false);
  const opened = await load(['Demo, D1', 'Demo, D2'], [await accountFingerprint('Demo, D1')]);
  expect(confirm.mock.calls.map(([question]) => question)).toEqual([{ account: 'Demo, D2', statements: 1, isAnother: true }]);
  expect(opened?.contents.warnings.join()).toContain('1 statement was left out');
});

it('loads nothing when the only account is refused', async () => {
  confirm.mockResolvedValue(false);
  await expect(load(['Demo, D1'])).rejects.toThrow('Nothing was loaded');
});

it('loads only the trades the user approves from screenshots, beside any other files', async () => {
  confirm.mockResolvedValue(true);
  checkSlips.mockResolvedValue([TRADE]);
  const opened = await open([picture('slip.png'), new File([], 'Demo, D1'), picture('holiday.png')]);
  expect(checkSlips.mock.calls[0]?.[0].map(({ fileName }) => fileName)).toEqual(['slip.png', 'holiday.png']);
  expect(opened?.contents).toMatchObject({ slips: [TRADE], statements: { closing: 100 } });
  expect(opened?.stocks.map(({ name }) => name)).toEqual(['Demo Company One']);
});

it('loads nothing when the user cancels, leaves every trade out, or no screenshot is a trade', async () => {
  checkSlips.mockResolvedValue(null);
  expect(await open([picture('slip.png')])).toBeNull();
  checkSlips.mockResolvedValue([]);
  await expect(open([picture('slip.png')])).rejects.toThrow('left every trade out');
  await expect(open([picture('holiday.png')])).rejects.toThrow('can’t be used. It isn’t a trade.');
});
