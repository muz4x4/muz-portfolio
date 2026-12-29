import type { Timestamp } from '../domain';
import type { SettingsStore, UnfinishedBackup } from '../storage';
import type { OnStep } from './driveState';
import { createStore, type Store } from './store';

/**
 * Remembers a backup that has begun, so leaving or closing the app part way is noticed. Nothing counts
 * as backed up until it ends, and only one that has really ended is forgotten.
 */
export interface UnfinishedBackups {
  /** A file waiting for "Did it save?", or a Drive backup that was cut off when the app last closed. */
  state: Store<UnfinishedBackup | null>;
  /** The file is about to be handed over. Not awaited, because an iPhone opens the share sheet only straight after a tap. */
  beginFile(madeAt: Timestamp): void;
  /** Runs a Drive backup. If it fails while the app is out of sight, it still counts as unfinished. */
  runDrive(work: (onStep: OnStep) => Promise<void>, onStep: OnStep): Promise<void>;
  end(): Promise<void>;
}

export async function createUnfinishedBackups(
  settings: SettingsStore, now: () => Timestamp = Date.now, isHidden = () => document.hidden,
): Promise<UnfinishedBackups> {
  const state = createStore((await settings.get('unfinishedBackup')) ?? null);

  async function end(): Promise<void> {
    state.set(null);
    await settings.remove('unfinishedBackup');
  }

  return {
    state,
    beginFile(madeAt) {
      const unfinished: UnfinishedBackup = { to: 'file', madeAt };
      state.set(unfinished);
      void settings.set('unfinishedBackup', unfinished);
    },
    async runDrive(work, onStep) {
      state.set(null);
      await settings.set('unfinishedBackup', { to: 'drive', madeAt: now() });
      try {
        await work(onStep);
      } catch (error) {
        if (!isHidden()) await end();
        throw error;
      }
      await end();
    },
    end,
  };
}
