import { useEffect, useMemo, useState } from 'react';
import type { Instrument, IntradaySpan, PricePoint } from '../domain';
import type { IntradayPrices } from '../services';
import { useMarketVersion, usePortfolio, useWorkspace } from './hooks';

/** The free plan counts by the minute, so a refused download is tried again after one. */
const TRY_AGAIN_AFTER = 61_000;
const TRIES = 3;

export interface IntradayState {
  /** By instrument. Empty until every one has answered, now or before, because half of them would draw a wrong total. */
  prices: ReadonlyMap<string, IntradayPrices>;
  /** The points of those with any, in each instrument's own currency at the rate now. */
  points: ReadonlyMap<string, readonly PricePoint[]>;
  /** How many have answered. Null when nothing is being downloaded. */
  progress: { done: number; of: number } | null;
  /** Whether a download has already failed since the graph opened, so a wait for the next may be long. */
  hasFailed: boolean;
}

/** What a graph says while the prices on it are out of date. */
export interface SavedNote {
  /** When the oldest of them was downloaded. Null if that isn't known. */
  savedAt: number | null;
  progress: IntradayState['progress'];
}

export function oldestSaved(prices: IntradayState['prices'], progress: IntradayState['progress']): SavedNote | null {
  const old = [...prices.values()].filter(({ isFresh, points }) => !isFresh && points.length > 0);
  if (old.length === 0) return null;
  return { savedAt: old.some(({ savedAt }) => savedAt === null) ? null : Math.min(...old.map(({ savedAt }) => savedAt ?? Infinity)), progress };
}

interface Loaded extends Omit<IntradayState, 'points'> {
  key: string;
}

const NOTHING: IntradayState = { prices: new Map(), points: new Map(), progress: null, hasFailed: false };

/**
 * Prices within the day. Shows what the device has at once, and swaps in newer ones when they are all
 * here, so a graph never mixes one stock's new day with another's old one. A null span asks for nothing.
 */
export function useIntraday(wanted: readonly Instrument[], span: IntradaySpan | null, freshFor?: number): IntradayState {
  const { market } = useWorkspace();
  const { splits } = usePortfolio();
  useMarketVersion();
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const key = `${span} ${wanted.map(({ id }) => id).join(' ')}`;

  useEffect(() => {
    if (span === null || wanted.length === 0) return;
    let isCurrent = true;
    let retry: ReturnType<typeof setTimeout> | undefined;

    async function update(triesLeft: number): Promise<void> {
      if (span === null) return;
      const known = new Map<string, IntradayPrices>();
      await Promise.all(wanted.map(async (instrument) => {
        const saved = await market.savedIntraday(instrument, span, freshFor).catch(() => null);
        if (saved) known.set(instrument.id, saved);
      }));
      const shown = known.size === wanted.length ? new Map(known) : NOTHING.prices;
      const old = wanted.filter(({ id }) => !known.get(id)?.isFresh);
      const show = (prices: Loaded['prices'], progress: Loaded['progress']) => {
        if (isCurrent) setLoaded({ key, prices, progress, hasFailed: triesLeft < TRIES });
      };
      // One at a time, so that opening a stock's own chart never waits behind them all.
      for (const [index, instrument] of old.entries()) {
        show(shown, { done: wanted.length - old.length + index, of: wanted.length });
        // With no history, a chart still shows the prices seen live.
        const latest = await market.intraday(instrument, span, freshFor, wanted.length > 1 ? 'next' : 'now').catch(() => null);
        if (!isCurrent) return;
        if (latest) known.set(instrument.id, latest);
      }
      show(known, null);
      const isOld = wanted.some(({ id }) => !known.get(id)?.isFresh);
      if (isCurrent && isOld && triesLeft > 1) retry = setTimeout(() => void update(triesLeft - 1), TRY_AGAIN_AFTER);
    }

    void update(TRIES);
    return () => {
      isCurrent = false;
      clearTimeout(retry);
    };
    // `key` stands for the stocks wanted, so an unrelated change to the data doesn't start again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, key, freshFor]);

  const { prices, progress, hasFailed } = useMemo(() => {
    if (span === null || wanted.length === 0) return NOTHING;
    if (loaded?.key === key) return loaded;
    return { prices: NOTHING.prices, progress: { done: 0, of: wanted.length }, hasFailed: false };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loaded, key]);

  const rates = market.rates.latest.version();
  const points = useMemo(() => new Map(wanted.flatMap((instrument) => {
    const own = prices.get(instrument.id);
    const converted = own ? market.inOwnCurrency(instrument, own) : [];
    return converted.length > 0 ? [[instrument.id, converted] as const] : [];
    // `rates` and `splits` stand for what is read through `market`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  })), [market, prices, rates, splits, key]);
  return { prices, points, progress, hasFailed };
}
