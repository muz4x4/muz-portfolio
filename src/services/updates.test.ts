// @vitest-environment jsdom
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createUpdates } from './updates';

class PretendWorker extends EventTarget {
  state = 'installing';
  postMessage = vi.fn();
}
class PretendRegistration extends EventTarget {
  installing: PretendWorker | null = null;
  waiting: PretendWorker | null = null;
  update = vi.fn(async () => undefined);
  /** A new version starts to download. */
  begin(): PretendWorker {
    this.installing = new PretendWorker();
    this.dispatchEvent(new Event('updatefound'));
    return this.installing;
  }
}

let registration: PretendRegistration;
let fetchVersion = vi.fn<() => Promise<Response>>();

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubEnv('PROD', true);
  registration = new PretendRegistration();
  Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: Object.assign(new EventTarget(), { controller: {}, register: async () => registration }) });
  fetchVersion = vi.fn(async () => new Response('{"version":"9.9.9"}'));
  vi.stubGlobal('fetch', fetchVersion);
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, 'serviceWorker');
});

async function start() {
  const updates = createUpdates('1.0.0', () => false);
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
  expect(updates.state.get()).toEqual({ stage: 'downloading', isSlow: false });
  finish(worker);
  worker.dispatchEvent(new Event('statechange'));
  expect(updates.state.get()).toEqual({ stage: 'ready', version: null });
});

it('notices a download that ended while the device slept, when no event came', async () => {
  const updates = await start();
  finish(registration.begin());
  await vi.advanceTimersByTimeAsync(5_000);
  expect(updates.state.get()).toEqual({ stage: 'ready', version: '9.9.9' });
});

it('says when a download is slow', async () => {
  const updates = await start();
  registration.begin();
  await vi.advanceTimersByTimeAsync(60_000);
  expect(updates.state.get()).toEqual({ stage: 'downloading', isSlow: true });
});

it('tries a failed download again a few times, and then waits for the next check', async () => {
  const updates = await start();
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
