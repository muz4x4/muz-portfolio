import { useMemo } from 'react';
import { averagePaidIn, buildChart, buildPosition, inTradeOrder, isGold, isIndicator, localDate, tradesOf, type ChartSpan, type Instrument, type PriceChart } from '../../domain';
import { useMarketVersion, useNow, usePortfolio, useQuote, useWorkspace } from '../hooks';
import { oldestSaved, useIntraday, type SavedNote } from '../useIntraday';

export interface ChartState {
  chart: PriceChart;
  isLoading: boolean;
  /** The day so far is still on its way, so what there is would mislead. After one failed download it is drawn, with a note. */
  isTooSoon: boolean;
  /** Set while the prices drawn are saved ones that are out of date. */
  saved: SavedNote | null;
}

/** Gathers everything a chart needs and keeps it live. `hidesHolding` leaves out what the user paid. */
export function useChart(instrument: Instrument, range: ChartSpan, { hidesHolding = false } = {}): ChartState {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const quote = useQuote(instrument.id);
  // No free source has gold within the day, so its 1D holds only what the app saw.
  const hasIntraday = instrument.kind !== 'currency' && !isIndicator(instrument) && !(isGold(instrument) && range === '1D');
  const span = !hasIntraday ? null : range === '1H' || range === '4H' ? 'hours' : range === '1D' || range === '5D' ? 5 : null;
  const { prices, points, progress, hasFailed } = useIntraday(useMemo(() => [instrument], [instrument]), span);
  const intraday = points.get(instrument.id);
  const version = useMarketVersion();
  const now = useNow(60_000);

  return useMemo(() => {
    const trades = hidesHolding ? [] : inTradeOrder(tradesOf(portfolio, instrument.id));
    const daily = market.view.historyOf(instrument.id);
    const chart = buildChart(
      {
        instrument,
        quote,
        daily,
        intraday: intraday ?? [],
        samples: market.samplesOf(instrument.id),
        recent: market.recentOf(instrument.id),
        averageCost: averagePaidIn(instrument.currency, buildPosition(trades)),
        firstTradeDate: trades[0]?.date ?? null,
        now,
        today: localDate(now),
      },
      range,
    );
    return {
      chart, isLoading: progress !== null && !prices.has(instrument.id), isTooSoon: chart.isPatchy && progress !== null && !hasFailed,
      saved: oldestSaved(prices, progress),
    };
    // `version` stands for the history read through `market.view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, portfolio, instrument, quote, intraday, prices, progress, hasFailed, range, version, now, hidesHolding]);
}
