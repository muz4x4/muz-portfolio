/** How far looking up what was typed has got. */
export type Lookup = 'no-key' | 'offline' | 'looking' | 'failed' | 'done';

/** The line under the search box, so typing never seems to do nothing. */
export function describeLookup(lookup: Lookup, wanted: string, hasOptions: boolean): string {
  switch (lookup) {
    case 'no-key':
      return 'Looking up stocks by name needs a Finnhub key. Without one, type the whole ticker.';
    case 'offline':
      return 'You’re offline, so stocks can’t be looked up. You can type the whole ticker.';
    case 'failed':
      return 'The lookup isn’t answering. Try again soon, or type the whole ticker.';
    case 'looking':
      return wanted === '' ? START : 'Looking…';
    case 'done':
      if (wanted === '') return START;
      return hasOptions ? 'Pick it from the list' : `Nothing found for “${wanted}”. Check the spelling, or try the ticker.`;
  }
}

const START = 'Start typing a name or ticker, then pick it from the list.';
