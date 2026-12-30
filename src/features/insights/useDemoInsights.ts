import { useState } from 'react';
import type { Insights } from '../../domain';
import { usePortfolio, useSummary, useWorkspace } from '../hooks';
import { showPrice } from '../showPrice';
import { demoInsights } from './demoInsights';

/** Kept as it was when opened, as a real one would be, while the demo's prices move on. */
export function useDemoInsights(): Insights {
  const summary = useSummary('1D');
  const { instruments, watchlist } = usePortfolio();
  const { market } = useWorkspace();
  const [insights] = useState(() => demoInsights(summary, watchlist.flatMap((id) => {
    const [instrument, quote] = [instruments[id], market.view.quoteOf(id)];
    return instrument && quote?.previousClose ? [{ symbol: instrument.symbol, percent: (quote.price / quote.previousClose - 1) * 100, price: showPrice(instrument, quote.price) }] : [];
  }), Date.now()));
  return insights;
}
