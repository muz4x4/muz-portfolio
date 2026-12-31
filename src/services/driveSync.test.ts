import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createLock, DriveError, seal, type DriveFile, type GoogleDrive } from '../backup';
import { EMPTY_PORTFOLIO, EMPTY_SYNC_RECORD, latestCash, NEVER_CHANGED, setCash } from '../domain';
import { createMemoryHistoryCache, createMemoryRepository, createMemorySettings, createSettingsStore, PORTFOLIO_FORMAT, type Database, type SavedSeries } from '../storage';
import { createBackups } from './backups';
import { createChoices } from './choices';
import { createDriveSync } from './driveSync';
import { createPortfolioStore } from './portfolioStore';
import { createSharedHistory } from './sharedHistory';

const PASSPHRASE = 'four made up words';
const MINUTE = 60_000;
const DAY = 1_440 * MINUTE;

let time = 0;
beforeEach(() => {
  time = new Date(2026, 0, 5, 9).getTime();
});
afterEach(() => void vi.useRealTimers());

/** Google Drive in memory. Both devices see the same files. */
function pretendDrive() {
  const files = new Map<string, DriveFile & { text: string }>();
  /** The Drive bin. Google still lets an app write to what is in it. */
  const binned: typeof files = new Map();
  let account = 'first@demo';
  let made = 0;
  let writes = 0;
  let isDown = false;
  const add = (file: Pick<DriveFile, 'name' | 'role'> & Partial<DriveFile>, text = '') => {
    const id = `file-${(made += 1)}`;
    const saved = { deviceId: null, isAutomatic: false, ...file, id, text, checksum: `sum-${(writes += 1)}`, size: text.length, createdAt: time };
    files.set(id, saved);
    return saved;
  };
  const get = (id: string) => {
    const file = files.get(id) ?? binned.get(id);
    if (!file) throw new DriveError('gone');
    return file;
  };
  const moveToBin = (id: string) => {
    binned.set(id, get(id));
    files.delete(id);
  };
  const drive: GoogleDrive = {
    async list() {
      if (isDown) throw new DriveError('unreachable');
      return [...files.values()];
    },
    read: async (id) => get(id).text,
    async create({ text, ...file }, folderId) {
      const saved = add(file, text);
      if (binned.has(folderId)) moveToBin(saved.id);
      return saved;
    },
    createFolder: async (name) => add({ name, role: 'folder' }),
    createSheet: async ({ csv, ...file }) => add(file, csv),
    readSheet: async (id) => get(id).text,
    async replace(id: string, text: string) {
      const saved = { ...get(id), text, checksum: `sum-${(writes += 1)}` };
      (files.has(id) ? files : binned).set(id, saved);
      return saved;
    },
    bin: async (id) => moveToBin(id),
    isThere: async (id) => files.has(id),
    email: async () => account,
  };
  return { drive, files, moveToBin, signInAs: (value: string) => (account = value), backups: () => [...files.values()].filter(({ role }) => role === 'backup'), writes: () => writes, setDown: (value: boolean) => (isDown = value) };
}

async function device(cloud: GoogleDrive, passphrase: string | null = PASSPHRASE, { settings = createMemorySettings({ finnhubKey: 'demo-key' }), isStartingOver = false, appVersion = '0.6.0', isOnline = (): boolean => true, canReach = async (): Promise<boolean> => true } = {}) {
  const start = { portfolio: EMPTY_PORTFOLIO, backup: NEVER_CHANGED, sync: EMPTY_SYNC_RECORD };
  const store = createPortfolioStore(createMemoryRepository(start), start, () => time);
  const choices = await createChoices(settings, () => (time += 1));
  const cache = createMemoryHistoryCache();
  const history = createSharedHistory(cache, () => true, () => time);
  const backups = await createBackups(settings, '0.6.0', choices, history);
  // Fewer rounds than the real one, so the tests are quick.
  if (passphrase) await backups.useLock({ ...(await createLock(passphrase, 1)), madeAt: (time += 1) });
  let token: string | null = 'pass';
  let email: string | null = null;
  let mustAsk = false;
  // As the real one does, it refuses everything without a pass.
  const drive = Object.fromEntries(Object.entries(cloud).map(([name, call]) => [name, async (...given: unknown[]) => {
    if (!token) throw new DriveError('signed-out');
    return (call as (...all: unknown[]) => unknown)(...given);
  }])) as unknown as GoogleDrive;
  const signIn = {
    isOffered: true, token: () => token, email: () => email, setEmail: async (value: string) => void (email = value), begin: async () => true, canReach,
    needsUser: () => token === null,
    renewQuietly: async () => undefined, dropToken: async (isWrong?: boolean) => {
      token = null;
      mustAsk = isWrong ?? false;
    }, forget: async () => void (token = null),
  };
  const sync = await createDriveSync({ settings, portfolio: store, backups, choices, history, signIn, signInProblem: null, justSignedIn: true, isStartingOver, appVersion, drive, now: () => time, isOnline });
  const cash = (balance: number) => store.edit((p) => setCash(p, { id: crypto.randomUUID(), balance, enteredAt: (time += 1_000), note: null }));
  const balance = () => latestCash(store.get().portfolio)?.balance;
  /** A sync, and then the price history that follows it. */
  const syncAll = async () => {
    await sync.sync();
    await vi.waitFor(() => expect(sync.isWorking()).toBe(false));
  };
  return { store, backups, choices, cache, history, syncAll, sync, settings, cash, balance, mustAsk: () => mustAsk, setToken: (value: string | null) => (token = value) };
}

