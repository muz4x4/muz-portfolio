import { beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_PORTFOLIO } from '../domain';
import type * as Imports from '../imports';
import { accountFingerprint, type StatementFile } from '../imports';
import { openFiles, type KnownAccounts } from './fileImport';
import type { MarketData } from './marketData';

/** Stands in for reading a PDF: the file's name says whose statement it is. */
vi.mock('../imports', async (original) => ({ ...(await original<typeof Imports>()), openImportFile: async (file: File) => statementOf(file.name) }));

const statementOf = (account: string): StatementFile =>
  ({ kind: 'broker-statement', account, printedAt: Date.UTC(2026, 0, 5), printedOn: '2026-01-06', opening: 100, closing: 100, trades: [], movements: [] });
const rates = {} as MarketData['rates'];
const confirm = vi.fn<KnownAccounts['confirm']>();
const load = (names: string[], accepted: string[] = []) => openFiles(names.map((name) => new File([], name)), EMPTY_PORTFOLIO, rates, { accepted, confirm });

beforeEach(() => confirm.mockReset());

it('asks once about an account it hasn’t seen, however many statements it has', async () => {
  confirm.mockResolvedValue(true);
  await load(['Demo, D1', 'Demo, D1']);
  expect(confirm.mock.calls).toEqual([[{ account: 'Demo, D1', statements: 2, isAnother: false }, await accountFingerprint('Demo, D1')]]);
});

it('doesn’t ask about an account already agreed to, and says when another turns up', async () => {
  confirm.mockResolvedValue(false);
  const { contents } = await load(['Demo, D1', 'Demo, D2'], [await accountFingerprint('Demo, D1')]);
  expect(confirm.mock.calls.map(([question]) => question)).toEqual([{ account: 'Demo, D2', statements: 1, isAnother: true }]);
  expect(contents.warnings.join()).toContain('1 statement was left out');
});

it('loads nothing when the only account is refused', async () => {
  confirm.mockResolvedValue(false);
  await expect(load(['Demo, D1'])).rejects.toThrow('Nothing was loaded');
});
