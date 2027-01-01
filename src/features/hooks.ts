import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react';
import {
  latestDay, localDate, summarise, summariseMoney, type LatestDay, type MoneySummary, type Portfolio, type PortfolioSummary, type Quote, type Range,
  rangeDay,
} from '../domain';
import type { AppServices, IndicatorProblem, Store, Workspace } from '../services';
import { useRoute, type Route } from './router';

export const AppContext = createContext<AppServices | null>(null);

export function useApp(): AppServices {
  const app = useContext(AppContext);
  if (!app) throw new Error('useApp must be used inside AppContext');
  return app;
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get);
}

export function useWorkspace(): Workspace {
  return useStore(useApp().workspace);
}

export function usePortfolio(): Portfolio {
  return useStore(useWorkspace().portfolio).portfolio;
}

/** Redraws only when this one price changes. */
export function useQuote(instrumentId: string): Quote | undefined {
  const { market } = useWorkspace();
  const subscribe = useCallback((listener: () => void) => market.quotes.subscribe(instrumentId, listener), [market, instrumentId]);
  // A typed price or a split comes from the user's data, so watch that too.
  usePortfolio();
  return useSyncExternalStore(subscribe, () => market.view.quoteOf(instrumentId));
}

/** Why an indicator has no level at all. Undefined while an earlier one can still be shown. */
export function useIndicatorProblem(instrumentId: string): IndicatorProblem | undefined {
  const problem = useStore(useWorkspace().market.indicatorProblems).get(instrumentId);
  return useQuote(instrumentId) ? undefined : problem;
}

/** Changes whenever any price, rate or history does. Use it where many prices are added up. */
export function useMarketVersion(): string {
  const { market } = useWorkspace();
  const stores = useMemo(() => [market.quotes, market.rates.latest, market.rates.history, market.history], [market]);
  const subscribe = useCallback(
    (listener: () => void) => {
      const stops = stores.map((store) => store.subscribeAll(listener));
      return () => stops.forEach((stop) => stop());
    },
    [stores],
  );
  return useSyncExternalStore(subscribe, () => stores.map((store) => store.version()).join(' '));
}

export function useSummary(range: Range): PortfolioSummary {
  const portfolio = usePortfolio();
  const { market } = useWorkspace();
  useMarketVersion();
  return summarise(portfolio, market.view, range, useRangeDay(range));
}

/** What went in, came out and was made, checked against what there is now. */
export function useMoneySummary(): MoneySummary {
  return summariseMoney(usePortfolio(), useSummary('ALL').holdings);
}

/** The day that the change on 1D is for, from the newest price of what is held. */
export function useLatestDay(): LatestDay {
  const { market } = useWorkspace();
  const { holdings } = useSummary('1D');
  const now = useNow(60_000);
  return latestDay(holdings.flatMap(({ instrument: { id, kind } }) => {
    const quote = market.view.quoteOf(id);
    return quote && quote.delivery !== 'typed' ? [{ kind, time: quote.time }] : [];
  }), now);
}

/** Today's date on this device. */
export function useToday(): string {
  return localDate(useNow(60_000));
}

/** The day a range counts back from. */
export function useRangeDay(range: Range): string {
  return rangeDay(range, useNow(60_000));
}

/** The time now, updated every `gap` milliseconds. */
export function useNow(gap: number): number {
  const subscribe = useCallback(
    (listener: () => void) => {
      const timer = setInterval(listener, gap);
      return () => clearInterval(timer);
    },
    [gap],
  );
  return useSyncExternalStore(subscribe, () => Math.floor(Date.now() / gap) * gap);
}

/** True when the device itself has no connection. Being online doesn't prove a provider can be reached. */
export function useIsOffline(): boolean {
  return useSyncExternalStore(followConnection, () => !navigator.onLine);
}

function followConnection(listener: () => void): () => void {
  window.addEventListener('online', listener);
  window.addEventListener('offline', listener);
  return () => {
    window.removeEventListener('online', listener);
    window.removeEventListener('offline', listener);
  };
}

export function useMediaQuery(query: string): boolean {
  const subscribe = useCallback(
    (listener: () => void) => {
      const media = window.matchMedia(query);
      media.addEventListener('change', listener);
      return () => media.removeEventListener('change', listener);
    },
    [query],
  );
  return useSyncExternalStore(subscribe, () => window.matchMedia(query).matches);
}

export function useRouteScreen(): Route['screen'] {
  return useRoute().screen;
}
