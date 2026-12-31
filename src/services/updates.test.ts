// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createUpdates, reopenForSure, switchBeforeStart } from './updates';

class PretendWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
}
class PretendRegistration extends EventTarget {
  installing: PretendWorker | null = null;
  waiting: PretendWorker | null = null;
  active: PretendWorker | null = null;
  update = vi.fn(async () => undefined);
  unregister = vi.fn(async () => true);
  /** A new version starts to download. */
  begin(): PretendWorker {
    this.installing = new PretendWorker();
    this.dispatchEvent(new Event('updatefound'));
    return this.installing;
  }
}

let registration: PretendRegistration;
let fetchVersion = vi.fn<(address: string) => Promise<Response>>();

/** Each pretend app listens to the page, which outlives it. Left there, it would act in the next test. */
let listening: Parameters<Document['addEventListener']>[] = [];
beforeEach(() => {
  const listen = document.addEventListener.bind(document);
  vi.spyOn(document, 'addEventListener').mockImplementation((...all: Parameters<Document['addEventListener']>) => { listening.push(all); listen(...all); });
  vi.useFakeTimers();
  reopen.mockClear();
  sessionStorage.clear();
  vi.stubEnv('PROD', true);
  registration = new PretendRegistration();
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: Object.assign(new EventTarget(), { controller: { postMessage: () => undefined }, register: async () => registration, getRegistration: async () => registration }) });
  fetchVersion = vi.fn(async () => new Response('{"version":"9.9.9"}'));
  vi.stubGlobal('fetch', fetchVersion);
});
afterEach(() => {
  for (const [type, listener] of listening) document.removeEventListener(type, listener);
  listening = [];
  vi.restoreAllMocks();
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

const reopen = vi.fn();
async function start(mayReopen = () => false) {
  const updates = createUpdates('1.0.0', mayReopen, reopen);
  await vi.advanceTimersByTimeAsync(0);
  return updates;
}
function finish(worker: PretendWorker): void {
  worker.state = 'installed';
  registration.installing = null;
  registration.waiting = worker;
}

it('is ready when the download ends, even if the version’s number never arrives', async () => {
  fetchVersion.mockImplementation(() => new Promise(() => undefined));
  const updates = await start();
  const worker = registration.begin();
  expect(updates.state.get()).toEqual({ stage: 'downloading', isSlow: false, hasReopened: false });
  finish(worker);
  worker.dispatchEvent(new Event('statechange'));
  expect(updates.state.get()).toEqual({ stage: 'ready', version: null, isOverdue: false });
});

it('notices a download that ended while the device slept, when no event came', async () => {
  const updates = await start();
  finish(registration.begin());
  await vi.advanceTimersByTimeAsync(5_000);
  expect(updates.state.get()).toEqual({ stage: 'ready', version: '9.9.9', isOverdue: false });
});

it('says when a download is slow', async () => {
  const updates = await start();
  registration.begin();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(updates.state.get()).toEqual({ stage: 'downloading', isSlow: true, hasReopened: false });
});

it('tries a failed download again a few times, and then waits for the next check', async () => {
  fetchVersion.mockImplementation(async () => new Response('{"version":"1.0.0"}'));
  const updates = await start();
  registration.update.mockClear();
  registration.update.mockImplementation(async () => {
    const worker = registration.begin();
    worker.state = 'redundant';
    registration.installing = null;
    worker.dispatchEvent(new Event('statechange'));
    return undefined;
  });
  await updates.check();
  expect(updates.state.get()).toEqual({ stage: 'current' });
  await vi.advanceTimersByTimeAsync(20 * 60_000);
  expect(registration.update).toHaveBeenCalledTimes(4);
});

it('leaves an old page within about a minute, if a newer version took over just as it opened and no event came', async () => {
  // The new version is in control already, so nothing is waiting or on its way.
  await start(() => true);
  await vi.advanceTimersByTimeAsync(62_000);
  expect(reopen).toHaveBeenCalledTimes(1);
});

it('says nothing and doesn’t reopen while the number is new but the files are old, and gets the version once it is out', async () => {
  const updates = await start(() => true);
  await vi.advanceTimersByTimeAsync(30_000);
  expect(updates.state.get()).toEqual({ stage: 'current' });
  registration.update.mockImplementation(async () => void registration.begin());
  await vi.advanceTimersByTimeAsync(35_000);
  expect(updates.state.get().stage).toBe('downloading');
  expect(reopen).not.toHaveBeenCalled();
});

it('after opening afresh, looks again 1, 5 and 10 minutes later before it says that it didn’t help', async () => {
  (await start()).reopen();
  // The page before is gone.
  vi.clearAllTimers();
  registration.update.mockClear();
  const updates = await start(() => true);
  await vi.advanceTimersByTimeAsync(9.9 * 60_000);
  expect(registration.update).toHaveBeenCalledTimes(3);
  expect(updates.state.get()).toEqual({ stage: 'current' });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(updates.state.get()).toMatchObject({ stage: 'ready', isOverdue: true });
});

it('keeps following a newer version when an older download is dropped for it', async () => {
  const updates = await start();
  const [older, newer] = [registration.begin(), registration.begin()];
  older.state = 'redundant';
  older.dispatchEvent(new Event('statechange'));
  expect(updates.state.get().stage).toBe('downloading');
  finish(newer);
  newer.dispatchEvent(new Event('statechange'));
  expect(updates.state.get().stage).toBe('ready');
});

it('is ready when the download turns out to have ended in some other way', async () => {
  const updates = await start();
  registration.begin().state = 'activated';
  registration.installing = null;
  await vi.advanceTimersByTimeAsync(5_000);
  expect(updates.state.get().stage).toBe('ready');
});

it('reopens the app when the new version never takes over, as an iPhone can lose touch with it', async () => {
  const updates = await start();
  finish(registration.begin());
  await vi.advanceTimersByTimeAsync(5_000);
  updates.switchNow();
  expect(registration.waiting?.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  expect(reopen).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(3_000);
  expect(reopen).toHaveBeenCalledTimes(1);
});

it('reopens once when the new version takes over', async () => {
  const updates = await start();
  finish(registration.begin());
  await vi.advanceTimersByTimeAsync(5_000);
  updates.switchNow();
  navigator.serviceWorker.dispatchEvent(new Event('controllerchange'));
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reopen).toHaveBeenCalledTimes(1);
});

it('reopens the app when a download goes nowhere, but only at a quiet moment', async () => {
  let isQuiet = false;
  await start(() => isQuiet);
  registration.begin();
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  expect(reopen).not.toHaveBeenCalled();
  isQuiet = true;
  await vi.advanceTimersByTimeAsync(1_000);
  expect(reopen).toHaveBeenCalledTimes(1);
});

describe('when only the worker in use can see that the new version has arrived', () => {
  const ask = vi.fn((message: { type: string }, ports?: MessagePort[]) => ports?.[0]?.postMessage(message.type === 'IS_ANY_WAITING'));
  beforeEach(() => {
    ask.mockClear();
    vi.useRealTimers();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'clearInterval', 'Date'] });
    Object.assign(navigator.serviceWorker, { controller: { postMessage: ask } });
  });
  const answered = () => new Promise((resolve) => setImmediate(() => setImmediate(resolve)));

  it('says it is ready, and switches through that worker', async () => {
    const updates = await start();
    registration.begin();
    await vi.advanceTimersByTimeAsync(5_000);
    await vi.waitFor(async () => { await answered(); expect(updates.state.get().stage).toBe('ready'); });
    updates.switchNow();
    expect(ask).toHaveBeenLastCalledWith({ type: 'PASS_ON_SKIP_WAITING' });
    expect(reopen).not.toHaveBeenCalled();
    // This page may miss the change too, so it opens afresh anyway.
    await vi.advanceTimersByTimeAsync(3_000);
    expect(reopen).toHaveBeenCalledTimes(1);
  });
});

