import type { Timestamp } from '../domain';

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOADS = 'https://www.googleapis.com/upload/drive/v3/files';
const ABOUT = 'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress)';
const FOLDER_TYPE = 'application/vnd.google-apps.folder';
const SHEET_TYPE = 'application/vnd.google-apps.spreadsheet';
const SEALED_TYPE = 'application/octet-stream';
const FILE_FIELDS = 'id,name,md5Checksum,size,createdTime,appProperties';
const APP = 'muz-portfolio';
const TIMEOUT = 30_000;
/** On top of that, for a slow connection: characters a millisecond. */
const SLOWEST = 20;

/** `device` is one device's copy for syncing, `history` the daily prices they share, `inbox` the sheet that statements arrive in, `insights` the sheet that market summaries arrive in, `summary` the text an assistant may read, `wishes` what the user wants in those summaries, and `folder` holds the rest. */
/** Google Sheets that an assistant fills in. */
export type SheetRole = 'inbox' | 'insights';
/** Plain text that an assistant reads. */
export type TextRole = 'summary' | 'wishes';
export type DriveFileRole = 'backup' | 'device' | 'history' | 'folder' | SheetRole | TextRole;

const isText = (role: DriveFileRole): role is TextRole => role === 'summary' || role === 'wishes';

export interface DriveFile {
  id: string;
  name: string;
  role: DriveFileRole;
  /** For a `device` file, which device writes it. */
  deviceId: string | null;
  /** Changes only when the contents do. */
  checksum: string;
  size: number;
  createdAt: Timestamp;
  /** A backup the app made by itself. Later changes on the same day replace it. */
  isAutomatic: boolean;
}

export type DriveProblem = 'signed-out' | 'unreachable' | 'full' | 'gone' | 'busy' | 'refused';

export class DriveError extends Error {
  override name = 'DriveError';
  constructor(readonly reason: DriveProblem) {
    super(`Google Drive: ${reason}`);
  }
}

/** The app's own files in the user's Google Drive. It can't see any others. */
export interface GoogleDrive {
  /** Every file the app has made, in one small request. */
  list(): Promise<DriveFile[]>;
  /** A known size allows a large file longer to arrive. */
  read(fileId: string, size?: number): Promise<string>;
  /** Everything but what an assistant reads is encrypted, so only that is marked as text. */
  create(file: { name: string; role: Exclude<DriveFileRole, 'folder' | SheetRole>; deviceId?: string; isAutomatic?: boolean; text: string }, folderId: string): Promise<DriveFile>;
  createFolder(name: string): Promise<DriveFile>;
  /** Makes a Google Sheet that holds the rows of a CSV file. */
  createSheet(file: { name: string; role: SheetRole; csv: string }, folderId: string): Promise<DriveFile>;
  /** The rows of a sheet's first tab, as CSV. */
  readSheet(fileId: string): Promise<string>;
  replace(fileId: string, text: string, type?: 'text/plain'): Promise<DriveFile>;
  /** Moves it to the Drive bin, where Google keeps it for 30 days. */
  bin(fileId: string): Promise<void>;
  /** False if it was deleted or is in the Drive bin, where writing to it still works but nothing lists it. */
  isThere(fileId: string): Promise<boolean>;
  /** The address of the signed-in account. */
  email(): Promise<string | null>;
}

