export const SHORTEST_PASSPHRASE = 12;
const SUGGESTED_WORDS = 4;
/** How many different numbers a `Uint16Array` entry can hold. */
const DRAWS = 65_536;

function secureDraw(): number {
  return crypto.getRandomValues(new Uint16Array(1))[0] as number;
}

/**
 * Picks words at random, each as likely as any other. Numbers left over after sharing them
 * out evenly are drawn again, because they would make the first words likelier.
 */
export function pickWords(words: readonly string[], count: number, draw: () => number = secureDraw): string[] {
  const fairDraws = DRAWS - (DRAWS % words.length);
  const picked: string[] = [];
  while (picked.length < count) {
    const drawn = draw();
    if (drawn < fairDraws) picked.push(words[drawn % words.length] as string);
  }
  return picked;
}

/** Random everyday words, chosen on this device. The list loads only when it is needed. */
export async function suggestPassphrase(): Promise<string> {
  const { PASSPHRASE_WORDS } = await import('./passphraseWords');
  return pickWords(PASSPHRASE_WORDS, SUGGESTED_WORDS).join(' ');
}

/** Keyboards and pasting add spaces nobody can see, so they never count. */
export function tidyPassphrase(passphrase: string): string {
  return passphrase.trim().replace(/\s+/g, ' ');
}

/** Whether two were typed the same, whatever the spacing. */
export function isSamePassphrase(one: string, other: string): boolean {
  return tidyPassphrase(one).normalize('NFKC') === tidyPassphrase(other).normalize('NFKC');
}

/** What to fix before this can be used, or null. */
export function passphraseProblem(passphrase: string): string | null {
  return tidyPassphrase(passphrase).length < SHORTEST_PASSPHRASE ? `Use at least ${SHORTEST_PASSPHRASE} letters` : null;
}
