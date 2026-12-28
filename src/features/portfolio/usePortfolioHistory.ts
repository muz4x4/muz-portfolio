import { useEffect, useMemo, useState } from 'react';
import {
  currentPoint, dailyHistory, exchangeDate, extendedDay, intradayHistory, localDate, rangeStart, tradesByInstrument,
  type HistoryPoint, type Instrument, type PortfolioHistory, type PricePoint, type Range,
} from '../../domain';
import { useMarketVersion, useNow, usePortfolio, useWorkspace } from '../hooks';

const DAY = 86_400_000;
/** Each stock costs one download, so a total is refreshed less often than one stock's own chart. */
const FRESH_FOR = 30 * 60_000;

export interface HistoryState extends PortfolioHistory {
  now: HistoryPoint;
  /** How many stocks' prices are here so far. Null once they all are. */
  progress: { done: number; of: number } | null;
}

/** The whole portfolio over a range, ending at live prices. */
export function usePortfolioHistory(range: Range): HistoryState {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const minute = useNow(60_000);
  const today = localDate(minute);
  useMarketVersion();
  const days = range === '1D' ? 1 : range === '5D' ? 5 : null;
  const { prices, progress } = useIntradayOfAll(days);
  const downloads = `${market.history.version()} ${market.rates.history.version()}`;

  const past = useMemo(() => {
    if (days === null) return dailyHistory(portfolio, market.view, rangeStart(range, today), today);
    return intradayHistory(portfolio, market.view, prices, startOf(days, prices, minute));
    // `downloads` stands for the history and rates read through `market.view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolio, market, range, today, days, prices, downloads]);

  const newest = Math.max(0, ...Object.keys(portfolio.instruments).map((id) => market.view.quoteOf(id)?.time ?? 0));
  const last = past.points.at(-1)?.time ?? 0;
  const now = currentPoint(portfolio, market.view, Math.max(days === null ? minute : newest || minute, last + 1));
  return { ...past, now, progress };
}

/** One day starts at the latest main session's opening. A coin never closes, so with only coins it is 24 hours. */
function startOf(days: 1 | 5, prices: ReadonlyMap<string, readonly PricePoint[]>, now: number): number {
  if (days === 5) return now - 7 * DAY;
  const newest = Math.max(0, ...[...prices].filter(([id]) => id.startsWith('stock:')).map(([, points]) => points.at(-1)?.time ?? 0));
  return newest === 0 ? now - DAY : extendedDay(exchangeDate(newest)).regularOpens;
}

const NOTHING: ReadonlyMap<string, readonly PricePoint[]> = new Map();

/** One at a time, so that opening a stock's own chart never waits behind them all. */
function useIntradayOfAll(days: 1 | 5 | null) {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const [loaded, setLoaded] = useState<{ key: string; prices: ReadonlyMap<string, readonly PricePoint[]>; done: number }>({ key: '', prices: NOTHING, done: 0 });
  const wanted = useMemo(() => followedLately(portfolio.instruments, tradesByInstrument(portfolio)), [portfolio]);
  const key = days === null ? '' : `${days} ${wanted.map(({ id }) => id).join(' ')}`;

  useEffect(() => {
    if (days === null) return;
    let isCurrent = true;
    void (async () => {
      const prices = new Map<string, readonly PricePoint[]>();
      for (const [index, instrument] of wanted.entries()) {
        const points = await market.intraday(instrument, days, FRESH_FOR).catch(() => []);
        if (!isCurrent) return;
        if (points.length > 0) prices.set(instrument.id, points);
        setLoaded({ key, prices: new Map(prices), done: index + 1 });
      }
    })();
    return () => {
      isCurrent = false;
    };
    // `key` stands for the stocks wanted, so an unrelated change to the data doesn't start again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, key, days]);

  const isThis = loaded.key === key;
  const done = isThis ? loaded.done : 0;
  const isLoading = days !== null && done < wanted.length;
  return {
    // Half the stocks would draw a wrong total, so nothing is drawn until every one has answered.
    prices: isThis && !isLoading ? loaded.prices : NOTHING,
    progress: isLoading ? { done, of: wanted.length } : null,
  };
}

/** Stocks held now or traded in the last two weeks. */
function followedLately(instruments: Record<string, Instrument>, trades: ReturnType<typeof tradesByInstrument>): Instrument[] {
  const since = localDate(Date.now() - 14 * DAY);
  return Object.values(instruments).filter(({ id, priceSource }) => {
    const own = trades.get(id) ?? [];
    const units = own.reduce((sum, trade) => sum + (trade.side === 'sell' ? -trade.units : trade.units), 0);
    return priceSource === 'feed' && (units > 1e-9 || own.some((trade) => trade.date >= since));
  });
}
