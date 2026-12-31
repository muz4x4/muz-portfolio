export interface Finding {
  line: number;
  /** What sort of thing was found. Never the thing itself, because build logs are public. */
  kind: 'email address' | 'possible key' | 'private word';
}

const EMAIL = /[\w.%+-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/gi;
/** Automatic addresses that belong to nobody. */
const PUBLIC_EMAIL = /^(?:noreply@(?:github|anthropic)\.com|[\w+-]+@users\.noreply\.github\.com)$/i;

const KEYS = [
  /(?<![\w-])(?=[a-z]*\d)[a-z0-9]{20}(?:[a-z0-9]{20})?(?![\w-])/, // Finnhub
  /(?<![\w-])[a-f0-9]{32}(?![\w-])/, // Twelve Data
  /GOCSPX-[\w-]{20,}/, // Google client secret
  /AIza[\w-]{35}/, // Google API key
  /gh[pousr]_\w{30,}|github_pat_\w{30,}/, // GitHub
  /-----BEGIN [A-Z ]*PRIVATE KEY-----/,
];

/** An author's address in a commit is as public as one in a file. */
export function isPrivateAddress(address: string): boolean {
  return !PUBLIC_EMAIL.test(address);
}

export function findPersonalData(text: string, privateWords: readonly string[]): Finding[] {
  const words = privateWords.map((word) => new RegExp(`(?<![a-z0-9])${escape(word)}(?![a-z0-9])`, 'i'));
  return text.split('\n').flatMap((content, index) => {
    const line = index + 1;
    const found: Finding[] = [];
    if ((content.match(EMAIL) ?? []).some(isPrivateAddress)) found.push({ line, kind: 'email address' });
    if (KEYS.some((key) => key.test(content))) found.push({ line, kind: 'possible key' });
    if (words.some((word) => word.test(content))) found.push({ line, kind: 'private word' });
    return found;
  });
}

/** One word or phrase a line. `#` starts a note. */
export function parseWordList(text: string): string[] {
  return text.split('\n').map((line) => line.trim()).filter((line) => line.length > 2 && !line.startsWith('#'));
}

/** The same list on one line, for settings that can't hold several. Without a `|`, a list would be read as one long phrase that never matches. */
export function parseWordLine(text: string): string[] {
  if (text.trim() !== '' && !text.includes('|')) throw new Error('The one-line word list needs a | between its items.');
  return parseWordList(text.replaceAll('|', '\n'));
}

function escape(word: string): string {
  return word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\s+/g, '\\s+');
}
