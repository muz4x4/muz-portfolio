import { INBOX_COLUMNS, readInboxRow, type InboxStatement } from '../imports';
import type { DriveSheet, SheetRows } from './driveSheet';

export const INBOX_SHEET = { name: 'Statement inbox', role: 'inbox', columns: INBOX_COLUMNS } as const;

export interface InboxContents {
  statements: InboxStatement[];
  /** The keys of rows that failed a check, so nothing on them can be used. */
  unreadable: string[];
}

/** The sheet that an assistant puts broker statements in, one a row. `statementLoader.ts` decides what to load. */
export interface StatementInbox {
  /** Null if there is no sheet. */
  look(): Promise<InboxContents | null>;
  /** Makes the sheet, unless one of the user's devices already has. */
  create(): Promise<InboxContents>;
  isWorking(): boolean;
  forget(): void;
}

export function createStatementInbox(sheet: DriveSheet): StatementInbox {
  return {
    isWorking: sheet.isWorking,
    forget: sheet.forget,
    async look() {
      const rows = await sheet.look();
      return rows && readRows(rows);
    },
    create: async () => readRows(await sheet.create()),
  };
}

async function readRows(rows: SheetRows): Promise<InboxContents> {
  const contents: InboxContents = { statements: [], unreadable: [] };
  for (const row of rows) {
    const statement = await readInboxRow(row);
    if (statement && row['checksum']) contents.statements.push({ checksum: row['checksum'], statement });
    else contents.unreadable.push(row['key']?.slice(0, 80) || 'A row with no key');
  }
  return contents;
}