async function pair() {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive);
  await phone.cash(100);
  await phone.sync.join('combine', null);
  const pad = await device(cloud.drive, null);
  await pad.sync.join('combine', PASSPHRASE);
  return { cloud, phone, pad };
}

it('gives a second device everything, once it knows the passphrase', async () => {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive);
  await phone.cash(100);
  await phone.sync.join('combine', null);

  const pad = await device(cloud.drive, null);
  expect(await pad.sync.look()).toEqual({ hasCopies: true, needsPassphrase: true });
  await expect(pad.sync.join('combine', 'some other words')).rejects.toThrow('isn’t the passphrase');
  expect(pad.sync.state.get().stage).toBe('joining');
  await pad.sync.join('combine', ` ${PASSPHRASE} `);
  expect(pad.balance()).toBe(100);
  expect(pad.sync.state.get()).toMatchObject({ stage: 'on', status: 'synced' });
});

it('gets everything back when the data on a device is damaged, what only that device had sent included', async () => {
  const { cloud, phone, pad } = await pair();
  await pad.cash(200);
  await pad.sync.sync();
  await phone.sync.sync();
  // The other device hasn't seen this one yet.
  await phone.cash(300);
  await phone.sync.sync();

  const again = await device(cloud.drive, null, { settings: phone.settings, isStartingOver: true });
  await again.backups.useLock(phone.backups.lock() as never);
  expect(again.sync.state.get().stage).toBe('joining');
  await again.sync.join('combine', null);
  expect(again.balance()).toBe(300);
  await pad.sync.sync();
  expect(pad.balance()).toBe(300);
});

it('carries changes both ways, and then goes quiet', async () => {
  const { cloud, phone, pad } = await pair();
  await pad.cash(90);
  await pad.sync.sync();
  await phone.sync.sync();
  expect(phone.balance()).toBe(90);
  await pad.sync.sync();
  await phone.sync.sync();
  const writes = cloud.writes();
  for (const each of [phone, pad, phone, pad]) await each.sync.sync();
  expect(cloud.writes()).toBe(writes);
});

it('loses nothing when both devices change something before either sends', async () => {
  const { phone, pad } = await pair();
  await phone.cash(80);
  await pad.cash(70);
  await Promise.all([phone.sync.sync(), pad.sync.sync()]);
  await phone.sync.sync();
  await pad.sync.sync();
  await phone.sync.sync();
  expect([phone.balance(), pad.balance()]).toEqual([70, 70]);
  const [clash] = phone.store.get().sync.clashes;
  if (!clash) throw new Error('no clash');
  await phone.store.answerClash(clash, 'other');
  await phone.sync.sync();
  await pad.sync.sync();
  expect([phone.balance(), pad.balance()]).toEqual([80, 80]);
  expect(pad.store.get().sync.clashes).toEqual([]);
});

it('keeps only encrypted text in Drive, and never the price keys', async () => {
  const { cloud, phone } = await pair();
  time += MINUTE;
  await phone.sync.sync();
  const everything = [...cloud.files.values()].map(({ text, name }) => name + text).join();
  expect(everything).not.toMatch(/demo-key|balance|cashEntries/);
});

it('backs up by itself, once a run of changes has ended', async () => {
  const { cloud, phone, pad } = await pair();
  expect(cloud.backups()).toHaveLength(0);
  time += MINUTE;
  await phone.sync.sync();
  expect(cloud.backups()).toHaveLength(1);
  expect(phone.store.get().backup.firstUnsavedChangeAt).toBeNull();
  // The other device sees that its data is backed up, and doesn't make a copy of its own.
  await pad.sync.sync();
  expect(pad.store.get().backup.firstUnsavedChangeAt).toBeNull();
  time += 60 * MINUTE;
  await pad.sync.sync();
  expect(cloud.backups()).toHaveLength(1);
});

it('keeps one automatic backup for each day of changes, and seven in all', async () => {
  const { cloud, phone } = await pair();
  for (let day = 0; day < 9; day += 1) {
    for (const balance of [day, day + 0.5]) {
      await phone.cash(balance);
      time += MINUTE;
      await phone.sync.sync();
    }
    time += DAY;
  }
  const list = await phone.sync.listBackups();
  expect(list).toHaveLength(7);
  expect(new Set(list.map(({ name }) => name.slice(0, 20))).size).toBe(7);
  expect(cloud.backups()).toHaveLength(7);
});