it('says a new version is overdue when it has been ready for a minute, whatever holds it', async () => {
  const updates = await start(() => false);
  finish(registration.begin());
  await vi.advanceTimersByTimeAsync(5_000);
  expect(updates.state.get()).toEqual({ stage: 'ready', version: '9.9.9', isOverdue: false });
  await vi.advanceTimersByTimeAsync(60_000);
  expect(updates.state.get()).toEqual({ stage: 'ready', version: '9.9.9', isOverdue: true });
});

it('says at once that opening afresh did not help, when the same download is still going', async () => {
  await start(() => true);
  registration.begin();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(reopen).toHaveBeenCalledTimes(1);

  const updates = await start(() => true);
  expect(updates.state.get()).toEqual({ stage: 'downloading', isSlow: true, hasReopened: true });
  finish(registration.installing as PretendWorker);
  await vi.advanceTimersByTimeAsync(5_000);
  expect(updates.state.get().stage).toBe('ready');
});

it.each(['a stuck download', 'a stuck switch'])('does not keep reopening by itself for %s', async (problem) => {
  await start(() => true);
  const worker = registration.begin();
  if (problem === 'a stuck switch') finish(worker);
  await vi.advanceTimersByTimeAsync(2 * 60_000);
  expect(reopen).toHaveBeenCalledTimes(1);

  // The page has opened again, and it is still stuck.
  const updates = await start(() => true);
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  expect(reopen).toHaveBeenCalledTimes(1);
  updates.reopen();
  expect(reopen).toHaveBeenCalledTimes(2);
});

