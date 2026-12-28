/** Where a user signs in to IG. The app only opens this page. It never signs in or reads anything there. */
export const IG_ADDRESS = 'https://www.ig.com/au/login';

/** `31/01/2026`, as IG's own date boxes show it. */
export function igDate(isoDate: string): string {
  return isoDate.split('-').reverse().join('/');
}