it('doesn’t replace a backup the user asked for with an automatic one', async () => {
  const { cloud, phone } = await pair();
  await phone.sync.backUpNow();
  await phone.cash(5);
  time += MINUTE;
  await phone.sync.sync();
  expect(cloud.backups().map(({ isAutomatic }) => isAutomatic)).toEqual([false, true]);
});

it('says how far a backup has got, and stops saying so when it fails', async () => {
  const { cloud, phone } = await pair();
  const steps: [string, number][] = [];
  const backup = phone.sync.backUpNow((step, fraction) => steps.push([step, fraction]));
  expect(phone.sync.isWorking()).toBe(true);
  await backup;
  expect(phone.sync.isWorking()).toBe(false);
  const fractions = steps.map(([, fraction]) => fraction);
  expect(steps.length).toBeGreaterThan(3);
  expect(fractions).toEqual([...fractions].sort((a, b) => a - b));
  expect(Math.max(...fractions)).toBeLessThan(1);

  steps.length = 0;
  cloud.setDown(true);
  await expect(phone.sync.backUpNow((step, fraction) => steps.push([step, fraction]))).rejects.toThrow('offline');
  expect(steps).toHaveLength(1);
  expect(phone.sync.isWorking()).toBe(false);
});

it('says so when the first sync after connecting doesn’t finish, and stays connected', async () => {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive);
  await expect(phone.sync.join('combine', null, (step) => {
    if (step.startsWith('Syncing')) cloud.setDown(true);
  })).rejects.toThrow('offline');
  expect(phone.sync.state.get().stage).toBe('on');
  cloud.setDown(false);
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe('synced');
});

it('restores an old backup on both devices, without the newer data coming back', async () => {
  const { phone, pad } = await pair();
  await phone.sync.backUpNow();
  await pad.cash(1);
  await pad.sync.sync();
  const [backup] = await phone.sync.listBackups();
  const opened = await phone.backups.openHere(await phone.sync.readBackup(backup?.id ?? ''));
  if (!opened) throw new Error('locked');
  await phone.sync.restore(opened);
  await pad.sync.sync();
  await phone.sync.sync();
  expect([phone.balance(), pad.balance()]).toEqual([100, 100]);
});

it('says it needs an update when another device has a newer version, and still sends and backs up its own', async () => {
  const { cloud, phone, pad } = await pair();
  const lock = pad.backups.lock();
  const phoneId = (await phone.settings.get('drive'))?.deviceId;
  const padFile = [...cloud.files.values()].find(({ role, deviceId }) => role === 'device' && deviceId !== phoneId);
  if (!lock || !padFile) throw new Error('not ready');
  await cloud.drive.replace(padFile.id, await seal({ portfolioFormat: PORTFOLIO_FORMAT + 1 }, lock));
  await phone.cash(70);
  await phone.sync.sync();
  expect(phone.sync.state.get()).toMatchObject({ status: 'old-version', problem: null });
  await phone.sync.backUpNow();
  expect(phone.sync.state.get().status).toBe('old-version');
  expect([phone.balance(), cloud.backups().length]).toEqual([70, 1]);

  // Once this device is updated, or that one sends something it can read.
  await pad.cash(80);
  await pad.sync.sync();
  await phone.sync.sync();
  expect([phone.sync.state.get().status, phone.balance()]).toEqual(['synced', 80]);
});

it('can start from what is in Drive instead of adding to it', async () => {
  const { cloud } = await pair();
  const old = await device(cloud.drive, 'a different one entirely');
  await old.cash(5);
  expect(await old.sync.look()).toEqual({ hasCopies: true, needsPassphrase: true });
  await old.sync.join('drive', PASSPHRASE);
  expect(old.store.get().portfolio.cashEntries.map(({ balance }) => balance)).toEqual([100]);
});

it('asks for the new passphrase after it was changed on the other device', async () => {
  const { phone, pad } = await pair();
  await phone.backups.useLock({ ...(await createLock('another four made up words', 1)), madeAt: (time += 1) });
  await phone.cash(7);
  await phone.sync.sync();
  await pad.sync.sync();
  expect(pad.sync.state.get().status).toBe('passphrase');
  await pad.cash(8);
  await expect(pad.sync.unlock(PASSPHRASE)).rejects.toThrow('isn’t the passphrase');
  // The phone isn't troubled by a device that is still behind.
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe('synced');
  await pad.sync.unlock('another four made up words');
  expect(pad.sync.state.get().status).toBe('synced');
  await phone.sync.sync();
  expect(phone.balance()).toBe(8);
});

it('says when it is offline or signed out, and catches up afterwards', async () => {
  const { cloud, phone, pad } = await pair();
  cloud.setDown(true);
  await phone.cash(3);
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe('offline');
  cloud.setDown(false);
  phone.setToken(null);
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe('sign-in');
  phone.setToken('new');
  await phone.sync.sync();
  await pad.sync.sync();
  expect(pad.balance()).toBe(3);
});

