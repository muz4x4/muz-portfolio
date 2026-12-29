import { createQuietMoment } from './quietMoment';
import { createStore, type Store } from './store';

const CHECK_EVERY = 30 * 60_000;
/** Longer than this and the app opens on the version it has. */
const SWITCH_WITHIN = 3_000;
/** How often a download is looked at. A device that slept can miss the event that says it finished. */
const LOOK_EVERY = 5_000;
const SLOW_AFTER = 60_000;
/** Waits this long after each failed download. After the last, it waits for the next check. */
const RETRY_AFTER = [10_000, 60_000, 5 * 60_000];
const VERSION_WITHIN = 10_000;

export type UpdateState =
  | { stage: 'current' }
  | { stage: 'downloading'; isSlow: boolean }
  | { stage: 'ready'; version: string | null };

export interface Updates {
  version: string;
  state: Store<UpdateState>;
  check(): Promise<void>;
  /** Reopens the app on the new version. Saved data stays. */
  switchNow(): void;
}

/**
 * Moves to a version that has already downloaded, before the app shows anything. True if the page is about to reopen.
 * Left alone when Google has just sent the user back, because its answer is in the address and works only once.
 */
export async function switchBeforeStart(): Promise<boolean> {
  if (!('serviceWorker' in navigator) || !navigator.serviceWorker.controller || /[#&]state=/.test(location.hash)) return false;
  const waiting = (await navigator.serviceWorker.getRegistration().catch(() => undefined))?.waiting;
  if (!waiting) return false;
  const hasSwitched = await new Promise<boolean>((resolve) => {
    navigator.serviceWorker.addEventListener('controllerchange', () => resolve(true), { once: true });
    setTimeout(() => resolve(false), SWITCH_WITHIN);
    waiting.postMessage({ type: 'SKIP_WAITING' });
  });
  if (hasSwitched) location.reload();
  return hasSwitched;
}

/**
 * New versions download by themselves in the background, and the app switches at the first quiet moment
 * when `mayReopen` says nothing is half done. The user can also switch at once.
 */
export function createUpdates(version: string, mayReopen: () => boolean): Updates {
  const state = createStore<UpdateState>({ stage: 'current' });
  let registration: ServiceWorkerRegistration | undefined;
  let isSwitching = false;
  let watching: ReturnType<typeof setInterval> | undefined;
  let failures = 0;

  const quietMoment = createQuietMoment({
    isWanted: () => state.get().stage === 'ready' && !isSwitching,
    isAllowed: () => !document.hidden && mayReopen(),
    run: switchNow,
  });

  function switchNow(): void {
    isSwitching = true;
    if (registration?.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
  }

  /** Ready at once. The number is only for show, so nothing waits for it. */
  function announce(): void {
    clearInterval(watching);
    failures = 0;
    state.set({ stage: 'ready', version: null });
    void publishedVersion().then((published) => {
      if (published && state.get().stage === 'ready') state.set({ stage: 'ready', version: published });
    });
  }

  function follow(worker: ServiceWorker | null): void {
    // With no controller this is the first visit, so there is nothing to update from.
    if (!worker || !navigator.serviceWorker.controller) return;
    clearInterval(watching);
    const startedAt = Date.now();
    state.set({ stage: 'downloading', isSlow: false });

    const look = () => {
      if (state.get().stage !== 'downloading') return;
      if (registration?.waiting) return announce();
      if (worker.state === 'redundant') return retryLater();
      if (Date.now() - startedAt >= SLOW_AFTER) state.set({ stage: 'downloading', isSlow: true });
    };
    worker.addEventListener('statechange', look);
    watching = setInterval(look, LOOK_EVERY);
  }

  function retryLater(): void {
    clearInterval(watching);
    // A newer version still has its own turn.
    if (registration?.installing) return follow(registration.installing);
    state.set({ stage: 'current' });
    const wait = RETRY_AFTER[failures];
    failures += 1;
    if (wait !== undefined) setTimeout(() => void check(), wait);
  }

  async function register(): Promise<void> {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
    registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
    if (registration.waiting && navigator.serviceWorker.controller) announce();
    follow(registration.installing);
    registration.addEventListener('updatefound', () => follow(registration?.installing ?? null));
    const hadController = navigator.serviceWorker.controller !== null;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (isSwitching) return location.reload();
      // Another window switched, which leaves this one an old page on the new version's files.
      if (hadController) announce();
    });
    setInterval(() => void check(), CHECK_EVERY);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) return;
      void check();
      quietMoment.cameBack();
    });
    // A finger resting on a chart still moves a little.
    for (const event of ['pointerdown', 'pointermove', 'touchmove', 'keydown', 'wheel']) window.addEventListener(event, quietMoment.touched, { passive: true });
    quietMoment.start();
  }

  async function check(): Promise<void> {
    // Fails when offline, and the next check tries again.
    await registration?.update().catch(() => undefined);
  }

  void register().catch(() => undefined);

  return {
    version,
    state,
    check,
    switchNow,
  };
}

async function publishedVersion(): Promise<string | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store', signal: AbortSignal.timeout(VERSION_WITHIN) });
    const { version } = (await response.json()) as { version?: unknown };
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}
