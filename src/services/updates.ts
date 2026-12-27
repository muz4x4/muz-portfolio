import { createStore, type Store } from './store';

const CHECK_EVERY = 30 * 60_000;

export type UpdateState =
  | { stage: 'current' }
  | { stage: 'downloading' }
  | { stage: 'ready'; version: string | null };

export interface Updates {
  version: string;
  state: Store<UpdateState>;
  check(): Promise<void>;
  /** Reopens the app on the new version. Saved data stays. */
  switchNow(): void;
}

/** New versions download by themselves in the background. The user chooses when to switch. */
export function createUpdates(version: string): Updates {
  const state = createStore<UpdateState>({ stage: 'current' });
  let registration: ServiceWorkerRegistration | undefined;
  let isSwitching = false;

  async function announce(): Promise<void> {
    state.set({ stage: 'ready', version: await publishedVersion() });
  }

  function follow(worker: ServiceWorker | null): void {
    // With no controller this is the first visit, so there is nothing to update from.
    if (!worker || !navigator.serviceWorker.controller) return;
    state.set({ stage: 'downloading' });
    worker.addEventListener('statechange', () => {
      if (worker.state === 'installed') void announce();
      if (worker.state === 'redundant') state.set({ stage: 'current' });
    });
  }

  async function register(): Promise<void> {
    if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
    registration = await navigator.serviceWorker.register(`${import.meta.env.BASE_URL}sw.js`, { updateViaCache: 'none' });
    if (registration.waiting && navigator.serviceWorker.controller) void announce();
    follow(registration.installing);
    registration.addEventListener('updatefound', () => follow(registration?.installing ?? null));
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (isSwitching) location.reload();
    });
    setInterval(() => void check(), CHECK_EVERY);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden) void check();
    });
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
    switchNow() {
      isSwitching = true;
      if (registration?.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
      else location.reload();
    },
  };
}

async function publishedVersion(): Promise<string | null> {
  try {
    const response = await fetch(`${import.meta.env.BASE_URL}version.json`, { cache: 'no-store' });
    const { version } = (await response.json()) as { version?: unknown };
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  }
}
