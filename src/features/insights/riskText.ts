/** Such as `DEMO1, DEMO2 and DEMO3`. */
export const named = (names: readonly string[]) => new Intl.ListFormat('en-AU').format(names);

/** Rounded down, because the last part of a year isn't fully paid for. Null means it was still going after 50 years. */
export function lengthOf(months: number | null): string {
  if (months === null) return 'Over 50 years';
  if (months < 24) return `${months} ${months === 1 ? 'month' : 'months'}`;
  return `About ${Math.floor(months / 12)} years`;
}
