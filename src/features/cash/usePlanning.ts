import { useMemo, useSyncExternalStore } from 'react';
import { cashNow, listPlanShares, rankShares, type PlanShare, type RankedShare } from '../../domain';
import { useNow, usePortfolio, useWorkspace } from '../hooks';

/** How often the prices here move. A list that changed with every trade couldn't be read, or copied into a broker's app. */
const PRICES_EVERY = 60_000;

export interface Planning {
  shares: PlanShare[];
  /** Symbols that can't be planned with. */
  leftOut: string[];
  /** While a share has no price, how much of the total is cash isn't known. */
  isPriceMissing: boolean;
  ranked: Record<'sell' | 'buy', RankedShare[]>;
  /** What everything can be sold for. */
  sharesValue: number;
  /** Null until it is set. */
  cash: number | null;
}

/** Everything slow, done once a minute, or when the holdings, a download or a first price arrives. Moving the slider uses only the result. */
export function usePlanning(): Planning {
  const portfolio = usePortfolio();
  const { market } = useWorkspace();
  const minute = useNow(PRICES_EVERY);
  const history = useSyncExternalStore(market.history.subscribeAll, market.history.version);
  const known = useSyncExternalStore(market.quotes.subscribeAll, () => market.quotes.entries().length);
  const rates = useSyncExternalStore(market.rates.latest.subscribeAll, () => market.rates.latest.entries().length);
  return useMemo(() => {
    const { shares, leftOut, isPriceMissing } = listPlanShares(portfolio, market.view, minute);
    const ranked = { sell: rankShares('sell', shares), buy: rankShares('buy', shares) };
    return { shares, leftOut, isPriceMissing, ranked, sharesValue: shares.reduce((sum, { units, priceHome }) => sum + units * priceHome, 0), cash: cashNow(portfolio)?.balance ?? null };
    // The last three stand for what is read through `view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [portfolio, market, minute, history, known, rates]);
}
