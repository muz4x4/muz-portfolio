import type { Portfolio, Timestamp } from '../domain';
import { planInbox, type InboxPlan, type InboxStatement } from '../imports';
import type { ChoiceStore } from './choices';
import type { DriveState } from './driveState';
import type { PortfolioStore } from './portfolioStore';
import type { InboxContents, StatementInbox } from './statementInbox';
import { createStore, type Store } from './store';

/** Statements come once a day, so there is no hurry. */
const LOOK_EVERY = 10 * 60_000;

/** One that has just loaded, and which trades and cash lines on it were new. */
export type LoadedStatement = InboxStatement & { newIds: readonly string[] };

export type InboxNotice =
  /** `statements` are oldest first. */
  | { kind: 'loaded'; statements: LoadedStatement[]; trades: number; movements: number; canUndo: boolean }
  | { kind: 'needs-user'; checksum: string };

/** Loads the statements in the inbox: by itself when they are proved right, if the user has switched that on. */
export interface StatementLoader {
  /** What the sheet held when last looked at. Undefined until then, and null if there is no sheet. */
  contents: Store<InboxContents | null | undefined>;
  notice: Store<InboxNotice | null>;
  /** Looks in the sheet, and loads what it may. Fails with words for the user. */
  check(): Promise<void>;
  /** Makes the sheet. */
  create(): Promise<void>;
  /** Loads every ready one now, because the user asked. Resolves to the reason it couldn't, or null. */
  loadReady(): Promise<string | null>;
  /** Never offers this one by itself again. */
  settle(checksums: readonly string[]): void;
  undo(): Promise<void>;
  /** The user has seen the notice and is happy. */
  dismiss(): void;
}

interface Parts {
  inbox: StatementInbox;
  driveState: Store<DriveState>;
  portfolio: PortfolioStore;
  choices: ChoiceStore;
  now?: () => Timestamp;
}

export function createStatementLoader({ inbox, driveState, portfolio, choices, now = Date.now }: Parts): StatementLoader {
  const contents = createStore<InboxContents | null | undefined>(undefined);
  const notice = createStore<InboxNotice | null>(null);
  let lookedAt = Number.NEGATIVE_INFINITY;
  let checking: Promise<void> | null = null;
  /** The data just before and after the last load, to tell whether Undo would still take back only that. */
  let lastLoad: { before: Portfolio; after: Portfolio } | null = null;
  /** Unclear ones the user has already been told about since the app opened. */
  const mentioned = new Set<string>();

  const plan = (data: Portfolio): InboxPlan =>
    planInbox(data, contents.get()?.statements ?? [], { accounts: choices.get().accounts, done: choices.get().doneStatements }, now());

  function settle(checksums: readonly string[]): void {
    const { doneStatements } = choices.get();
    const added = checksums.filter((checksum) => !doneStatements.includes(checksum));
    if (added.length > 0) choices.change({ doneStatements: [...doneStatements, ...added] });
  }

  async function loadReady(): Promise<string | null> {
    let made: InboxPlan | null = null;
    const before = portfolio.get().portfolio;
    // Worked out from the data at the moment of saving, so a change made meanwhile isn't lost. All in one step, for one Undo.
    const problem = await portfolio.edit((data) => {
      made = plan(data);
      return made.portfolio;
    });
    const done = made as InboxPlan | null;
    if (problem || !done) return problem;
    const loaded = done.items.flatMap(({ checksum, statement, state }) => (state.is === 'ready' ? [{ checksum, statement, newIds: state.newIds }] : []));
    // Before anything else can happen, so one that is undone never comes back by itself, on this device or another.
    settle(done.items.filter(({ state }) => state.is === 'ready' || state.is === 'here').map(({ checksum }) => checksum));
    if (loaded.length > 0) {
      lastLoad = { before, after: portfolio.get().portfolio };
      notice.set({ kind: 'loaded', statements: loaded, ...done.added, canUndo: true });
    }
    return null;
  }

  /** One at a time, or two looks could each load the same thing. */
  function check(): Promise<void> {
    checking ??= (async () => {
      lookedAt = now();
      contents.set(await inbox.look());
      if (!choices.get().loadsStatements || driveState.get().stage !== 'on') return;
      if (await loadReady()) return;
      const waiting = plan(portfolio.get().portfolio).items.find(({ state }) => state.is === 'unclear' || state.is === 'new-account');
      if (waiting && notice.get() === null && !mentioned.has(waiting.checksum)) {
        mentioned.add(waiting.checksum);
        notice.set({ kind: 'needs-user', checksum: waiting.checksum });
      }
    })().finally(() => {
      checking = null;
    });
    return checking;
  }

  // Only once the other devices' changes are in, so what one has loaded isn't loaded again.
  driveState.subscribe(() => {
    const { stage, status } = driveState.get();
    if (stage === 'off') {
      contents.set(undefined);
      lookedAt = Number.NEGATIVE_INFINITY;
    }
    if (stage !== 'on' || status !== 'synced' || !choices.get().loadsStatements || now() - lookedAt < LOOK_EVERY) return;
    // The inbox's own screen shows any problem. It tries again later by itself.
    void check().catch(() => undefined);
  });

  portfolio.subscribe(() => {
    const shown = notice.get();
    if (shown?.kind !== 'loaded' || !lastLoad) return;
    const { portfolio: data } = portfolio.get();
    if (data === lastLoad.after) return;
    const isUndone = data.trades === lastLoad.before.trades && data.movements === lastLoad.before.movements && data.cashFileOn === lastLoad.before.cashFileOn;
    if (isUndone) notice.set(null);
    else if (shown.canUndo) notice.set({ ...shown, canUndo: false });
  });

  return {
    contents,
    notice,
    check,
    async create() {
      contents.set(await inbox.create());
    },
    loadReady,
    settle,
    async undo() {
      const shown = notice.get();
      if (shown?.kind === 'loaded' && shown.canUndo) await portfolio.undo();
    },
    dismiss() {
      const shown = notice.get();
      notice.set(null);
      const { past, undone } = portfolio.steps.get();
      // Only its own step. The user's earlier changes can still be undone.
      if (shown?.kind === 'loaded' && shown.canUndo && past.length === 1 && undone.length === 0) portfolio.forgetSteps();
    },
  };
}
