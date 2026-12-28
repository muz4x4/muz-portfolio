/** What a search for a company gives back. The kind is the price service's own word, such as `Common Stock`. */
export interface TickerMatch {
  symbol: string;
  name: string;
  type?: string;
}

const MOST = 3;
/** Below this, two names share too little to be worth offering. */
const GOOD = 0.6;
/** What a company is registered as, or how its shares are sold, and not its name. */
const ENDINGS = 'inc|incorporated|corp|corporation|co|company|ltd|limited|plc|sa|nv|ag|se|adr|ads';
const ENDING = new RegExp(`[\\s,.-]+(?:${ENDINGS})\\.?$`, 'i');
const SHARE_CLASS = /[\s-]+(?:cl(?:ass)?[\s-]+)?[A-C]$/i;
const NOISE = new RegExp(`^(?:${ENDINGS}|the|and|sp|spon|sponsored|common|stock)$`);
/** Not the ordinary shares that a broker's plain company name means. */
const SPECIAL = /warrant|preferred|preference|right|unit|bond|note/i;

/** The company's name and nothing else, as it is sent to the search. */
export function searchTerm(name: string): string {
  const plain = name.replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  let term = plain.replace(SHARE_CLASS, '');
  while (ENDING.test(term)) term = term.replace(ENDING, '');
  return term || plain;
}

/** The results that could be this company, best first. Only ever a suggestion, because names can be alike. */
export function matchTickers<T extends TickerMatch>(name: string, results: readonly T[]): T[] {
  const wanted = readName(name);
  const scored = results
    .filter(({ symbol }) => /^[A-Z]{1,5}(?:\.[A-Z])?$/.test(symbol))
    .map((result) => {
      const found = readName(result.name);
      const isOtherClass = wanted.shareClass !== null && wanted.shareClass !== found.shareClass;
      return { result, likeness: likeness(wanted.words, found.words), isSpecial: SPECIAL.test(result.type ?? ''), isOtherClass, isPlain: !result.symbol.includes('.') };
    })
    .filter((match) => match.likeness >= GOOD);
  const ordinary = scored.filter((match) => !match.isSpecial);
  // The sort keeps the search's own order where nothing here sets two apart.
  return (ordinary.length > 0 ? ordinary : scored)
    .sort((a, b) => Number(a.isOtherClass) - Number(b.isOtherClass) || b.likeness - a.likeness || Number(b.isPlain) - Number(a.isPlain))
    .slice(0, MOST)
    .map(({ result }) => result);
}

function readName(name: string): { words: string[]; shareClass: string | null } {
  const words = name.toLowerCase().replace(/\((?!cl)[^)]*\)/g, ' ').replace(/['’.]/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  const isClass = words.length > 1 && /^[a-c]$/.test(words.at(-1) ?? '');
  const shareClass = isClass ? (words.pop() ?? null) : null;
  if (isClass && /^(?:cl|class)$/.test(words.at(-1) ?? '')) words.pop();
  const telling = words.filter((word) => !NOISE.test(word));
  return { words: telling.length > 0 ? telling : words, shareClass };
}

/** From 0 for nothing in common to 1 for the same words. */
function likeness(a: readonly string[], b: readonly string[]): number {
  const left = [...b];
  const shared = a.filter((word) => {
    const index = left.findIndex((other) => isSameWord(word, other));
    if (index >= 0) left.splice(index, 1);
    return index >= 0;
  }).length;
  return (2 * shared) / (a.length + b.length || 1);
}

/** Price services shorten long words, such as `Tech` for `Technologies`. */
function isSameWord(a: string, b: string): boolean {
  const [short = '', long = ''] = a.length < b.length ? [a, b] : [b, a];
  return short === long || (short.length >= 4 && long.startsWith(short)) || (short === 'intl' && long === 'international');
}
