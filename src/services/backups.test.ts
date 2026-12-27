import { expect, it } from 'vitest';
import { EMPTY_PORTFOLIO, NEVER_CHANGED, setCash } from '../domain';
import { createMemoryRepository, createMemorySettings } from '../storage';
import { createBackups } from './backups';
import { createPortfolioStore } from './portfolioStore';

const start = { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED };
const passphrase = 'four made up words';

async function device() {
  const settings = createMemorySettings({ finnhubKey: 'demo-key' });
  const store = createPortfolioStore(createMemoryRepository(start), start);
  return { store, settings, backups: await createBackups(settings, '0.1.0') };
}

it('moves data to another device, and never the price keys', async () => {
  const first = await device();
  await first.store.edit((p) => setCash(p, { id: 'a', balance: 1234, enteredAt: 1, note: null }));
  await first.backups.setPassphrase(passphrase);
  const prepared = await first.backups.prepare(first.store);

  const second = await device();
  const opened = await second.backups.open(prepared.text, passphrase);
  expect(opened.portfolio.cashEntries[0]?.balance).toBe(1234);
  expect(JSON.stringify(opened)).not.toContain('demo-key');
  await second.backups.restore(second.store, opened);
  expect(second.store.get().portfolio).toEqual(first.store.get().portfolio);
  expect(second.backups.hasPassphrase.get()).toBe(true); // One tap backs up from here on.
}, 20_000);

it('stays yellow until the user says the file was saved', async () => {
  const { store, backups } = await device();
  await store.edit((p) => setCash(p, { id: 'a', balance: 1, enteredAt: 1, note: null }));
  await backups.setPassphrase(passphrase);
  const prepared = await backups.prepare(store);
  expect(store.get().backup.firstUnsavedChangeAt).not.toBeNull();
  await store.confirmBackup(prepared.madeAt);
  expect(store.get().backup.firstUnsavedChangeAt).toBeNull();
}, 20_000);
