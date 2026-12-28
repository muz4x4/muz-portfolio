import { useEffect, useMemo, useState } from 'react';
import { lookUpTickers, type SearchResult, type StockName } from '../../services';
import { useIsOffline, useWorkspace } from '../hooks';

export interface TickerLookup {
  status: 'not-needed' | 'no-key' | 'offline' | 'looking' | 'failed' | 'done';
  /** By name, once answered. An empty list means nothing fitted. */
  matches: Readonly<Record<string, SearchResult[]>>;
  retry(): void;
}

/** Looks up the names with no suggestion at all. Ones the app knows, or in another currency, are never sent. */
export function useTickerLookup(names: readonly StockName[]): TickerLookup {
  const { search } = useWorkspace().market;
  const isOffline = useIsOffline();
  const [matches, setMatches] = useState<Record<string, SearchResult[]>>({});
  const [end, setEnd] = useState<'done' | 'failed' | null>(null);
  const [attempt, setAttempt] = useState(0);
  const unknown = useMemo(() => names.filter((stock) => !stock.suggestion && !stock.isKnown && stock.isInUsd).map(({ name }) => name), [names]);
  const left = unknown.filter((name) => !matches[name]);

  useEffect(() => {
    if (!search || isOffline || left.length === 0) return;
    const stop = new AbortController();
    void lookUpTickers(left, search, (name, found) => setMatches((before) => ({ ...before, [name]: found })), stop.signal)
      .then((result) => { if (!stop.signal.aborted) setEnd(result); });
    return () => stop.abort();
    // Each answer shortens what is left, which must not start the round again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search, isOffline, unknown, attempt]);

  const retry = () => { setEnd(null); setAttempt(attempt + 1); };
  const status = unknown.length === 0 ? 'not-needed' : left.length === 0 ? 'done' : !search ? 'no-key' : isOffline ? 'offline' : end === 'failed' ? 'failed' : 'looking';
  return { status, matches, retry };
}