it('syncs and backs up while the device wrongly says it is offline', async () => {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive, PASSPHRASE, { isOnline: () => false });
  await phone.cash(100);
  await phone.sync.join('combine', null);
  await phone.cash(3);
  time += MINUTE;
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe('synced');
  expect(cloud.backups()).toHaveLength(1);
});

it.each([[true, 'sign-in'], [false, 'offline']] as const)('asks for a sign-in while the device says it is offline only if Google answers (%s)', async (isThere, status) => {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive, PASSPHRASE, { isOnline: () => false, canReach: async () => isThere });
  await phone.cash(100);
  await phone.sync.join('combine', null);
  phone.setToken(null);
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe(status);
});

it('reports a damaged file, changes nothing, and still sends its own data', async () => {
  const { cloud, phone, pad } = await pair();
  const [theirs] = [...cloud.files.values()].filter(({ role }) => role === 'device').slice(-1);
  if (!theirs) throw new Error('no file');
  cloud.files.set(theirs.id, { ...theirs, text: '{"app":"other"}', checksum: 'bad' });
  await phone.cash(4);
  await phone.sync.sync();
  expect(phone.sync.state.get()).toMatchObject({ status: 'problem', problem: expect.stringMatching(/other device/) as string });
  expect(phone.balance()).toBe(4);
  // The other device notices that its file is no longer what it sent, and puts it right.
  await pad.sync.sync();
  expect(pad.balance()).toBe(4);
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe('synced');
});

it('reads a file left by a device with an old passphrase only once', async () => {
  const { cloud, phone } = await pair();
  const [mine] = [...cloud.files.values()].filter(({ role }) => role === 'device');
  if (!mine) throw new Error('no file');
  const old = { ...(await createLock('an older passphrase', 1)), madeAt: 1 };
  cloud.files.set('left-over', { ...mine, id: 'left-over', deviceId: 'gone', text: await seal({}, old), checksum: 'old' });
  await phone.sync.sync();
  const seen: string[] = [];
  phone.sync.state.subscribe(() => seen.push(phone.sync.state.get().status));
  await phone.sync.sync();
  expect(new Set(seen)).toEqual(new Set(['synced']));
});

it('doesn’t say that anything is syncing while graph prices are saved', async () => {
  const { cloud, phone } = await pair();
  await phone.syncAll();
  const writes = cloud.writes();
  const seen: string[] = [];
  phone.sync.state.subscribe(() => seen.push(phone.sync.state.get().status));
  await phone.history.cache.putIntraday('stock:DEMO1', 5, { currency: 'USD', points: [{ time, price: 10 }], savedAt: time });
  await phone.syncAll();
  expect(new Set(seen)).toEqual(new Set(['synced']));
  expect(cloud.writes()).toBe(writes);
});

it('makes one file for each device, even if it is asked to sync many times at once', async () => {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive);
  await phone.cash(1);
  await phone.sync.join('combine', null);
  await phone.cash(2);
  await Promise.all([phone.sync.sync(), phone.sync.sync(), phone.sync.sync()]);
  expect([...cloud.files.values()].map(({ role }) => role).sort()).toEqual(['device', 'folder']);
});

it('shares nothing until the user has joined, and nothing after they disconnect', async () => {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive);
  await phone.cash(1);
  await phone.sync.sync();
  expect(cloud.files.size).toBe(0);
  await phone.sync.join('combine', null);
  await phone.sync.disconnect();
  const writes = cloud.writes();
  await phone.cash(2);
  await phone.sync.sync();
  expect(cloud.writes()).toBe(writes);
  expect(await phone.settings.get('drive')).toBeUndefined();
});

it('stops and says so when the user signs in to a different Google account', async () => {
  const { cloud, phone, pad } = await pair();
  cloud.signInAs('second@demo');
  phone.setToken('second');
  await phone.cash(60);
  const writes = cloud.writes();
  for (let time = 0; time < 2; time += 1) {
    await phone.sync.sync();
    expect(phone.sync.state.get()).toMatchObject({ status: 'sign-in', email: 'first@demo', problem: expect.stringMatching(/second@demo.*first@demo/) as string });
  }
  // Renewing by itself could bring the wrong account straight back.
  expect(phone.mustAsk()).toBe(true);
  await expect(phone.sync.backUpNow()).rejects.toThrow('second@demo');
  expect(cloud.writes()).toBe(writes);

  cloud.signInAs('First@demo');
  phone.setToken('third');
  await phone.sync.sync();
  expect(phone.sync.state.get()).toMatchObject({ status: 'synced', problem: null });
  await pad.sync.sync();
  expect(pad.balance()).toBe(60);
});

