import { createInstrument, EMPTY_PORTFOLIO, type Portfolio } from '../domain';
import { readInboxRow, toInboxRow, type InboxStatement } from '../imports';
import { readIgStatement } from '../imports/igStatement';
import { statementPages, type MadeUpStatement } from '../imports/testing';

export { boughtLine, depositLine, dividendLine, soldLine, type MadeUpStatement } from '../imports/testing';

const stock = createInstrument('stock', 'DEMA', 'Demo Company One', 'USD');

/** A$10,000 put in, with the broker's records loaded up to 4 January. */
export const PORTFOLIO_BEFORE_STATEMENTS: Portfolio = {
  ...EMPTY_PORTFOLIO, instruments: { [stock.id]: stock }, watchlist: [stock.id], brokerNames: { 'Demo Company One': stock.id }, cashFileOn: '2026-01-04',
  movements: [{ id: 'in', kind: 'money-in', amount: 10_000, date: '2026-01-02', note: 'Bank Deposit', reference: '11', source: 'file', enteredAt: 1 }],
};

/** A made-up statement as it comes out of the inbox, through the same checks as a real one. */
export async function inboxStatement(source: MadeUpStatement): Promise<InboxStatement> {
  const row = await toInboxRow(readIgStatement(statementPages(source), 'demo.pdf'));
  const statement = await readInboxRow(row);
  if (!statement) throw new Error('The made-up row was refused.');
  return { checksum: row.checksum, statement };
}
