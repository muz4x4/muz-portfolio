import type { DriveFile, GoogleDrive } from '../backup';

const FOLDER = 'Muz Portfolio';

/** The app's folder in the user's Drive, made when first needed. */
export interface DriveFolder {
  idIn(files: readonly DriveFile[]): Promise<string>;
  /** Gives back the id only if the file is still there. One made a moment ago can be missing from a list, but so is one the user has deleted. */
  stillThere(id: string | null): Promise<string | null>;
  forget(): void;
}

export function createDriveFolder(drive: GoogleDrive): DriveFolder {
  let folderId: string | null = null;
  const stillThere = async (id: string | null) => (id !== null && (await drive.isThere(id)) ? id : null);

  return {
    stillThere,
    async idIn(files) {
      const oldest = files.filter(({ role }) => role === 'folder').sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1))[0];
      if (!oldest) folderId = await stillThere(folderId);
      folderId = oldest?.id ?? folderId ?? (await drive.createFolder(FOLDER)).id;
      return folderId;
    },
    forget() {
      folderId = null;
    },
  };
}
