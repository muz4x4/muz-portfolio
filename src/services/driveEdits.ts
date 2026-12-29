import type { Timestamp } from '../domain';
import type { PortfolioStore } from './portfolioStore';

/** Tells the user's own edits from the changes that syncing makes. */
export interface DriveEdits {
  /** When the user last changed something on this device. */
  lastHereAt(): Timestamp;
  /** Runs a change of the sync's own, which must not look like the user's edit. */
  takeIn(change: () => Promise<string | null>): Promise<string | null>;
}

export function watchEdits(portfolio: PortfolioStore, now: () => Timestamp): DriveEdits {
  let isMerging = false;
  let lastHereAt = 0;
  portfolio.subscribe(() => {
    if (!isMerging) lastHereAt = now();
  });

  return {
    lastHereAt: () => lastHereAt,
    async takeIn(change) {
      isMerging = true;
      try {
        return await change();
      } finally {
        isMerging = false;
      }
    },
  };
}