it('opens the page again if the first try never lands, and stops after a few', async () => {
  const reload = vi.fn();
  reopenForSure(reload);
  await vi.advanceTimersByTimeAsync(9_000);
  expect(reload).toHaveBeenCalledTimes(1);
  await vi.advanceTimersByTimeAsync(2_000);
  expect(reload).toHaveBeenCalledTimes(2);
  await vi.advanceTimersByTimeAsync(10 * 60_000);
  expect(reload).toHaveBeenCalledTimes(4);
});

it('gives up on a check that never answers', async () => {
  const updates = await start();
  registration.update.mockImplementation(() => new Promise(() => undefined));
  const done = vi.fn();
  void updates.check().then(done);
  await vi.advanceTimersByTimeAsync(10_000);
  expect(done).toHaveBeenCalled();
});

it('opens the app even if the browser never says whether a version is waiting', async () => {
  Object.assign(navigator.serviceWorker, { getRegistration: () => new Promise(() => undefined) });
  const opened = vi.fn();
  void switchBeforeStart().then(opened);
  await vi.advanceTimersByTimeAsync(3_000);
  expect(opened).toHaveBeenCalledWith(false);
});

it.each(['finds nothing', 'never answers', 'fails'])('says a published version is ready when the browser %s, and opens afresh for it once', async (problem) => {
  registration.update.mockImplementation(() => (problem === 'never answers' ? new Promise(() => undefined) : problem === 'fails' ? Promise.reject(new Error('No')) : Promise.resolve(undefined)));
  const updates = await start(() => true);
  const result = updates.check();
  await vi.advanceTimersByTimeAsync(10_000);
  expect(await result).toBe('found');
  expect(updates.state.get()).toEqual({ stage: 'ready', version: '9.9.9', isOverdue: false });
  await vi.advanceTimersByTimeAsync(1_000);
  expect(reopen).toHaveBeenCalledTimes(1);

  // Opening afresh didn't help. It says so again, and leaves the next step to the user.
  const again = await start(() => true);
  await vi.advanceTimersByTimeAsync(60 * 60_000);
  expect(again.state.get()).toEqual({ stage: 'ready', version: '9.9.9', isOverdue: true });
  expect(reopen).toHaveBeenCalledTimes(1);
  expect(registration.unregister).not.toHaveBeenCalled();
});

async function startStillCutOff() {
  (await start()).reopen();
  reopen.mockClear();
  const updates = await start();
  await updates.check();
  expect(updates.state.get().stage).toBe('ready');
  return updates;
}

/** The site has a newer version number and a page. The script that page asks for may be gone. */
function siteAnswers({ hasScript }: { hasScript: boolean }) {
  fetchVersion.mockImplementation(async (address: string) => {
    if (address.includes('version.json')) return Response.json({ version: '9.9.9' });
    if (address.includes('assets/')) return new Response('', { status: hasScript ? 200 : 404 });
    return new Response('<script type="module" crossorigin src="/muz-portfolio/assets/index-a.js"></script>');
  });
}

it('lets go of the version it holds when opening afresh did not help and the user taps Update', async () => {
  const updates = await startStillCutOff();
  siteAnswers({ hasScript: true });
  updates.switchNow();
  await vi.advanceTimersByTimeAsync(0);
  expect(registration.unregister).toHaveBeenCalledTimes(1);
  expect(reopen).toHaveBeenCalledTimes(1);
});

it('keeps the version it holds while the site still gives the page of another version', async () => {
  const updates = await startStillCutOff();
  siteAnswers({ hasScript: false });
  updates.switchNow();
  await vi.advanceTimersByTimeAsync(0);
  expect(registration.unregister).not.toHaveBeenCalled();
});

