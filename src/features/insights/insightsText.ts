import { exchangeTime, lastRegularMoment, newestSession, type Timestamp } from '../../domain';

/** Each user chooses when theirs is written, so leave a morning for it. New Insights now is offered well before this. */
const GRACE = 6 * 3_600_000;

/** Whether the US market has closed since it was written, long enough ago that a newer one should be here. */
export function isBehind(writtenAt: Timestamp, now: Timestamp): boolean {
  const closed = lastRegularMoment(now);
  return writtenAt < closed && now - closed > GRACE;
}

/** As in `scripts/insightsFigures.ts`. Less than from a close to the next day's first suggested time. */
const QUIET_AFTER = 20 * 3_600_000;

/** The day US shares last traded, such as Friday, if an earlier one has told of that day's moves. Otherwise null. */
export function quietSince(writtenAt: Timestamp): string | null {
  const session = newestSession(writtenAt);
  return writtenAt - exchangeTime(session, 16, 0) > QUIET_AFTER ? new Date(`${session}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' }) : null;
}

/** Old enough that the user may want a new one before reading it. */
export const isOld = (writtenAt: Timestamp, now: Timestamp) => now - writtenAt > 3_600_000;

/** Where a link goes, in the words of its own address, because its title was written by someone else. */
export const siteOf = (url: string) => new URL(url).hostname.replace(/^www\./, '');