it('shows no backups from a different Google account', async () => {
  const { cloud, phone } = await pair();
  await phone.sync.backUpNow();
  cloud.signInAs('second@demo');
  phone.setToken('second');
  await expect(phone.sync.listBackups()).rejects.toThrow();
  expect(phone.sync.state.get().status).toBe('sign-in');
});

it('says so whenever a request the user made finds the sign-in has lapsed', async () => {
  const { phone } = await pair();
  await phone.sync.backUpNow();
  const [backup] = await phone.sync.listBackups();
  for (const request of [() => phone.sync.listBackups(), () => phone.sync.readBackup(backup?.id ?? ''), () => phone.sync.look(), () => phone.sync.unlock(PASSPHRASE)]) {
    phone.setToken('pass');
    await phone.sync.sync();
    expect(phone.sync.state.get().status).toBe('synced');
    phone.setToken(null);
    await expect(request()).rejects.toThrow('Sign in to Google again');
    expect(phone.sync.state.get().status).toBe('sign-in');
  }
});

it('can move to a different Google account by disconnecting first', async () => {
  const { cloud, phone } = await pair();
  await phone.sync.disconnect();
  cloud.signInAs('second@demo');
  phone.setToken('second');
  await phone.sync.look();
  await phone.sync.join('combine', null);
  expect(phone.sync.state.get()).toMatchObject({ status: 'synced', email: 'second@demo' });
});

it.each(['deleted', 'in the bin'])('makes a new sync file when its own is %s, while the app stays open', async (where) => {
  const { cloud, phone, pad } = await pair();
  for (const { id, role } of [...cloud.files.values()]) {
    if (role !== 'device') continue;
    if (where === 'deleted') cloud.files.delete(id);
    else cloud.moveToBin(id);
  }
  // Even with nothing new to send, the file has to be there before it can say Synced.
  await phone.sync.sync();
  expect(phone.sync.state.get().status).toBe('synced');
  expect([...cloud.files.values()].filter(({ role }) => role === 'device')).toHaveLength(1);
  await phone.cash(55);
  await phone.sync.sync();
  await pad.sync.sync();
  expect(pad.balance()).toBe(55);
  expect([...cloud.files.values()].filter(({ role }) => role === 'device')).toHaveLength(2);
});

it('makes a new folder when the whole folder is in the bin', async () => {
  const { cloud, phone, pad } = await pair();
  for (const id of [...cloud.files.keys()]) cloud.moveToBin(id);
  await phone.cash(45);
  await phone.sync.sync();
  await pad.sync.sync();
  expect(pad.balance()).toBe(45);
  expect([...cloud.files.values()].filter(({ role }) => role === 'folder')).toHaveLength(1);
});

it('shares chart options and accepted accounts, each on its own', async () => {
  const { phone, pad } = await pair();
  phone.choices.change({ accounts: ['sha256:1'] });
  pad.choices.change({ chart: { ...pad.choices.get().chart, volumes: true } });
  for (const each of [phone, pad, phone]) await each.sync.sync();
  expect(phone.choices.get()).toEqual(pad.choices.get());
  expect(phone.choices.get()).toMatchObject({ accounts: ['sha256:1'], chart: { volumes: true } });
  pad.choices.change({ accounts: [] });
  for (const each of [pad, phone, pad]) await each.sync.sync();
  expect(phone.choices.get().accounts).toEqual([]);
});

it('shares the amount planned on Cash and shares, and the later one wins when both changed it while apart', async () => {
  const { phone, pad } = await pair();
  phone.choices.change({ plannedAmount: { side: 'sell', amount: 10_000 } });
  for (const each of [phone, pad]) await each.sync.sync();
  expect(pad.choices.get().plannedAmount).toEqual({ side: 'sell', amount: 10_000 });
  phone.choices.change({ plannedAmount: { side: 'sell', amount: 2000 } });
  pad.choices.change({ plannedAmount: { side: 'buy', amount: 700 } });
  for (const each of [phone, pad, phone]) await each.sync.sync();
  for (const each of [phone, pad]) expect(each.choices.get().plannedAmount).toEqual({ side: 'buy', amount: 700 });
});

it('syncs with a device that still has price alerts, without taking them in or telling it to delete them', async () => {
  const { phone, pad } = await pair();
  const alert = { id: 'a', instrumentId: 'stock:DEMO1', price: 12, currency: 'USD' };
  const { records } = pad.choices;
  // As a version before 0.23.0 sends them.
  pad.choices.records = () => ({ ...records(), 'alert a': { value: alert, changedAt: time }, 'analysis alerts': { value: false, changedAt: time } });
  await pad.cash(70);
  pad.choices.change({ chart: { ...pad.choices.get().chart, volumes: true } });
  for (const each of [pad, phone, pad, phone]) await each.sync.sync();
  expect(phone.balance()).toBe(70);
  expect(phone.choices.get().chart.volumes).toBe(true);
  expect(Object.keys(phone.choices.records())).toEqual(['chart volumes']);
});

