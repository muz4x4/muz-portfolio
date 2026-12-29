import { DriveError, type DriveFile, type DriveProblem, type GoogleDrive, type SheetRole } from '../backup';
import { readCsv } from '../imports';
import type { DriveFolder } from './driveFolder';
import { wordsFor } from './driveProblems';

export type SheetRows = Record<string, string>[];

/**
 * A Google Sheet that the app makes in the user's Drive, so an assistant they have chosen can pass it
 * something, one a row. The app can only see files it made, so the sheet has to start here.
 * It isn't encrypted, and nothing in it is trusted.
 */
export interface DriveSheet {
  /** Null if there is no sheet. */
  look(): Promise<SheetRows | null>;
  /** Makes the sheet, unless one of the user's devices already has. */
  create(): Promise<SheetRows>;
  isWorking(): boolean;
  forget(): void;
}

/** What any file that isn't part of the sync needs. */
export interface ApartParts {
  drive: GoogleDrive;
  folder: DriveFolder;
  /** Fails with words for the user if Drive can't be used. */
  prepare(): Promise<void>;
  onSignedOut(error: DriveError): Promise<void>;
}

export function createDriveSheet({ drive, folder, prepare, onSignedOut }: ApartParts, { name, role, columns }: { name: string; role: SheetRole; columns: readonly string[] }): DriveSheet {
  /** Perhaps too new for a list of files made a moment ago. */
  let sheetId: string | null = null;
  let isWorking = false;

  async function find(files: readonly DriveFile[]): Promise<string | null> {
    const [oldest] = files.filter((file) => file.role === role).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
    sheetId = oldest?.id ?? (await folder.stillThere(sheetId));
    return sheetId;
  }

  const read = async (id: string) => readCsv(await drive.readSheet(id)).rows;

  /** Problems stay on the sheet's own screen, because syncing still works without it. */
  async function run<T>(work: () => Promise<T>): Promise<T> {
    isWorking = true;
    try {
      await prepare();
      return await work();
    } catch (error) {
      if (!(error instanceof DriveError)) throw error;
      if (error.reason === 'signed-out') await onSignedOut(error);
      throw new Error(sheetWordsFor(error.reason), { cause: error });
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
      const id = (await find(files)) ?? (await drive.createSheet({ name, role, csv: columns.join(',') }, await folder.idIn(files))).id;
      sheetId = id;
      return read(id);
    }),
    forget() {
      sheetId = null;
    },
  };
}

function sheetWordsFor(reason: DriveProblem): string {
  if (reason === 'refused') return 'Google Drive refused to open or make the sheet.';
  if (reason === 'gone') return 'The sheet was removed from your Drive. Check again.';
  if (reason === 'busy') return 'Google Drive is busy. Try again in a minute.';
  return wordsFor(reason);
}
