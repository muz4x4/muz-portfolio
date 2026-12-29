import { DriveError, type DriveFile, type GoogleDrive } from '../backup';
import type { Portfolio, Timestamp } from '../domain';
import type { ChoiceStore } from './choices';
import type { DriveFolder } from './driveFolder';
import { textOf, wordsFor } from './driveProblems';
import type { DriveState } from './driveState';
import type { PortfolioStore } from './portfolioStore';
import { createStore, type Store } from './store';

const NAME = 'Portfolio summary.txt';
/** Prices always move, so without a change of the user's own it is only refreshed this often. */
const REFRESH_EVERY = 60 * 60_000;
/** How long to wait for prices after the app opens, before saying one is missing. */
const PRICES_BY = 60_000;

/** The summary's file in the user's Drive. Unlike everything else the app keeps there, it isn't encrypted. */
export interface SummaryFile {
  write(text: string): Promise<void>;
  /** Moves every copy to the Drive bin. */
  remove(): Promise<void>;
  isWorking(): boolean;
  forget(): void;
}

interface FileParts {
  drive: GoogleDrive;
  folder: DriveFolder;
  /** Fails with words for the user if Drive can't be used. */
  prepare(): Promise<void>;
  onSignedOut(error: DriveError): Promise<void>;
}

export function createSummaryFile({ drive, folder, prepare, onSignedOut }: FileParts): SummaryFile {
  /** Perhaps too new for a list of files made a moment ago. */
  let fileId: string | null = null;
  let isWorking = false;

  const summariesIn = (files: readonly DriveFile[]) => files.filter(({ role }) => role === 'summary').sort((a, b) => a.createdAt - b.createdAt || (a.id < b.id ? -1 : 1));

  async function run(work: () => Promise<void>): Promise<void> {
    isWorking = true;
    try {
      await prepare();
      await work();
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
    write: (text) => run(async () => {
      const files = await drive.list();
      const id = summariesIn(files)[0]?.id ?? (await folder.stillThere(fileId));
      fileId = (id ? await drive.replace(id, text, 'text/plain') : await drive.create({ name: NAME, role: 'summary', text }, await folder.idIn(files))).id;
    }),
    remove: () => run(async () => {
      const listed = summariesIn(await drive.list()).map(({ id }) => id);
      const recent = await folder.stillThere(fileId);
      for (const id of new Set([...listed, ...(recent ? [recent] : [])])) await drive.bin(id);
      fileId = null;
    }),
    forget() {
      fileId = null;
    },
  };
}

export interface SummaryState {
  /** When this device last wrote it. Null until it has, and once it is turned off. */
  writtenAt: Timestamp | null;
  problem: string | null;
}

/** Keeps the summary up to date while the user has it turned on, and takes it away when they turn it off. */
export interface SharedSummary {
  state: Store<SummaryState>;
  /** Exactly what would be shared now. */
  preview(): string;
  setOn(isOn: boolean): void;
}

interface Parts {
  file: SummaryFile;
  driveState: Store<DriveState>;
  portfolio: PortfolioStore;
  choices: ChoiceStore;
  /** The summary now, and whether every holding has a price. */
  write(): { text: string; isComplete: boolean };
  now?: () => Timestamp;
}

export function createSharedSummary({ file, driveState, portfolio, choices, write, now = Date.now }: Parts): SharedSummary {
  const state = createStore<SummaryState>({ writtenAt: null, problem: null });
  const openedAt = now();
  let written: Portfolio | null = null;
  /** Whether a copy could be left from before. Only if the user has ever turned this on, here or on another device. */
  let mayRemain = 'summary shared' in choices.records();
  let isBusy = false;

  async function keepUp(): Promise<void> {
    const { stage, status } = driveState.get();
    if (stage === 'off') {
      written = null;
      state.set({ writtenAt: null, problem: null });
    }
    if (isBusy || stage !== 'on' || status !== 'synced') return;
    isBusy = true;
    try {
      if (choices.get().sharesSummary) await refresh();
      else if (mayRemain) await clear();
    } catch (error) {
      state.set({ ...state.get(), problem: textOf(error) });
    } finally {
      isBusy = false;
    }
    // Turned on or off meanwhile.
    if (state.get().problem === null && choices.get().sharesSummary !== mayRemain) void keepUp();
  }

  async function refresh(): Promise<void> {
    mayRemain = true;
    const data = portfolio.get().portfolio;
    const { writtenAt } = state.get();
    if (data === written && writtenAt !== null && now() - writtenAt < REFRESH_EVERY) return;
    const { text, isComplete } = write();
    if (!isComplete && now() - openedAt < PRICES_BY) return;
    await file.write(text);
    written = data;
    state.set({ writtenAt: now(), problem: null });
  }

  async function clear(): Promise<void> {
    await file.remove();
    mayRemain = false;
    written = null;
    state.set({ writtenAt: null, problem: null });
  }

  // Only after a sync, so what is written includes the other devices' changes, and so does the choice itself.
  driveState.subscribe(() => void keepUp());

  return {
    state,
    preview: () => write().text,
    setOn(isOn) {
      choices.change({ sharesSummary: isOn });
      state.set({ ...state.get(), problem: null });
      void keepUp();
    },
  };
}
