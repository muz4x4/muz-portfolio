import { beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_SYNC_RECORD, NEVER_CHANGED } from '../domain';
import { createMemoryRepository, createMemorySettings } from '../storage';
import { createChoices } from './choices';
import type { DriveState } from './driveState';
import { createPortfolioStore } from './portfolioStore';
import type { InboxContents } from './statementInbox';
import { createStatementLoader } from './statementLoader';
import { createStore } from './store';
import { boughtLine, dividendLine, inboxStatement, PORTFOLIO_BEFORE_STATEMENTS, soldLine, type MadeUpStatement } from './testing';

const FIRST: MadeUpStatement = { printed: '6 January 2026', lines: [boughtLine()] };
const SECOND: MadeUpStatement = { printed: '9 January 2026', opening: 8500, lines: [dividendLine()] };

let time = 0;
beforeEach(() => {
  time = Date.UTC(2026, 0, 12);
});

async function app(sheet: { contents: InboxContents | null }, { isAutomatic = true, isAccepted = true, portfolio = PORTFOLIO_BEFORE_STATEMENTS } = {}) {
  const state = { portfolio, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  const repository = createMemoryRepository(state);
  const save = vi.spyOn(repository, 'save');
  const failSaving = () => save.mockRejectedValue(new Error('full'));
  const store = createPortfolioStore(repository, state, () => (time += 1));
  const choices = await createChoices(createMemorySettings(), () => (time += 1));
  const { account } = (await inboxStatement(FIRST)).statement;
  choices.change({ loadsStatements: isAutomatic, accounts: isAccepted ? [account] : [] });
  const driveState = createStore<DriveState>({ stage: 'on', status: 'syncing', problem: null, lastSyncedAt: null, email: null });
  const look = vi.fn(async () => sheet.contents);
  const loader = createStatementLoader({
    inbox: { look, create: async () => ({ statements: [], unreadable: [] }), isWorking: () => false, forget: () => undefined },
    driveState, portfolio: store, choices, now: () => time,
  });
  /** As when a sync ends. */
  const wake = () => {
    driveState.set({ ...driveState.get(), status: 'syncing' });
    driveState.set({ ...driveState.get(), status: 'synced' });
  };
  const synced = async () => {
    wake();
    await vi.waitFor(() => expect(loader.contents.get()).toBeDefined());
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  const units = () => store.get().portfolio.trades.reduce((sum, trade) => sum + (trade.side === 'sell' ? -trade.units : trade.units), 0);
  return { store, choices, loader, wake, synced, look, units, failSaving };
}

it('loads proved statements in order as one step, whatever order the rows are in, and says so', async () => {
  const phone = await app({ contents: { statements: [await inboxStatement(SECOND), await inboxStatement(FIRST)], unreadable: [] } });
  await phone.synced();
  expect(phone.units()).toBe(100);
  expect(phone.store.get().portfolio.movements).toHaveLength(2);
  expect(phone.store.steps.get().past).toHaveLength(1);
  const notice = phone.loader.notice.get();
  expect(notice).toMatchObject({ kind: 'loaded', trades: 1, movements: 1, canUndo: true });
  expect(notice?.kind === 'loaded' && notice.statements.map(({ statement, newIds }) => [statement.printedOn, newIds.length])).toEqual([['2026-01-06', 1], ['2026-01-09', 1]]);
});

it('never loads again what was undone, on this device or after reopening', async () => {
  const phone = await app({ contents: { statements: [await inboxStatement(FIRST)], unreadable: [] } });
  await phone.synced();
  await phone.loader.undo();
  expect([phone.units(), phone.loader.notice.get()]).toEqual([0, null]);
  await phone.loader.check();
  expect(phone.units()).toBe(0);

  const pad = await app({ contents: { statements: [await inboxStatement(FIRST)], unreadable: [] } });
  await pad.choices.merge(phone.choices.records());
  await pad.synced();
  expect(pad.units()).toBe(0);
});

it('takes Undo off its notice once something else has changed, and leaves that change alone', async () => {
  const phone = await app({ contents: { statements: [await inboxStatement(FIRST)], unreadable: [] } });
  await phone.synced();
  await phone.store.edit((data) => ({ ...data, watchlist: [] }));
  expect(phone.loader.notice.get()).toMatchObject({ canUndo: false });
  await phone.loader.undo();
  expect([phone.units(), phone.store.get().portfolio.watchlist]).toEqual([100, []]);
  phone.loader.dismiss();
  expect(phone.store.steps.get().past).toHaveLength(2);
});

it('gives up its Undo when dismissed, so the app can renew its sign-in and update by itself', async () => {
  const phone = await app({ contents: { statements: [await inboxStatement(FIRST)], unreadable: [] } });
  await phone.synced();
  phone.loader.dismiss();
  expect(phone.store.steps.get().past).toHaveLength(0);
  expect(phone.units()).toBe(100);
});

it('stops at one that is unclear, tells the user once, and carries on when it is settled', async () => {
  // Its cash starts from a different figure, so something in between is missing.
  const odd = await inboxStatement({ ...FIRST, opening: 9000 });
  const next = await inboxStatement(SECOND);
  const phone = await app({ contents: { statements: [odd, next], unreadable: ['demo-1'] } });
  await phone.synced();
  expect(phone.units()).toBe(0);
  expect(phone.loader.notice.get()).toEqual({ kind: 'needs-user', checksum: odd.checksum });
  phone.loader.dismiss();
  await phone.loader.check();
  expect(phone.loader.notice.get()).toBeNull();
  phone.loader.settle([odd.checksum]);
  await phone.loader.check();
  expect(phone.loader.notice.get()).toEqual({ kind: 'needs-user', checksum: next.checksum });
});

it('loads nothing unless switched on, or from an account nobody has agreed to', async () => {
  const contents = { statements: [await inboxStatement(FIRST)], unreadable: [] };
  const off = await app({ contents }, { isAutomatic: false });
  off.wake();
  expect(off.look).not.toHaveBeenCalled();
  await off.loader.check();
  expect(off.units()).toBe(0);
  expect(await off.loader.loadReady()).toBeNull();
  expect(off.units()).toBe(100);

  const stranger = await app({ contents }, { isAccepted: false });
  await stranger.synced();
  expect(stranger.units()).toBe(0);
  expect(stranger.loader.notice.get()).toMatchObject({ kind: 'needs-user' });
});

it('looks at most every 10 minutes', async () => {
  const phone = await app({ contents: null });
  await phone.synced();
  await phone.synced();
  expect(phone.look).toHaveBeenCalledTimes(1);
  time += 11 * 60_000;
  await phone.synced();
  expect(phone.look).toHaveBeenCalledTimes(2);
});

it('asks before a statement changes what was typed, or sells more than is held', async () => {
  const sale = await inboxStatement({ printed: '6 January 2026', lines: [soldLine()] });
  const phone = await app({ contents: { statements: [sale], unreadable: [] } });
  await phone.synced();
  expect(phone.store.get().portfolio).toEqual(PORTFOLIO_BEFORE_STATEMENTS);
  expect(phone.loader.notice.get()).toMatchObject({ kind: 'needs-user' });
});

it('gives one trade when two devices load the same statement before they sync', async () => {
  const sheet = { contents: { statements: [await inboxStatement(FIRST), await inboxStatement(SECOND)], unreadable: [] } };
  const [phone, pad] = [await app(sheet), await app(sheet)];
  await Promise.all([phone.synced(), pad.synced()]);
  await phone.store.merge(pad.store.get(), null);
  await pad.store.merge(phone.store.get(), null);
  for (const { store, units } of [phone, pad]) {
    expect(units()).toBe(100);
    expect(store.get().portfolio.trades).toHaveLength(1);
    expect(store.get().portfolio.movements).toHaveLength(2);
    expect(store.get().sync).toMatchObject({ clashes: [] });
  }
});

it('leaves nothing half loaded if the device can’t save', async () => {
  const phone = await app({ contents: { statements: [await inboxStatement(FIRST)], unreadable: [] } });
  phone.failSaving();
  await phone.loader.check();
  expect([phone.units(), phone.choices.get().doneStatements, phone.loader.notice.get()]).toEqual([0, [], null]);
});
