import { DriveError, type DriveFile, type TextRole } from '../backup';
import { wordsFor } from './driveProblems';
import type { ApartParts } from './driveSheet';

/** One plain text file in the user's Drive, for an assistant to read. Unlike the backups there, it isn't encrypted. */
export interface DriveText {
  /** Null if there is none. */
  read(): Promise<string | null>;
  write(text: string): Promise<void>;
  /** Moves every copy to the Drive bin. */
  remove(): Promise<void>;
  isWorking(): boolean;
  forget(): void;
}

export function createDriveText({ drive, folder, prepare, onSignedOut }: ApartParts, { name, role }: { name: string; role: TextRole }): DriveText {
  /** Perhaps too new for a list of files made a moment ago. */
  let fileId: string | null = null;
  let isWorking = false;

  const copiesIn = (files: readonly DriveFile[]) => files.filter((file) => file.role === role).sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));
  const find = async (files: readonly DriveFile[]) => copiesIn(files)[0]?.id ?? (await folder.stillThere(fileId));

  async function run<T>(work: () => Promise<T>): Promise<T> {
    isWorking = true;
    try {
      await prepare();
      return await work();
    } catch (error) {
      if (!(error instanceof DriveError)) throw error;
      if (error.reason === 'signed-out') await onSignedOut(error);
      throw new Error(wordsFor(error.reason), { cause: error });
    } finally {
      isWorking = false;
    }
  }

  return {
    isWorking: () => isWorking,
    read: () => run(async () => {
      fileId = await find(await drive.list());
      return fileId === null ? null : drive.read(fileId);
    }),
    write: (text) => run(async () => {
      const files = await drive.list();
      const id = await find(files);
      fileId = (id ? await drive.replace(id, text, 'text/plain') : await drive.create({ name, role, text }, await folder.idIn(files))).id;
    }),
    remove: () => run(async () => {
      const listed = copiesIn(await drive.list()).map(({ id }) => id);
      const recent = await folder.stillThere(fileId);
      for (const id of new Set([...listed, ...(recent ? [recent] : [])])) await drive.bin(id);
      fileId = null;
    }),
    forget() {
      fileId = null;
    },
  };
}