it('leaves alerts saved by an earlier version where they are, and sends nothing about them', async () => {
  const old = { priceAlerts: [{ id: 'a', instrumentId: 'stock:DEMO1', price: 12, currency: 'USD' }], choiceTimes: { 'alert a': 5, 'analysis alerts': 6 }, analysisOptions: { alerts: false } };
  const settings = createMemorySettings(old as object);
  const { drive } = pretendDrive();
  const phone = await device(drive, PASSPHRASE, { settings });
  expect(phone.choices.records()).toEqual({});
  phone.choices.change({ chart: { ...phone.choices.get().chart, volumes: true } });
  await phone.sync.join('combine', null);
  expect(Object.keys(phone.choices.records())).toEqual(['chart volumes']);
  expect(await settings.get('priceAlerts' as never)).toEqual(old.priceAlerts);
});

it('takes in after an update what the version before it didn’t know, though the other device sends nothing new', async () => {
  const { cloud, phone, pad } = await pair();
  pad.choices.change({ showsInsights: true });
  for (const each of [pad, phone]) await each.sync.sync();
  // As a version from before that choice leaves it: the copy is read, and the choice left out.
  await phone.settings.set('showsInsights', false);
  await phone.settings.set('choiceTimes', {});
  const open = async (appVersion: string) => {
    const opened = await device(cloud.drive, null, { settings: phone.settings, appVersion });
    await opened.backups.useLock(phone.backups.lock() as never);
    await opened.sync.sync();
    return opened.choices.get().showsInsights;
  };
  expect(await open('0.6.0')).toBe(false);
  expect(await open('0.6.1')).toBe(true);
});

const pricesOn = (checkedOn: string): SavedSeries => ({ series: { currency: 'USD', closes: [{ date: '2026-01-02', close: 10 }] }, checkedOn });
const historyFiles = (cloud: ReturnType<typeof pretendDrive>) => [...cloud.files.values()].filter(({ role }) => role === 'history');

it('sends daily prices once a run of downloads has ended, and gives them to a new device', async () => {
  const cloud = pretendDrive();
  const phone = await device(cloud.drive);
  await phone.history.cache.putSeries('stock:DEMO1', pricesOn('2026-01-05'));
  await phone.sync.join('combine', null);
  await phone.syncAll();
  expect(historyFiles(cloud)).toEqual([]);
  time += 2 * MINUTE;
  await phone.syncAll();
  const [file] = historyFiles(cloud);
  expect(file?.text).toBeDefined();
  expect(file?.text).not.toContain('DEMO1');

  const pad = await device(cloud.drive, null);
  await pad.sync.join('combine', PASSPHRASE);
  expect(await pad.cache.getSeries('stock:DEMO1')).toEqual(pricesOn('2026-01-05'));

  // Then it goes quiet, until there is a new day or a new stock.
  time += 2 * MINUTE;
  for (const each of [phone, pad, phone, pad]) await each.syncAll();
  const writes = cloud.writes();
  await pad.history.cache.putSeries('stock:DEMO2', pricesOn('2026-01-05'));
  time += 2 * MINUTE;
  for (const each of [phone, pad, phone, pad]) await each.syncAll();
  expect(cloud.writes()).toBe(writes + 1);
  expect(await phone.cache.getSeries('stock:DEMO2')).toBeDefined();
});

it('replaces price history that is damaged, binned or locked with an old passphrase', async () => {
  const { cloud, phone } = await pair();
  await phone.history.cache.putSeries('stock:DEMO1', pricesOn('2026-01-05'));
  time += 2 * MINUTE;
  await phone.syncAll();
  const file = () => {
    const [found] = historyFiles(cloud);
    if (!found) throw new Error('no price history');
    return found;
  };
  cloud.files.set(file().id, { ...file(), text: 'damaged', checksum: 'bad' });
  await phone.syncAll();
  expect(file().text).not.toBe('damaged');

  cloud.moveToBin(file().id);
  await phone.syncAll();
  const before = file().text;

  await phone.backups.useLock({ ...(await createLock('another four made up words', 1)), madeAt: (time += 1) });
  await phone.syncAll();
  expect(file().text).not.toBe(before);
  expect(phone.sync.state.get().status).toBe('synced');
});

it('stays synced when price history can’t be sent, and leaves it a while', async () => {
  const cloud = pretendDrive();
  let tries = 0;
  const create: GoogleDrive['create'] = async (file, folderId) => {
    if (file.role !== 'history') return cloud.drive.create(file, folderId);
    tries += 1;
    throw new DriveError('unreachable');
  };
  const phone = await device({ ...cloud.drive, create });
  await phone.history.cache.putSeries('stock:DEMO1', pricesOn('2026-01-05'));
  time += 2 * MINUTE;
  await phone.sync.join('combine', null);
  for (let turn = 0; turn < 3; turn += 1) await phone.syncAll();
  expect(tries).toBe(1);
  expect(phone.sync.state.get()).toMatchObject({ status: 'synced', problem: null });
  time += 31 * MINUTE;
  await phone.syncAll();
  expect(tries).toBe(2);
});

