import { expect, it } from 'vitest';
import { readCsv } from './csv';
import { readIgStatement } from './igStatement';
import { accountFingerprint, INBOX_COLUMNS, toInboxRow } from './inboxRow';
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
