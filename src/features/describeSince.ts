const DAY = 86_400_000;

/** `Set just now`, `Set 19 days ago`. */
export function describeSince(verb: string, time: number, now: number): string {
  const days = Math.floor((now - time) / DAY);
  if (days < 1) return now - time < 60 * 60_000 ? `${verb} just now` : `${verb} in the past day`;
  return days === 1 ? `${verb} yesterday` : `${verb} ${days} days ago`;
}
