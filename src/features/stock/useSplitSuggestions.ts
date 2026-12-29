import { useMemo, useSyncExternalStore } from 'react';
import {
  isNearSplit, recordDay, splitRatio, splitsOf, suggestFromRecord, suggestSplit, tradesOf, type Instrument, type IsoDate, type SplitRecord, type StockSplit,
} from '../../domain';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';

export interface StockSuggestion {
  instrument: Instrument;
  newUnits: number;
  oldUnits: number;
  /** Names it, so the user can say once that it never happened. */
  key: string;
  /** The sale and the new buy that point to it. Null when only the prices do. */
  record: SplitRecord | null;
  /** When only the prices point to it: the last trade in the old units. */
  after: IsoDate | null;
  /** A split already added that this would only cancel out, so that one is what looks wrong. */
  doubted: StockSplit | null;
}

/** Stocks whose trades look as if a split is missing. */
export function useSplitSuggestions(): StockSuggestion[] {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const declined = useStore(useApp().declinedSplits);
  const version = useSyncExternalStore(market.history.subscribeAll, () => market.history.version());

  const fromRecords = useMemo(() => {
    const suggestions = new Map<string, StockSuggestion>();
    for (const instrument of Object.values(portfolio.instruments)) {
      if (instrument.kind !== 'stock') continue;
      const ownSplits = splitsOf(portfolio.splits, instrument.id);
      const found = suggestFromRecord(portfolio.trades.filter(({ instrumentId }) => instrumentId === instrument.id), ownSplits);
      if (!found) continue;
      const date = recordDay(found.record);
      const doubted = ownSplits.find((split) => isNearSplit(split, { ...split, date })) ?? null;
      suggestions.set(instrument.id, { ...found, instrument, key: `${instrument.id} ${found.newUnits}:${found.oldUnits} ${date}`, after: null, doubted });
    }
    return suggestions;
  }, [portfolio]);

  return useMemo(() => Object.values(portfolio.instruments).flatMap((instrument) => {
    const suggestion = fromRecords.get(instrument.id) ?? fromPrices(instrument);
    return suggestion && !declined.includes(suggestion.key) ? [suggestion] : [];

    function fromPrices({ id, kind }: Instrument): StockSuggestion | null {
      const history = kind === 'stock' ? market.view.historyOf(id) : null;
      const found = history && suggestSplit(tradesOf(portfolio, id), history);
      if (!found) return null;
      const doubted = splitsOf(portfolio.splits, id).find((split) => Math.abs(splitRatio(split) * splitRatio(found) - 1) < 0.05) ?? null;
      return { ...found, instrument, key: `${id} ${found.newUnits}:${found.oldUnits}`, record: null, doubted };
    }
  // `version` stands for the history read through `market.view`.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [portfolio, market, declined, version, fromRecords]);
}
