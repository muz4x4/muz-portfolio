import { INSIGHTS_COLUMNS, newestInsights, trendsRows, trendsView, type Insights, type InsightsRow, type Timestamp, type TrendsView } from '../domain';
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
/** While the user waits for one they asked for, every sync looks. */
const LOOK_EVERY_WAITING = 10_000;
/** Claude reads news pages and checks its figures, so it takes minutes. After this it most likely isn't coming. */
export const LONGEST_WAIT = 20 * 60_000;
/** Claude's clock and this device's can differ a little. */
const CLOCK_SLACK = 2 * 60_000;

export interface InsightsState {
  /** The newest that could be read. Kept on the device, so it opens offline. */
  latest: Insights | null;
  /** The last few looks at the trends, put together. Kept the same way, long after their rows are written over. */
  trends: TrendsView | null;
  isRead: boolean;
  /** Whether the sheet was there when last looked for. Undefined until then. */
  hasSheet: boolean | undefined;
  /** When the user went to ask for a new one that hasn't come yet. */
  askedAt: Timestamp | null;
  /** One the user asked for has just come, and they haven't seen it. */
  hasArrived: boolean;
}

/** Whether one the user asked for could still come. */
export const isAwaited = ({ askedAt }: InsightsState, now: Timestamp) => askedAt !== null && now - askedAt < LONGEST_WAIT;

/** Market summaries that the user's own assistant writes on a schedule and leaves in a sheet in their Drive. */
export interface InsightsFeed {
  state: Store<InsightsState>;
  /** Looks for a newer one. Fails with words for the user. */
  check(): Promise<void>;
  /** Makes the sheet, and shows Insights on Home. */
  create(): Promise<void>;
  setShown(isShown: boolean): void;
  markRead(): void;
  /** Starts looking often for one the user has gone to Claude to ask for. The app can't start it, or see whether they did. */
  expect(): void;
  stopExpecting(): void;
  dismissArrival(): void;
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
  let trends: readonly InsightsRow[] = trendsRows(saved?.trends ?? [], Number.POSITIVE_INFINITY);
  let readKey = saved?.readKey ?? null;
  let askedAt = saved?.askedAt ?? null;
  let lookedAt = Number.NEGATIVE_INFINITY;
  let checking: Promise<void> | null = null;

  const inRow = (known: InsightsRow | null) => (known && newestInsights([known], Number.POSITIVE_INFINITY)?.insights) ?? null;
  /** Of the last thing to come, whichever kind it was. */
  const newestKey = () => {
    const [trend] = trends;
    return trend && (!row || timeOf(trend) > timeOf(row)) ? trend.key : (row?.key ?? null);
  };
  const isRead = () => newestKey() !== null && newestKey() === readKey;
  const state = createStore<InsightsState>({ latest: inRow(row), trends: trendsView(trends), isRead: isRead(), hasSheet: undefined, askedAt, hasArrived: false });

  /** Losing this costs one more download, or one more green light. */
  const save = () => void settings.set('insights', { row, trends, readKey, askedAt }).catch(() => undefined);

  function takeTrends(rows: SheetRows): void {
    const known = trendsRows([...trends, ...rows], now());
    if (known.map(({ key }) => key).join() === trends.map(({ key }) => key).join()) return;
    trends = known;
    state.set({ ...state.get(), trends: trendsView(trends), isRead: isRead() });
    save();
  }

  function take(rows: SheetRows | null): void {
    takeTrends(rows ?? []);
    const newest = newestInsights(rows ?? [], now());
    const { latest } = state.get();
    // Rows are written over in time, and one may be half written, so what is here is kept until something newer comes.
    if (newest && (!latest || newest.insights.writtenAt > latest.writtenAt)) {
      row = newest.row;
      const hasArrived = askedAt !== null && newest.insights.writtenAt > askedAt - CLOCK_SLACK;
      if (hasArrived) askedAt = null;
      state.set({ ...state.get(), latest: newest.insights, isRead: isRead(), hasSheet: true, askedAt, hasArrived: hasArrived || state.get().hasArrived });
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

  function setAskedAt(time: Timestamp | null): void {
    askedAt = time;
    state.set({ ...state.get(), askedAt });
    save();
  }

  driveState.subscribe(() => {
    const { stage, status } = driveState.get();
    if (stage === 'off' && (row !== null || trends.length > 0 || askedAt !== null || state.get().hasSheet !== undefined)) {
      [row, trends, readKey, askedAt, lookedAt] = [null, [], null, null, Number.NEGATIVE_INFINITY];
      state.set({ latest: null, trends: null, isRead: false, hasSheet: undefined, askedAt, hasArrived: false });
      void settings.remove('insights').catch(() => undefined);
    }
    const gap = isAwaited(state.get(), now()) ? LOOK_EVERY_WAITING : LOOK_EVERY;
    if (stage !== 'on' || status !== 'synced' || !choices.get().showsInsights || now() - lookedAt < gap) return;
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
      if (isRead() || newestKey() === null) return;
      readKey = newestKey();
      state.set({ ...state.get(), isRead: true, hasArrived: false });
      save();
    },
    expect: () => setAskedAt(now()),
    stopExpecting: () => setAskedAt(null),
    dismissArrival: () => state.set({ ...state.get(), hasArrived: false }),
    readWishes: async () => ((await wishes.read()) ?? '').trim().slice(0, MOST_WISHES),
    async saveWishes(text) {
      const tidy = text.trim().slice(0, MOST_WISHES);
      await (tidy === '' ? wishes.remove() : wishes.write(tidy));
    },
  };
}

/** A key ends in the time it was written. */
const timeOf = ({ key }: InsightsRow) => Date.parse(key.slice(key.indexOf(':') + 1));