it('makes one statement inbox for every device, and reads its rows', async () => {
  const { cloud, phone, pad } = await pair();
  expect(await phone.sync.inbox.look()).toBeNull();
  expect(await phone.sync.inbox.create()).toEqual({ statements: [], unreadable: [] });
  expect(await pad.sync.inbox.create()).toEqual({ statements: [], unreadable: [] });
  const sheets = [...cloud.files.values()].filter(({ role }) => role === 'inbox');
  expect(sheets).toHaveLength(1);
  const [sheet] = sheets;
  if (!sheet) throw new Error('no sheet');
  expect(sheet.text).toBe('version,key,contents,checksum');

  cloud.files.set(sheet.id, { ...sheet, text: `${sheet.text}\r\n1,demo-1,"{""cash"":1}",sha256:00\r\n1,demo-2,{},sha256:01\r\n` });
  expect(await pad.sync.inbox.look()).toEqual({ statements: [], unreadable: ['demo-1', 'demo-2'] });
  await phone.syncAll();
  expect(phone.sync.state.get().status).toBe('synced');

  cloud.moveToBin(sheet.id);
  expect(await phone.sync.inbox.look()).toBeNull();
});

it('finds an inbox that a list of files doesn’t show yet, and keeps sync out of its problems', async () => {
  const cloud = pretendDrive();
  let fault: DriveError['reason'] | null = null;
  const phone = await device({
    ...cloud.drive,
    list: async () => (await cloud.drive.list()).filter(({ role }) => role !== 'inbox'),
    readSheet: async (id) => {
      if (fault) throw new DriveError(fault);
      return cloud.drive.readSheet(id);
    },
  });
  await expect(phone.sync.inbox.look()).rejects.toThrow('Connect Google Drive first.');
  await phone.sync.join('combine', null);
  await phone.sync.inbox.create();
  await phone.sync.inbox.create();
  expect([...cloud.files.values()].filter(({ role }) => role === 'inbox')).toHaveLength(1);

  fault = 'refused';
  await expect(phone.sync.inbox.look()).rejects.toThrow('Google Drive refused');
  expect(phone.sync.state.get()).toMatchObject({ status: 'synced', problem: null });
  fault = 'signed-out';
  await expect(phone.sync.inbox.look()).rejects.toThrow('Sign in to Google again');
  expect(phone.sync.state.get().status).toBe('sign-in');
});

it('shows every device what one asked for in Insights, as plain text', async () => {
  const { cloud, phone, pad } = await pair();
  expect(await pad.sync.insightsWishes.read()).toBeNull();
  await phone.sync.insightsWishes.write('more on coins');
  expect(await pad.sync.insightsWishes.read()).toBe('more on coins');
  await pad.sync.insightsWishes.remove();
  expect(await phone.sync.insightsWishes.read()).toBeNull();
  expect([...cloud.files.values()].some(({ role }) => role === 'wishes')).toBe(false);
});

it('keeps one summary for every device, and removes it for them all', async () => {
  const { cloud, phone, pad } = await pair();
  const summaries = () => [...cloud.files.values()].filter(({ role }) => role === 'summary');
  await phone.sync.summaryFile.write('from the phone');
  await pad.sync.summaryFile.write('from the pad');
  expect(summaries()).toMatchObject([{ name: 'Portfolio summary.txt', text: 'from the pad' }]);
  await phone.syncAll();
  expect(phone.sync.state.get().status).toBe('synced');
  await phone.sync.summaryFile.remove();
  expect(summaries()).toHaveLength(0);
  expect(cloud.files.size).toBeGreaterThan(0);

  phone.setToken(null);
  await expect(phone.sync.summaryFile.write('x')).rejects.toThrow('Sign in to Google again');
  expect(phone.sync.state.get().status).toBe('sign-in');
});

it.each([[true, 'saving'], [false, 'offline']] as const)('never says synced while a change waits for a Google that doesn’t answer (says online: %s)', async (saysOnline, status) => {
  const cloud = pretendDrive();
  let list = cloud.drive.list;
  const phone = await device({ ...cloud.drive, list: () => list() }, PASSPHRASE, { isOnline: () => saysOnline });
  await phone.sync.join('combine', null);
  await phone.cash(100);
  await phone.syncAll();
  expect(phone.sync.state.get().status).toBe('synced');

  let giveUp = () => {};
  list = () => new Promise((_, fail) => { giveUp = () => fail(new DriveError('unreachable')); });
  const looking = phone.sync.sync();
  await vi.waitFor(() => expect(phone.sync.isWorking()).toBe(true));
  // Nothing waits, so nothing has changed for the user.
  expect(phone.sync.state.get().status).toBe('synced');
  await phone.cash(200);
  void phone.sync.sync();
  await vi.waitFor(() => expect(phone.sync.state.get().status).toBe(status));
  giveUp();
  await looking;
  expect(phone.sync.state.get().status).toBe('offline');

  list = cloud.drive.list;
  await phone.syncAll();
  expect(phone.sync.state.get().status).toBe('synced');
});