it('keeps the version it holds while offline, because the app could not open without it', async () => {
  const updates = await startStillCutOff();
  fetchVersion.mockRejectedValue(new Error('Offline'));
  updates.switchNow();
  await vi.advanceTimersByTimeAsync(0);
  expect(registration.unregister).not.toHaveBeenCalled();
  expect(reopen).not.toHaveBeenCalled();
  expect(await updates.check()).toBe('failed');
});

it('finds a download whose events were all missed', async () => {
  const updates = await start();
  finish(new PretendWorker());
  expect(await updates.check()).toBe('found');
  updates.switchNow();
  expect(registration.waiting?.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
});

it.each(['1.0.0', '0.10.0'])('says it is the newest when %s is published', async (published) => {
  fetchVersion.mockImplementation(async () => new Response(JSON.stringify({ version: published })));
  const updates = await start();
  expect(await updates.check()).toBe('newest');
  expect(updates.state.get()).toEqual({ stage: 'current' });
});

it('still finds a new version when the browser never answers as the app opens', async () => {
  Object.assign(navigator.serviceWorker, { register: () => new Promise(() => undefined) });
  const updates = await start();
  await vi.advanceTimersByTimeAsync(10_000);
  document.dispatchEvent(new Event('visibilitychange'));
  await vi.advanceTimersByTimeAsync(20_000);
  expect(updates.state.get()).toMatchObject({ stage: 'ready', version: '9.9.9' });
});

describe('on a new copy of the app that hasn’t been opened a second time', () => {
  beforeEach(() => void Object.assign(navigator.serviceWorker, { controller: null }));

  it('waits for the new version to arrive before it opens afresh', async () => {
    registration.active = new PretendWorker();
    const updates = await start(() => true);
    registration.update.mockImplementation(async () => void registration.begin());
    document.dispatchEvent(new Event('visibilitychange'));
    await vi.advanceTimersByTimeAsync(30_000);
    expect(updates.state.get().stage).toBe('downloading');
    expect(reopen).not.toHaveBeenCalled();
    // Nothing is using the older version, so the new one goes straight in, with no wait.
    const worker = registration.installing as PretendWorker;
    worker.state = 'activating';
    registration.installing = null;
    worker.dispatchEvent(new Event('statechange'));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(reopen).toHaveBeenCalledTimes(1);
  });

  it('doesn’t take the first version to be stored for a new one, unless it is newer than the page', async () => {
    fetchVersion.mockImplementation(async () => new Response('{"version":"1.0.0"}'));
    const updates = await start(() => true);
    registration.begin();
    expect(await updates.check()).toBe('newest');
    expect(updates.state.get()).toEqual({ stage: 'current' });
    fetchVersion.mockImplementation(async () => new Response('{"version":"9.9.9"}'));
    expect(await updates.check()).toBe('found');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(updates.state.get().stage).toBe('downloading');
    expect(reopen).not.toHaveBeenCalled();
  });
});

it('switches without a long wait when opening afresh is what brought the new version, and tries that only once', async () => {
  const updates = await start(() => true);
  await updates.check();
  await vi.advanceTimersByTimeAsync(1_000);
  expect(reopen).toHaveBeenCalledTimes(1);

  // The page has opened again, and now the browser gets the new version.
  const again = await start(() => true);
  const worker = registration.begin();
  finish(worker);
  worker.dispatchEvent(new Event('statechange'));
  expect(again.state.get()).toMatchObject({ stage: 'ready', isOverdue: false });
  await vi.advanceTimersByTimeAsync(5_000);
  expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
  expect(reopen).toHaveBeenCalledTimes(2);

  const last = await start(() => true);
  await vi.advanceTimersByTimeAsync(5 * 60_000);
  expect(last.state.get()).toMatchObject({ stage: 'ready', isOverdue: true });
  expect(reopen).toHaveBeenCalledTimes(2);
});

it('doesn’t let an update that worked hold up the next one', async () => {
  // The version before this one opened itself afresh a moment ago, and that brought this one.
  sessionStorage.setItem('muz-portfolio:reopened-at', String(Date.now()));
  sessionStorage.setItem('muz-portfolio:reopened-from', '0.9.0');
  await start(() => true);
  const worker = registration.begin();
  finish(worker);
  worker.dispatchEvent(new Event('statechange'));
  await vi.advanceTimersByTimeAsync(2_000);
  expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' });
});
