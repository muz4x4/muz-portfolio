import { expect, it } from 'vitest';
import { createLock, sealBackup } from '../backup';
import { DEFAULT_CHOICES, EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, NEVER_CHANGED, setCash } from '../domain';
import { createMemoryHistoryCache, createMemoryRepository, createMemorySettings, type SavedSeries } from '../storage';
import { createBackups } from './backups';
import { createChoices } from './choices';
import { createPortfolioStore } from './portfolioStore';
import { createSharedHistory } from './sharedHistory';

const start = { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
const passphrase = 'four made up words';

async function device() {
  const settings = createMemorySettings({ finnhubKey: 'demo-key' });
  const store = createPortfolioStore(createMemoryRepository(start), start);
  const choices = await createChoices(settings);
  const cache = createMemoryHistoryCache();
  const history = createSharedHistory(cache, () => true);
  return { store, settings, choices, cache, history, backups: await createBackups(settings, '0.1.0', choices, history) };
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

it('opens a backup whatever stray spaces were typed, then or now', async () => {
  const { store, backups } = await device();
  await backups.setPassphrase(`${passphrase} `);
  const { text } = await backups.prepare(store);
  await expect(backups.open(text, ` ${passphrase}`)).resolves.toBeDefined();

  // Made by 0.3.0, which kept the space at the end.
  const lock = await createLock(`${passphrase} `);
  const old = await sealBackup({ portfolio: EMPTY_PORTFOLIO, choices: null, createdAt: 1, appVersion: '0.3.0' }, lock);
  await expect(backups.open(old, `${passphrase} `)).resolves.toBeDefined();
  await expect(backups.open(old, passphrase)).rejects.toThrow('doesn’t open');
}, 20_000);

const prices: SavedSeries = { series: { currency: 'USD', closes: [{ date: '2026-01-02', close: 10, volume: 5 }, { date: '2026-01-05', close: 11, volume: null }] }, checkedOn: '2026-01-06' };

it('carries chart options and daily prices, and brings them back', async () => {
  const first = await device();
  await first.backups.setPassphrase(passphrase);
  await first.history.cache.putSeries('stock:DEMO1', prices);
  first.choices.change({ accounts: ['sha256:1'], chart: { ...first.choices.get().chart, volumes: true } });
  const { text } = await first.backups.prepare(first.store);
  expect(text).not.toMatch(/DEMO1|closes|volumes/);

  const second = await device();
  second.choices.change({ accounts: ['sha256:2'] });
  await second.backups.restore(second.store, await second.backups.open(text, passphrase));
  expect(second.choices.get()).toEqual(first.choices.get());
  expect(await second.cache.getSeries('stock:DEMO1')).toEqual(prices);
}, 20_000);

it('still opens a backup whose price history is damaged', async () => {
  const { store, backups, history } = await device();
  await backups.setPassphrase(passphrase);
  await history.cache.putSeries('stock:DEMO1', prices);
  const file = JSON.parse((await backups.prepare(store)).text) as { history: { data: string } };
  file.history.data = 'AAAA';
  expect(await backups.open(JSON.stringify(file), passphrase)).toMatchObject({ history: null });
}, 20_000);

it('restores a backup without cash rules, and keeps the ones here', async () => {
  const [first, second] = [await device(), await device()];
  await first.backups.setPassphrase(passphrase);
  const { text } = await first.backups.prepare(first.store);
  const mine = { percent: 10, monthlyOut: 100, months: 6 };
  second.choices.change({ cashGoals: mine, insightsTimes: ['07:15'], plannedAmount: { side: 'sell', amount: 500 } });
  await second.backups.restore(second.store, await second.backups.open(text, passphrase));
  expect(second.choices.get().cashGoals).toEqual(mine);
  expect(second.choices.get().insightsTimes).toEqual(['07:15']);
  expect(second.choices.get().plannedAmount?.amount).toBe(500);
  // One that has them brings them back.
  first.choices.change({ cashGoals: { ...mine, percent: 30 } });
  await second.backups.restore(second.store, await second.backups.open((await first.backups.prepare(first.store)).text, passphrase));
  expect(second.choices.get().cashGoals?.percent).toBe(30);
}, 20_000);

it('restores a backup that holds price alerts, which are no longer used', async () => {
  const { store, backups, choices } = await device();
  const portfolio = setCash(EMPTY_PORTFOLIO, { id: 'a', balance: 1234, enteredAt: 1, note: null });
  const records = {
    'alert a': { value: { id: 'a', instrumentId: 'stock:DEMO1', price: 12, currency: 'USD' }, changedAt: 1 },
    'analysis alerts': { value: false, changedAt: 2 },
    'analysis bands': { value: true, changedAt: 3 },
  };
  const old = await sealBackup({ portfolio, choices: records, createdAt: 1, appVersion: '0.22.0' }, await createLock(passphrase));
  await backups.restore(store, await backups.open(old, passphrase));
  expect(store.get().portfolio.cashEntries[0]?.balance).toBe(1234);
  expect(choices.get()).toEqual({ ...DEFAULT_CHOICES, analysis: { ...DEFAULT_CHOICES.analysis, bands: true } });
}, 20_000);

it('leaves the choices alone when an older backup has none', async () => {
  const { store, backups, choices } = await device();
  choices.change({ chart: { ...choices.get().chart, volumes: true } });
  const old = await sealBackup({ portfolio: EMPTY_PORTFOLIO, choices: null, createdAt: 1, appVersion: '0.6.5' }, await createLock(passphrase));
  await backups.restore(store, await backups.open(old, passphrase));
  expect(choices.get().chart.volumes).toBe(true);
}, 20_000);
