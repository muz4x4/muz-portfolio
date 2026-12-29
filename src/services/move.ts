import { NEW_ADDRESS, OLD_ADDRESS } from '../providers';
import { createStore, type Store } from './store';

const LOOK_EVERY = 30 * 60_000;
const ANSWER_WITHIN = 10_000;

/**
 * Gives the new address once the app can be opened there, if this copy runs from the old one.
 *
 * GitHub then sends the old address on to the new one, so this copy gets no more updates. It still opens, because
 * the service worker has all its files, and it still holds the user's data, which can't follow by itself.
 */
export function watchForMove(here = location.origin): Store<string | null> {
  const movedTo = createStore<string | null>(null);
  if (here !== OLD_ADDRESS) return movedTo;

  async function look(): Promise<void> {
    if (movedTo.get() === null && await isOpen(NEW_ADDRESS)) movedTo.set(NEW_ADDRESS);
  }
  void look();
  setInterval(() => void look(), LOOK_EVERY);
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) void look();
  });
  return movedTo;
}

/** Whether the app itself answers, and not just a page from whoever looks after the address. */
async function isOpen(address: string): Promise<boolean> {
  try {
    const response = await fetch(`${address}/version.json`, { cache: 'no-store', credentials: 'omit', signal: AbortSignal.timeout(ANSWER_WITHIN) });
    const { version } = (await response.json()) as { version?: unknown };
    return response.ok && typeof version === 'string';
  } catch {
    return false;
  }
}
