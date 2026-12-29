import { addDays, localDate, type IsoDate, type Timestamp } from '../domain';
import type { HistoryCache, SavedHistory } from '../storage';

/** A free price plan loads a few stocks a minute, so a gap this long means that a run of downloads has ended. */
const SETTLED_AFTER = 90_000;

/** The daily prices on this device, as shared with backups and other devices so that they needn't download them all again. */
export interface SharedHistory {
  /** The cache to download into, so that new prices are noticed. */
  cache: HistoryCache;
  /** The day each was last downloaded, without reading them all again. */
  dates(): Promise<Record<string, IsoDate>>;
  all(): Promise<SavedHistory>;
  /** Keeps whatever is newer than what is here. */
  take(history: SavedHistory): Promise<void>;
  isSettled(): boolean;
}

/** `isUsed` leaves out stocks that the user no longer follows. */
export function createSharedHistory(cache: HistoryCache, isUsed: (id: string) => boolean, now: () => Timestamp = Date.now): SharedHistory {
  const used = <T>(items: Record<string, T>) => Object.fromEntries(Object.entries(items).filter(([id]) => isUsed(id)));
  let lastDownloadAt = 0;
  let known: Promise<Record<string, IsoDate>> | null = null;

  const readDates = async () => Object.fromEntries(Object.entries(await cache.allSeries()).map(([id, { checkedOn }]) => [id, checkedOn]));
  const allDates = () => (known ??= readDates());

  async function put(id: string, saved: SavedHistory[string]): Promise<void> {
    await cache.putSeries(id, saved);
    if (known) (await known)[id] = saved.checkedOn;
  }

  return {
    cache: {
      ...cache,
      async putSeries(id, saved) {
        lastDownloadAt = now();
        await put(id, saved);
      },
    },
    dates: async () => used(await allDates()),
    all: async () => used(await cache.allSeries()),
    async take(history) {
      // A device whose clock is years ahead must not make its prices look the newest for ever.
      const latest = addDays(localDate(now()), 1);
      for (const [id, saved] of Object.entries(history)) {
        if (saved.checkedOn <= latest && saved.checkedOn > ((await allDates())[id] ?? '')) await put(id, saved);
      }
    },
    isSettled: () => now() - lastDownloadAt > SETTLED_AFTER,
  };
}
