import { expect, it, vi } from 'vitest';
import { toInsightsRow, toTrendsRow } from '../domain';
import { createMemorySettings } from '../storage';
import { createChoices } from './choices';
import type { SheetRows } from './driveSheet';
import type { DriveState } from './driveState';
import { createInsightsFeed, isAwaited } from './insightsFeed';
import { createStore } from './store';

const START = Date.parse('2026-01-06T22:00:00Z');
const MINUTE = 60_000;
const rowAt = (written: string) => toInsightsRow({
  written, market: 'closed', holdingsAsOf: written, shares: { change: 0, percent: 0 }, summary: 'Made up.', markets: [], movers: [], others: [], news: [], comingUp: [],
});

async function app(sheet: { rows: SheetRows | null }, settings = createMemorySettings()) {
  let time = START;
  const choices = await createChoices(settings, () => (time += 1));
  const driveState = createStore<DriveState>({ stage: 'on', status: 'synced', problem: null, lastSyncedAt: null, email: null });
  const look = vi.fn(async () => sheet.rows);
  const create = vi.fn(async () => (sheet.rows ??= []));
  const wishes = { read: vi.fn(async (): Promise<string | null> => null), write: vi.fn(async (_text: string) => undefined), remove: vi.fn(async () => undefined) };
  const feed = await createInsightsFeed({ sheet: { look, create, isWorking: () => false, forget: () => undefined }, wishes, driveState, choices, settings, now: () => time });
  /** As when a sync ends. */
  const synced = async () => {
    driveState.set({ ...driveState.get(), status: 'syncing' });
    driveState.set({ ...driveState.get(), status: 'synced' });
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { feed, look, wishes, choices, driveState, settings, synced, later: (minutes: number) => (time += minutes * MINUTE), written: () => feed.state.get().latest?.writtenAt };
}

it('never looks in Drive by itself until the user has set it up, then not too often', async () => {
  const phone = await app({ rows: null });
  await phone.synced();
  expect(phone.look).not.toHaveBeenCalled();
  await phone.feed.create();
  expect(phone.choices.get().showsInsights).toBe(true);
  await phone.synced();
  await phone.synced();
  expect(phone.look).toHaveBeenCalledTimes(1);
  phone.later(6);
  await phone.synced();
  expect(phone.look).toHaveBeenCalledTimes(2);
});

it('is new until read, opens offline as it was, and is new again when the next one comes', async () => {
  const sheet = { rows: [rowAt('2026-01-06T20:00:00Z')] };
  const phone = await app(sheet);
  await phone.feed.check();
  expect(phone.feed.state.get().isRead).toBe(false);
  phone.feed.markRead();

  const reopened = await app(sheet, phone.settings);
  expect(reopened.feed.state.get()).toMatchObject({ latest: { writtenAt: Date.parse('2026-01-06T20:00:00Z') }, isRead: true });
  sheet.rows.push(rowAt('2026-01-06T21:20:00Z'));
  await reopened.feed.check();
  expect(reopened.feed.state.get().isRead).toBe(false);
});

it('looks after every sync for one the user asked for, then says it has come', async () => {
  const sheet = { rows: [rowAt('2026-01-06T20:00:00Z')] };
  const phone = await app(sheet);
  await phone.feed.create();
  await phone.feed.check();
  phone.feed.expect();
  phone.later(1);
  // Written before it was asked for, by the schedule.
  sheet.rows.push(rowAt('2026-01-06T21:20:00Z'));
  await phone.synced();
  expect(phone.feed.state.get()).toMatchObject({ askedAt: expect.any(Number) as number, hasArrived: false });

  // The app was closed while in Claude.
  const reopened = await app(sheet, phone.settings);
  expect(reopened.feed.state.get().askedAt).not.toBeNull();
  sheet.rows.push(rowAt('2026-01-06T22:04:00Z'));
  await reopened.synced();
  expect(reopened.feed.state.get()).toMatchObject({ askedAt: null, hasArrived: true, isRead: false });
  reopened.feed.markRead();
  expect(reopened.feed.state.get().hasArrived).toBe(false);
});

it('stops looking often when none comes, and when told to', async () => {
  const phone = await app({ rows: [] });
  await phone.feed.create();
  phone.feed.expect();
  const isWaiting = () => isAwaited(phone.feed.state.get(), START + 21 * MINUTE);
  expect(isAwaited(phone.feed.state.get(), START + 19 * MINUTE)).toBe(true);
  expect(isWaiting()).toBe(false);
  phone.later(21);
  await phone.synced();
  phone.later(1);
  await phone.synced();
  expect(phone.look).toHaveBeenCalledTimes(1);
  phone.feed.stopExpecting();
  expect(phone.feed.state.get().askedAt).toBeNull();
});

it('keeps the last good one when the sheet holds nothing that can be used, or can’t be reached', async () => {
  const good = rowAt('2026-01-06T20:00:00Z');
  const sheet: { rows: SheetRows | null } = { rows: [good] };
  const phone = await app(sheet);
  await phone.feed.check();
  const first = phone.written();
  sheet.rows = [{ ...rowAt('2026-01-06T21:20:00Z'), contents: '{"written":' }];
  await phone.feed.check();
  sheet.rows = null;
  await phone.feed.check();
  expect(phone.written()).toBe(first);
  expect(phone.feed.state.get().hasSheet).toBe(false);
  phone.look.mockRejectedValueOnce(new Error('You’re offline.'));
  await expect(phone.feed.check()).rejects.toThrow('offline');
  expect(phone.written()).toBe(first);
});

it('starts without one when what was saved is damaged', async () => {
  const settings = createMemorySettings({ insights: { row: { version: '1', key: 'x', contents: '{' }, readKey: 'x' } });
  expect((await app({ rows: null }, settings)).feed.state.get().latest).toBeNull();
});

it('forgets it when Drive is disconnected', async () => {
  const phone = await app({ rows: [rowAt('2026-01-06T20:00:00Z')] });
  await phone.feed.check();
  phone.driveState.set({ ...phone.driveState.get(), stage: 'off' });
  expect(phone.feed.state.get().latest).toBeNull();
  expect(await phone.settings.get('insights')).toBeUndefined();
});

it('keeps what the user wants in one text file, and removes it when they want the standard version', async () => {
  const phone = await app({ rows: [] });
  expect(await phone.feed.readWishes()).toBe('');
  await phone.feed.saveWishes('  More on coins \n');
  expect(phone.wishes.write).toHaveBeenCalledWith('More on coins');
  await phone.feed.saveWishes('x'.repeat(5_000));
  expect(phone.wishes.write.mock.lastCall?.[0]).toHaveLength(1_000);
  await phone.feed.saveWishes('  ');
  expect(phone.wishes.remove).toHaveBeenCalledTimes(1);
});

it('keeps the trends long after their rows are written over, and is new again when they come', async () => {
  const trends = toTrendsRow({ kind: 'month', written: '2026-01-06T20:30:00Z', summary: 'Made up.', markets: [], topics: [], shares: [] });
  const sheet = { rows: [rowAt('2026-01-06T20:00:00Z')] };
  const phone = await app(sheet);
  await phone.feed.check();
  phone.feed.markRead();
  sheet.rows.push(trends);
  await phone.feed.check();
  expect(phone.feed.state.get()).toMatchObject({ isRead: false, trends: { newest: { kind: 'month' } } });
  phone.feed.markRead();

  sheet.rows = [rowAt('2026-01-06T20:00:00Z')];
  const reopened = await app(sheet, phone.settings);
  await reopened.feed.check();
  expect(reopened.feed.state.get()).toMatchObject({ isRead: true, trends: { newest: { kind: 'month' } } });
  reopened.driveState.set({ ...reopened.driveState.get(), stage: 'off' });
  expect(reopened.feed.state.get().trends).toBeNull();
});
