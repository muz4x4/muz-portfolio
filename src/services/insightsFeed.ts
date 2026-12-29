import { INSIGHTS_COLUMNS, newestInsights, type Insights, type InsightsRow, type Timestamp } from '../domain';
import type { SettingsStore } from '../storage';
import type { ChoiceStore } from './choices';
import type { DriveSheet, SheetRows } from './driveSheet';
import type { DriveState } from './driveState';
import type { DriveText } from './driveText';
import { createStore, type Store } from './store';

export const INSIGHTS_SHEET = { name: 'Insights', role: 'insights', columns: INSIGHTS_COLUMNS } as const;

/** What the user wants in them, in their own words. The file is the only copy, so every device and the assistant see the same. */
export const WISHES_FILE = { name: 'Insights wishes.txt', role: 'wishes' } as const;
/** Enough to say what to cover, and little enough to read each time. */
export const MOST_WISHES = 1_000;

/** A new one comes about once an hour at most. */
const LOOK_EVERY = 5 * 60_000;

export interface InsightsState {
  /** The newest that could be read. Kept on the device, so it opens offline. */
  latest: Insights | null;
  isRead: boolean;
  /** Whether the sheet was there when last looked for. Undefined until then. */
  hasSheet: boolean | undefined;
}

/** Market summaries that the user's own assistant writes on a schedule and leaves in a sheet in their Drive. */
export interface InsightsFeed {
  state: Store<InsightsState>;
  /** Looks for a newer one. Fails with words for the user. */
  check(): Promise<void>;
  /** Makes the sheet, and shows Insights on Home. */
  create(): Promise<void>;
  setShown(isShown: boolean): void;
  markRead(): void;
  /** Empty for the standard version. These two need Drive, and fail with words for the user. */
  readWishes(): Promise<string>;
  saveWishes(text: string): Promise<void>;
}

interface Parts {
  sheet: DriveSheet;
  wishes: Pick<DriveText, 'read' | 'write' | 'remove'>;
  driveState: Store<DriveState>;
  choices: ChoiceStore;
  settings: SettingsStore;
  now?: () => Timestamp;
}

export async function createInsightsFeed({ sheet, wishes, driveState, choices, settings, now = Date.now }: Parts): Promise<InsightsFeed> {
  const saved = await settings.get('insights');
  let row: InsightsRow | null = saved?.row ?? null;
  let readKey = saved?.readKey ?? null;
  let lookedAt = Number.NEGATIVE_INFINITY;
  let checking: Promise<void> | null = null;

  const inRow = (known: InsightsRow | null) => (known && newestInsights([known], Number.POSITIVE_INFINITY)?.insights) ?? null;
  const state = createStore<InsightsState>({ latest: inRow(row), isRead: row !== null && row.key === readKey, hasSheet: undefined });

  /** Losing this costs one more download, or one more green light. */
  const save = () => void settings.set('insights', { row, readKey }).catch(() => undefined);

  function take(rows: SheetRows | null): void {
    const newest = newestInsights(rows ?? [], now());
    const { latest } = state.get();
    // Rows are written over in time, and one may be half written, so what is here is kept until something newer comes.
    if (newest && (!latest || newest.insights.writtenAt > latest.writtenAt)) {
      row = newest.row;
      state.set({ latest: newest.insights, isRead: row.key === readKey, hasSheet: true });
      save();
    } else if (state.get().hasSheet !== (rows !== null)) state.set({ ...state.get(), hasSheet: rows !== null });
  }

  function check(): Promise<void> {
    checking ??= (async () => {
      lookedAt = now();
      const rows = await sheet.look();
      if (driveState.get().stage === 'on') take(rows);
    })().finally(() => {
      checking = null;
    });
    return checking;
  }

  driveState.subscribe(() => {
    const { stage, status } = driveState.get();
    if (stage === 'off' && (row !== null || state.get().hasSheet !== undefined)) {
      [row, readKey, lookedAt] = [null, null, Number.NEGATIVE_INFINITY];
      state.set({ latest: null, isRead: false, hasSheet: undefined });
      void settings.remove('insights').catch(() => undefined);
    }
    if (stage !== 'on' || status !== 'synced' || !choices.get().showsInsights || now() - lookedAt < LOOK_EVERY) return;
    // Its own screens show any problem. It tries again later by itself.
    void check().catch(() => undefined);
  });

  return {
    state,
    check,
    async create() {
      take(await sheet.create());
      choices.change({ showsInsights: true });
    },
    setShown: (isShown) => choices.change({ showsInsights: isShown }),
    markRead() {
      if (!row || row.key === readKey) return;
      readKey = row.key;
      state.set({ ...state.get(), isRead: true });
      save();
    },
    readWishes: async () => ((await wishes.read()) ?? '').trim().slice(0, MOST_WISHES),
    async saveWishes(text) {
      const tidy = text.trim().slice(0, MOST_WISHES);
      await (tidy === '' ? wishes.remove() : wishes.write(tidy));
    },
  };
}
