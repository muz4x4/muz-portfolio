import { companyName } from '../domain';
import { matchTickers } from '../imports';
import { ProviderError, type SearchResult, type SymbolSearch } from '../providers';

/** 30 a minute, which leaves room for prices inside the free plan's 60. */
const GAP = 2_000;
/** The limit is counted by the minute, so by then it has passed. */
const LIMIT_PAUSE = 60_000;

/**
 * Looks up the companies nobody could name a ticker for, one at a time. Only the company's name is sent.
 * Reports each as it is answered. The user must still confirm every one.
 */
export async function lookUpTickers(
  names: readonly string[], { search }: SymbolSearch, onFound: (name: string, matches: SearchResult[]) => void, signal: AbortSignal,
): Promise<'done' | 'failed'> {
  for (const [index, name] of names.entries()) {
    if (index > 0) await pause(GAP);
    if (signal.aborted) break;
    try {
      const results = await search(companyName(name)).catch(async (error: unknown) => {
        if (!(error instanceof ProviderError && error.reason === 'too-many-requests')) throw error;
        await pause(LIMIT_PAUSE);
        return signal.aborted ? [] : search(companyName(name));
      });
      if (!signal.aborted) onFound(name, matchTickers(name, results));
    } catch (error) {
      if (!(error instanceof ProviderError)) throw error;
      return 'failed';
    }
  }
  return 'done';
}

function pause(length: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, length));
}
