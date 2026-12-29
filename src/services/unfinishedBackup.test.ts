import { expect, it } from 'vitest';
import { createMemorySettings } from '../storage';
import { createUnfinishedBackups } from './unfinishedBackup';

const nothing = () => undefined;
const open = (settings = createMemorySettings(), isHidden = false) => createUnfinishedBackups(settings, () => 5, () => isHidden);

it('remembers a Drive backup that was cut off by closing the app', async () => {
  const settings = createMemorySettings();
  const before = await open(settings);
  void before.runDrive(() => new Promise(nothing), nothing);
  await Promise.resolve();
  expect(before.state.get()).toBeNull();
  expect((await open(settings)).state.get()).toEqual({ to: 'drive', madeAt: 5 });
});

it('forgets it once the backup is complete', async () => {
  const settings = createMemorySettings();
  await (await open(settings)).runDrive(async () => undefined, nothing);
  expect((await open(settings)).state.get()).toBeNull();
});

it('forgets a failure the user saw, but not one while the app was out of sight', async () => {
  const fail = () => Promise.reject(new Error('No connection'));
  const seen = createMemorySettings();
  await expect((await open(seen)).runDrive(fail, nothing)).rejects.toThrow('No connection');
  expect((await open(seen)).state.get()).toBeNull();
  const unseen = createMemorySettings();
  await expect((await open(unseen, true)).runDrive(fail, nothing)).rejects.toThrow('No connection');
  expect((await open(unseen)).state.get()).toMatchObject({ to: 'drive' });
});

it('keeps asking about a file until it is answered, also after reopening', async () => {
  const settings = createMemorySettings();
  (await open(settings)).beginFile(3);
  const after = await open(settings);
  expect(after.state.get()).toEqual({ to: 'file', madeAt: 3 });
  await after.end();
  expect(after.state.get()).toBeNull();
  expect((await open(settings)).state.get()).toBeNull();
});
