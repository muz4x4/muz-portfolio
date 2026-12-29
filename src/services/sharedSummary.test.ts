import { beforeEach, expect, it, vi } from 'vitest';
import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, NEVER_CHANGED, setCash } from '../domain';
import { createMemoryRepository, createMemorySettings, type SettingsStore } from '../storage';
import { createChoices } from './choices';
import type { DriveState } from './driveState';
import { createPortfolioStore } from './portfolioStore';
import { createSharedSummary } from './sharedSummary';
import { createStore } from './store';

const HOUR = 60 * 60_000;
let time = 0;
beforeEach(() => {
  time = Date.UTC(2026, 0, 12);
});

async function app(settings: SettingsStore = createMemorySettings()) {
  const start = { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  const portfolio = createPortfolioStore(createMemoryRepository(start), start, () => time);
  const choices = await createChoices(settings, () => (time += 1));
  const driveState = createStore<DriveState>({ stage: 'on', status: 'synced', problem: null, lastSyncedAt: null, email: null });
  const prices = { isComplete: true };
  const file = { write: vi.fn(async (_text: string) => undefined), remove: vi.fn(async () => undefined), isWorking: () => false, forget: () => undefined };
  const summary = createSharedSummary({ file, driveState, portfolio, choices, now: () => time, write: () => ({ text: 'made up', ...prices }) });
  /** As when a sync ends. */
  const synced = async (status: DriveState['status'] = 'synced') => {
    driveState.set({ ...driveState.get(), status });
    await new Promise((resolve) => setTimeout(resolve, 0));
  };
  return { portfolio, choices, driveState, prices, file, summary, synced, settings };
}

it('writes nothing until it is turned on, and never looks for a file to remove', async () => {
  const phone = await app();
  await phone.synced();
  expect(phone.file.write).not.toHaveBeenCalled();
  expect(phone.file.remove).not.toHaveBeenCalled();
});

it('writes at once, then after a change of the user’s own, and otherwise once an hour', async () => {
  const phone = await app();
  phone.summary.setOn(true);
  await phone.synced();
  expect(phone.file.write).toHaveBeenCalledTimes(1);
  await phone.synced();
  expect(phone.file.write).toHaveBeenCalledTimes(1);
  await phone.portfolio.edit((data) => setCash(data, { id: 'c', balance: 5, enteredAt: time, note: null }));
  await phone.synced();
  expect(phone.file.write).toHaveBeenCalledTimes(2);
  time += HOUR;
  await phone.synced();
  expect(phone.file.write).toHaveBeenCalledTimes(3);
});

it('waits for a sync, because another device may have turned it off', async () => {
  const phone = await app();
  await phone.synced('syncing');
  phone.summary.setOn(true);
  await phone.synced('offline');
  expect(phone.file.write).not.toHaveBeenCalled();
});

it('gives prices a minute to arrive', async () => {
  const phone = await app();
  phone.prices.isComplete = false;
  phone.summary.setOn(true);
  await phone.synced();
  expect(phone.file.write).not.toHaveBeenCalled();
  time += 60_000;
  await phone.synced();
  expect(phone.file.write).toHaveBeenCalledTimes(1);
});

it('removes the file once when turned off, even if that has to wait until the app is opened again', async () => {
  const phone = await app();
  phone.summary.setOn(true);
  await phone.synced();
  phone.driveState.set({ ...phone.driveState.get(), status: 'offline' });
  phone.summary.setOn(false);
  await phone.synced('offline');
  expect(phone.file.remove).not.toHaveBeenCalled();

  const reopened = await app(phone.settings);
  await reopened.synced();
  await reopened.synced();
  expect(reopened.file.remove).toHaveBeenCalledTimes(1);
  expect(reopened.file.write).not.toHaveBeenCalled();
});

it('takes the file away again if it is turned off while being written', async () => {
  const phone = await app();
  let finish: () => void = () => undefined;
  phone.file.write.mockImplementation(() => new Promise((resolve) => (finish = () => resolve(undefined))));
  phone.summary.setOn(true);
  phone.summary.setOn(false);
  finish();
  await vi.waitFor(() => expect(phone.file.remove).toHaveBeenCalledTimes(1));
});

it('says what went wrong, and tries again after the next sync', async () => {
  const phone = await app();
  phone.file.write.mockRejectedValueOnce(new Error('Your Google Drive is full.'));
  phone.summary.setOn(true);
  await vi.waitFor(() => expect(phone.summary.state.get().problem).toBe('Your Google Drive is full.'));
  await phone.synced();
  expect(phone.summary.state.get()).toEqual({ writtenAt: time, problem: null });
});

it('is never turned on or off by restoring a backup', async () => {
  const phone = await app();
  await phone.choices.restore({ 'summary shared': { value: true, changedAt: time + HOUR }, 'chart volumes': { value: true, changedAt: time } });
  expect(phone.choices.get()).toMatchObject({ sharesSummary: false, chart: { volumes: true } });
});