it('sends a change made while the sync before it was still going', async () => {
  const cloud = pretendDrive();
  let list = cloud.drive.list;
  const phone = await device({ ...cloud.drive, list: () => list() });
  await phone.sync.join('combine', null);
  let answer = () => {};
  list = () => new Promise((resolve) => { answer = () => { list = cloud.drive.list; resolve(cloud.drive.list()); }; });
  const before = cloud.writes();
  const looking = phone.sync.sync();
  await vi.waitFor(() => expect(phone.sync.isWorking()).toBe(true));
  await new Promise((resolve) => setTimeout(resolve, 20));
  await phone.cash(300);
  void phone.sync.sync();
  await vi.waitFor(() => expect(phone.sync.state.get().status).toBe('saving'));
  answer();
  await looking;
  expect(phone.sync.state.get().status).toBe('synced');
  expect(cloud.writes()).toBeGreaterThan(before);
});

/** Settings on a device that cuts a save short, as an iPad can when it pauses the app. The words are those of the storage library. */
function interruptedSettings() {
  const settings = createMemorySettings();
  let left = 0;
  const cutShort: typeof settings = {
    ...settings,
    set: async (name, value) => {
      if (name === 'drive' && left > 0) {
        left -= 1;
        throw new DOMException('AbortError', 'AbortError');
      }
      await settings.set(name, value);
    },
  };
  return { settings: cutShort, cutShort: (times: number) => (left = times) };
}

it('saves its place again when the device cuts the save short', async () => {
  const cloud = pretendDrive();
  const { settings, cutShort } = interruptedSettings();
  const tablet = await device(cloud.drive, PASSPHRASE, { settings });
  await tablet.cash(100);
  await tablet.sync.join('combine', null);
  await tablet.cash(200);
  cutShort(1);
  time += 1_000;
  await tablet.syncAll();
  expect(tablet.sync.state.get()).toMatchObject({ status: 'synced', problem: null, lastSyncedAt: time });
  expect((await settings.get('drive'))?.lastSyncedAt).toBe(time);
});

it('says so in plain words when the save keeps failing, loses nothing, and recovers at the next sync', async () => {
  const cloud = pretendDrive();
  const { settings, cutShort } = interruptedSettings();
  const tablet = await device(cloud.drive, PASSPHRASE, { settings });
  await tablet.cash(100);
  await tablet.sync.join('combine', null);
  const phone = await device(cloud.drive, null);
  await phone.sync.join('combine', PASSPHRASE);
  await tablet.cash(200);
  cutShort(Infinity);
  await tablet.syncAll();
  const { status, problem } = tablet.sync.state.get();
  expect(status).toBe('problem');
  expect(problem).toMatch(/^This device couldn’t finish syncing/);
  expect(tablet.balance()).toBe(200);

  cutShort(0);
  await tablet.syncAll();
  await phone.syncAll();
  expect(tablet.sync.state.get()).toMatchObject({ status: 'synced', problem: null });
  expect([tablet.balance(), phone.balance()]).toEqual([200, 200]);
});

it('ends by itself when the device’s storage never answers, so an update isn’t held up for ever', async () => {
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  const saved = new Map<string, unknown>();
  let isStuck = false;
  const database = {
    get: async (_store: string, name: string) => saved.get(name),
    put: (_store: string, value: unknown, name: string) => (isStuck ? new Promise(() => undefined) : Promise.resolve(saved.set(name, value))),
  } as unknown as Database;
  const cloud = pretendDrive();
  const tablet = await device(cloud.drive, PASSPHRASE, { settings: createSettingsStore(database) });
  await tablet.cash(100);
  await tablet.sync.join('combine', null);
  await vi.waitFor(() => expect(tablet.sync.isWorking()).toBe(false));

  isStuck = true;
  await tablet.cash(200);
  void tablet.sync.sync();
  await new Promise((resolve) => setTimeout(resolve, 50));
  expect(tablet.sync.isWorking()).toBe(true);
  for (let second = 0; second < 16; second += 1) await vi.advanceTimersByTimeAsync(1_000);
  expect(tablet.sync.isWorking()).toBe(false);
  expect(tablet.sync.state.get()).toMatchObject({ status: 'problem', problem: expect.stringMatching(/^This device has stopped saving. Close the app fully/) as string });

  // The next one doesn't wait again, and what was entered still reaches the other devices.
  await tablet.cash(300);
  await tablet.sync.sync();
  expect(tablet.sync.isWorking()).toBe(false);
  const phone = await device(cloud.drive, null);
  await phone.sync.join('combine', PASSPHRASE);
  expect(phone.balance()).toBe(300);
});
