import { describe, expect, it } from 'vitest';
import { readCsv } from './csv';
import { readIgStatement } from './igStatement';
import { accountFingerprint, INBOX_COLUMNS, readInboxRow, toInboxRow } from './inboxRow';
import { boughtLine, dividendLine, soldLine, statementPages } from './testing';

const statement = readIgStatement(statementPages({ lines: [boughtLine(), soldLine(), dividendLine()] }), 'demo.pdf');

it('holds one whole statement, with a checksum of its contents', async () => {
  const row = await toInboxRow(statement);
  expect(row).toMatchObject({ version: '1', key: 'ig-statement:2026-01-09' });
  const contents = JSON.parse(row.contents) as typeof statement;
  expect(contents).toEqual({ ...statement, account: expect.stringMatching(/^sha256:[0-9a-f]{64}$/) as string });
  // One read from the inbox already holds the fingerprint, which stays the same.
  expect((await toInboxRow(contents)).contents).toBe(row.contents);
  expect(row.checksum).toMatch(/^sha256:[0-9a-f]{64}$/);
  expect(await toInboxRow(statement)).toEqual(row);
  expect((await toInboxRow({ ...statement, closing: 1 })).checksum).not.toBe(row.checksum);
});

it('knows an account whether or not its holder has a title', async () => {
  const plain = await accountFingerprint('Demo Holder 1 Demo Street, account D****');
  expect(await accountFingerprint('MR Demo  Holder 1 Demo Street, account D****')).toBe(plain);
  expect(await accountFingerprint('Demo Holder 1 Demo Street, account E****')).not.toBe(plain);
});

it('comes back whole from the way Google Sheets writes a cell', async () => {
  const contents = '{"demo":true,"opening":1000.10,"date":"2026-01-05","note":"Demo & Co’s “test”, 100%","reference":"1001~1001"}';
  const { rows } = readCsv(`${INBOX_COLUMNS.join(',')}\r\n1,demo-1,"${contents.replaceAll('"', '""')}",sha256:00`);
  expect(rows).toEqual([{ version: '1', key: 'demo-1', contents, checksum: 'sha256:00' }]);
});

describe('reading a row that anyone could have written', () => {
  /** A row whose checksum is right, so only the contents can give it away. */
  async function altered(change: (contents: any) => unknown) { // eslint-disable-line @typescript-eslint/no-explicit-any
    const contents = JSON.parse((await toInboxRow(statement)).contents) as Record<string, unknown>;
    change(contents);
    const text = JSON.stringify(contents);
    const digest = [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map((byte) => byte.toString(16).padStart(2, '0')).join('');
    return readInboxRow({ version: '1', key: 'ig-statement:2026-01-09', contents: text, checksum: `sha256:${digest}` });
  }

  it('takes back exactly what the app’s own reader gave', async () => {
    const row = await toInboxRow(statement);
    expect(await readInboxRow(row)).toEqual(JSON.parse(row.contents));
    expect(await altered(() => undefined)).toEqual(JSON.parse(row.contents));
  });

  it('refuses a wrong version, key or checksum, and what isn’t a statement', async () => {
    const row = await toInboxRow(statement);
    for (const wrong of [{ version: '2' }, { key: 'ig-statement:2026-01-08' }, { checksum: 'sha256:00' }, { contents: `${row.contents} ` }, { contents: '' }]) {
      expect(await readInboxRow({ ...row, ...wrong })).toBeNull();
    }
    expect(await readInboxRow({})).toBeNull();
    expect(await readInboxRow({ version: '1', key: 'demo-1', contents: '{"demo":true}', checksum: await accountFingerprint('{"DEMO":TRUE}') })).toBeNull();
  });

  it.each<[string, (contents: any) => unknown]>([ // eslint-disable-line @typescript-eslint/no-explicit-any
    ['units that aren’t a number', (c) => (c.trades[0].units = '100')],
    ['units changed', (c) => (c.trades[0].units = 101)],
    ['a total changed', (c) => (c.trades[0].totalHome = 1)],
    ['a cash line changed', (c) => (c.movements[0].amount = 99)],
    ['a line taken out', (c) => c.movements.pop()],
    ['closing cash that doesn’t follow', (c) => (c.closing += 1)],
    ['a side nobody knows', (c) => (c.trades[0].side = 'opening')],
    ['a currency nobody knows', (c) => (c.trades[0].currency = 'XXX')],
    ['a date after it was printed', (c) => (c.trades[0].date = '2026-02-01')],
    ['a reference that isn’t one', (c) => (c.trades[0].reference = 'x')],
    ['a name in place of the account’s fingerprint', (c) => (c.account = 'Demo Holder')],
    ['a print time far from its date', (c) => (c.printedAt += 1e10)],
  ])('refuses %s', async (_name, change) => {
    expect(await altered(change)).toBeNull();
  });
});
