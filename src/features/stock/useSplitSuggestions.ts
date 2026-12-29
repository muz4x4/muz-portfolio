import { useMemo, useSyncExternalStore } from 'react';
import { splitRatio, splitsOf, suggestSplit, tradesByInstrument, type Instrument, type SplitSuggestion, type StockSplit } from '../../domain';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';

export interface StockSuggestion extends SplitSuggestion {
  instrument: Instrument;
  /** Names it, so the user can say once that it never happened. */
  key: string;
  /** A split already added that this would only cancel out, so that one is what looks wrong. */
  doubted: StockSplit | null;
}

/** Stocks held whose old prices look as if a split is missing. */
export function useSplitSuggestions(): StockSuggestion[] {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const declined = useStore(useApp().declinedSplits);
  const version = useSyncExternalStore(market.history.subscribeAll, () => market.history.version());

  return useMemo(() => [...tradesByInstrument(portfolio)].flatMap(([id, trades]) => {
    const instrument = portfolio.instruments[id];
    const history = instrument?.kind === 'stock' ? market.view.historyOf(id) : null;
    const suggestion = history && suggestSplit(trades, history);
    if (!instrument || !suggestion) return [];
    const key = `${id} ${suggestion.newUnits}:${suggestion.oldUnits}`;
    if (declined.includes(key)) return [];
    const doubted = splitsOf(portfolio.splits, id).find((split) => Math.abs(splitRatio(split) * splitRatio(suggestion) - 1) < 0.05) ?? null;
    return [{ ...suggestion, instrument, key, doubted }];
  // `version` stands for the history read through `market.view`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [portfolio, market, declined, version]);
}
