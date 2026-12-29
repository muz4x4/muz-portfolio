import { DriveError, type DriveFile, type GoogleDrive } from '../backup';
import { INBOX_COLUMNS, readCsv, readInboxRow, type InboxStatement } from '../imports';
import type { DriveFolder } from './driveFolder';
import { DRIVE_PROBLEMS, STATUS_PROBLEMS } from './driveProblems';

const NAME = 'Statement inbox';
const HEADINGS = INBOX_COLUMNS.join(',');

export interface InboxContents {
  statements: InboxStatement[];
  /** The keys of rows that failed a check, so nothing on them can be used. */
  unreadable: string[];
}

/**
 * A Google Sheet that the app makes, so an assistant the user has chosen can pass it broker
 * statements, one a row. The app can only see files it made, so the sheet has to start here.
 * It isn't encrypted, and nothing in it is trusted. `statementLoader.ts` decides what to load.
 */
export interface StatementInbox {
  /** Null if there is no sheet. */
  look(): Promise<InboxContents | null>;
  /** Makes the sheet, unless one of the user's devices already has. */
  create(): Promise<InboxContents>;
  isWorking(): boolean;
  forget(): void;
}

interface Parts {
  drive: GoogleDrive;
  folder: DriveFolder;
  /** Fails with words for the user if Drive can't be used. */
  prepare(): Promise<void>;
  onSignedOut(error: DriveError): Promise<void>;
}

export function createStatementInbox({ drive, folder, prepare, onSignedOut }: Parts): StatementInbox {
  /** Perhaps too new for a list of files made a moment ago. */
  let sheetId: string | null = null;
  let isWorking = false;

  async function find(files: readonly DriveFile[]): Promise<string | null> {
    const [oldest] = files.filter(({ role }) => role === 'inbox').sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    sheetId = oldest?.id ?? (await folder.stillThere(sheetId));
    return sheetId;
  }

  async function read(id: string): Promise<InboxContents> {
    const { rows } = readCsv(await drive.readSheet(id));
    const contents: InboxContents = { statements: [], unreadable: [] };
    for (const row of rows) {
      const statement = await readInboxRow(row);
      if (statement && row['checksum']) contents.statements.push({ checksum: row['checksum'], statement });
      else contents.unreadable.push(row['key']?.slice(0, 80) || 'A row with no key');
    }
    return contents;
  }

  /** Problems stay on the inbox's own screen, because syncing still works without it. */
  async function run<T>(work: () => Promise<T>): Promise<T> {
    isWorking = true;
    try {
      await prepare();
      return await work();
    } catch (error) {
      if (!(error instanceof DriveError)) throw error;
      if (error.reason === 'signed-out') await onSignedOut(error);
      throw new Error(wordsFor(error), { cause: error });
    } finally {
      isWorking = false;
    }
  }

  return {
    isWorking: () => isWorking,
    look: () => run(async () => {
      const id = await find(await drive.list());
      return id === null ? null : read(id);
    }),
    create: () => run(async () => {
      const files = await drive.list();
      const id = (await find(files)) ?? (await drive.createSheet({ name: NAME, role: 'inbox', csv: HEADINGS }, await folder.idIn(files))).id;
      sheetId = id;
      return read(id);
    }),
    forget() {
      sheetId = null;
    },
  };
}

function wordsFor({ reason }: DriveError): string {
  if (reason === 'signed-out') return STATUS_PROBLEMS['sign-in'] ?? '';
  if (reason === 'unreachable') return STATUS_PROBLEMS.offline ?? '';
  if (reason === 'refused') return 'Google Drive refused to open or make the sheet.';
  if (reason === 'gone') return 'The sheet was removed from your Drive. Check again.';
  if (reason === 'busy') return 'Google Drive is busy. Try again in a minute.';
  return DRIVE_PROBLEMS[reason];
}
