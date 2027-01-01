import { useMemo } from 'react';
import {
  currentPoint, dailyHistory, exchangeDate, extendedDay, heldLately, intradayHistory, isGold, lastRegularMoment, localDate, rangeDay, rangeStart, sessionsBefore, upToOldest,
  type HistoryPoint, type PortfolioHistory, type PricePoint, type Range,
} from '../../domain';
import { TOTAL_FRESH_FOR } from '../../services';
import { useMarketVersion, useNow, usePortfolio, useWorkspace } from '../hooks';
import { oldestSaved, useIntraday, type SavedNote } from '../useIntraday';

const DAY = 86_400_000;

export interface HistoryState extends PortfolioHistory {
  now: HistoryPoint;
  /** How many stocks' prices are here so far. Null once they all are. */
  progress: { done: number; of: number } | null;
  /** Set while the prices drawn are saved ones that are out of date. */
  saved: SavedNote | null;
  /** 1D is showing an earlier day, until the latest one arrives. */
  isEarlierDay: boolean;
}

/** The whole portfolio over a range, ending at live prices. `withAssets` starts it at the first valuation, if that is earlier. */
export function usePortfolioHistory(range: Range, withAssets = false): HistoryState {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const minute = useNow(60_000);
  const today = localDate(minute);
  useMarketVersion();
  const days = range === '1D' ? 1 : range === '5D' ? 5 : null;
  // No free source has gold within the day, so on 1D it counts at its price now.
  const wanted = useMemo(() => heldLately(portfolio, minute).filter((instrument) => days !== 1 || !isGold(instrument)), [portfolio, minute, days]);
  const { prices: loaded, points, progress } = useIntraday(wanted, days === null ? null : 5, TOTAL_FRESH_FOR);
  const isUpdating = progress !== null;
  const prices = useMemo(() => (isUpdating ? upToOldest(points, (id) => !loaded.get(id)?.isFresh) : points), [points, loaded, isUpdating]);
  const saved = useMemo(() => oldestSaved(loaded, progress), [loaded, progress]);
  const downloads = `${market.history.version()} ${market.rates.history.version()} ${days === null ? '' : market.rates.latest.version()}`;

  const past = useMemo(() => {
    if (days === null) return dailyHistory(portfolio, market.view, rangeStart(range, today), today, withAssets);
    return intradayHistory(portfolio, market.view, prices, startOf(days, prices, minute));
    // `downloads` stands for the history and rates read through `market.view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolio, market, range, today, withAssets, days, prices, downloads]);

  const newest = Math.max(0, ...Object.keys(portfolio.instruments).map((id) => market.view.quoteOf(id)?.time ?? 0));
  const last = past.points.at(-1)?.time ?? 0;
  const now = currentPoint(portfolio, market.view, Math.max(days === null ? minute : newest || minute, last + 1));
  const newestStock = newestStockTime(prices);
  const isEarlierDay = days === 1 && saved !== null && newestStock > 0 && exchangeDate(newestStock) < exchangeDate(lastRegularMoment(minute));
  return { ...past, now, progress, saved, isEarlierDay };
}

/** Five days start at the opening of the first of them, and one at that of the latest. A coin never closes, so with only coins it is 24 hours. */
function startOf(days: 1 | 5, prices: ReadonlyMap<string, readonly PricePoint[]>, now: number): number {
  if (days === 5) return extendedDay(sessionsBefore(rangeDay('5D', now), 4)).regularOpens;
  const newest = newestStockTime(prices);
  return newest === 0 ? now - DAY : extendedDay(exchangeDate(newest)).regularOpens;
}

function newestStockTime(prices: ReadonlyMap<string, readonly PricePoint[]>): number {
  return Math.max(0, ...[...prices].filter(([id]) => id.startsWith('stock:')).map(([, points]) => points.at(-1)?.time ?? 0));
}