/** `getToken` gives null when signed out. */
export function createGoogleDrive(getToken: () => string | null): GoogleDrive {
  async function send(url: string, options: RequestInit = {}, size = 0): Promise<Response> {
    const token = getToken();
    if (!token) throw new DriveError('signed-out');
    let response: Response;
    try {
      response = await fetch(url, {
        ...options,
        headers: { ...options.headers, Authorization: `Bearer ${token}` },
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
        signal: AbortSignal.timeout(TIMEOUT + Math.ceil(size / SLOWEST)),
      });
    } catch {
      throw new DriveError('unreachable');
    }
    if (response.ok) return response;
    throw new DriveError(await problemIn(response));
  }

  const readFile = async (response: Response) => toFile(await whole(response.json()));

  /** Sends a file's details and its contents in one request. */
  async function upload(details: object, contents: string, contentType: string): Promise<DriveFile> {
    const edge = `part-${crypto.randomUUID()}`;
    const body = [
      `--${edge}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(details),
      `--${edge}`, `Content-Type: ${contentType}`, '', contents,
      `--${edge}--`,
    ].join('\r\n');
    return readFile(await send(`${UPLOADS}?uploadType=multipart&fields=${FILE_FIELDS}`, {
      method: 'POST', body, headers: { 'Content-Type': `multipart/related; boundary=${edge}` },
    }, body.length));
  }

  return {
    async list() {
      const query = new URLSearchParams({
        q: `appProperties has { key='app' and value='${APP}' } and trashed=false`,
        fields: `files(${FILE_FIELDS})`,
        orderBy: 'createdTime desc',
        pageSize: '100',
      });
      const { files } = (await whole((await send(`${FILES}?${query}`)).json())) as { files?: unknown[] };
      return (files ?? []).map(toFile);
    },
    read: async (fileId, size) => whole((await send(`${FILES}/${encodeURIComponent(fileId)}?alt=media`, {}, size)).text()),
    create: ({ name, role, deviceId, isAutomatic, text }, folderId) => upload({
      name,
      parents: [folderId],
      mimeType: isText(role) ? 'text/plain' : SEALED_TYPE,
      appProperties: { app: APP, role, ...(deviceId ? { device: deviceId } : {}), ...(isAutomatic ? { automatic: 'yes' } : {}) },
    }, text, isText(role) ? 'text/plain; charset=UTF-8' : SEALED_TYPE),
    createSheet: ({ name, role, csv }, folderId) => upload(
      { name, parents: [folderId], mimeType: SHEET_TYPE, appProperties: { app: APP, role } }, csv, 'text/csv; charset=UTF-8',
    ),
    readSheet: async (fileId) => whole((await send(`${FILES}/${encodeURIComponent(fileId)}/export?mimeType=text%2Fcsv`)).text()),
    createFolder: async (name) => readFile(await send(`${FILES}?fields=${FILE_FIELDS}`, {
      method: 'POST',
      body: JSON.stringify({ name, mimeType: FOLDER_TYPE, appProperties: { app: APP, role: 'folder' } }),
      headers: { 'Content-Type': 'application/json' },
    })),
    replace: async (fileId, text, type) => readFile(await send(`${UPLOADS}/${encodeURIComponent(fileId)}?uploadType=media&fields=${FILE_FIELDS}`, {
      method: 'PATCH', body: text, headers: { 'Content-Type': type ? `${type}; charset=UTF-8` : SEALED_TYPE },
    }, text.length)),
    async bin(fileId) {
      await send(`${FILES}/${encodeURIComponent(fileId)}?fields=id`, {
        method: 'PATCH', body: JSON.stringify({ trashed: true }), headers: { 'Content-Type': 'application/json' },
      });
    },
    async isThere(fileId) {
      try {
        const { trashed } = (await whole((await send(`${FILES}/${encodeURIComponent(fileId)}?fields=trashed`)).json())) as { trashed?: boolean };
        return trashed !== true;
      } catch (error) {
        if (error instanceof DriveError && error.reason === 'gone') return false;
        throw error;
      }
    },
    async email() {
      const { user } = (await whole((await send(ABOUT)).json())) as { user?: { emailAddress?: unknown } };
      return typeof user?.emailAddress === 'string' ? user.emailAddress : null;
    },
  };
}

/** The rest of an answer. If the connection drops part-way, that says nothing about the file. */
function whole<T>(answer: Promise<T>): Promise<T> {
  return answer.catch(() => {
    throw new DriveError('unreachable');
  });
}

function toFile(value: unknown): DriveFile {
  const file = value as { id: string; name: string; md5Checksum?: string; size?: string; createdTime?: string; appProperties?: Record<string, string> };
  return {
    id: file.id,
    name: file.name,
    role: (file.appProperties?.['role'] ?? 'backup') as DriveFileRole,
    deviceId: file.appProperties?.['device'] ?? null,
    checksum: file.md5Checksum ?? '',
    size: Number(file.size ?? 0),
    createdAt: Date.parse(file.createdTime ?? '') || 0,
    isAutomatic: file.appProperties?.['automatic'] === 'yes',
  };
}

async function problemIn(response: Response): Promise<DriveProblem> {
  if (response.status === 401) return 'signed-out';
  if (response.status === 404) return 'gone';
  if (response.status === 429 || response.status >= 500) return 'busy';
  const text = await response.text().catch(() => '');
  if (text.includes('storageQuotaExceeded')) return 'full';
  if (/rateLimitExceeded|userRateLimitExceeded/.test(text)) return 'busy';
  return 'refused';
}
