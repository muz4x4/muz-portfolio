import { useEffect, useMemo, useState } from 'react';
import { averagePaidIn, buildChart, buildPosition, inTradeOrder, localDate, type ChartSpan, type Instrument, type PriceChart, type PricePoint } from '../../domain';
import { useMarketVersion, useNow, usePortfolio, useQuote, useWorkspace } from '../hooks';

export interface ChartState {
  chart: PriceChart;
  isLoading: boolean;
}

/** Gathers everything a chart needs and keeps it live. `hidesHolding` leaves out what the user paid. */
export function useChart(instrument: Instrument, range: ChartSpan, { hidesHolding = false } = {}): ChartState {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const quote = useQuote(instrument.id);
  const intraday = useIntraday(instrument, range);
  const version = useMarketVersion();
  const now = useNow(60_000);

  return useMemo(() => {
    const trades = hidesHolding ? [] : inTradeOrder(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id));
    const daily = market.view.historyOf(instrument.id);
    const chart = buildChart(
      {
        instrument,
        quote,
        daily,
        intraday: intraday.points,
        samples: market.samplesOf(instrument.id),
        recent: market.recentOf(instrument.id),
        averageCost: averagePaidIn(instrument.currency, buildPosition(trades)),
        firstTradeDate: trades[0]?.date ?? null,
        now,
        today: localDate(now),
      },
      range,
    );
    return { chart, isLoading: intraday.isLoading };
    // `version` stands for the history read through `market.view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, portfolio, instrument, quote, intraday, range, version, now, hidesHolding]);
}

const NOTHING = { points: [] as PricePoint[], isLoading: false };

function useIntraday(instrument: Instrument, range: ChartSpan) {
  const { market } = useWorkspace();
  const span = range === '1H' || range === '4H' ? 'hours' : range === '1D' ? 1 : range === '5D' ? 5 : null;
  const [loaded, setLoaded] = useState<{ key: string; points: PricePoint[] } | null>(null);
  const key = `${instrument.id} ${span}`;

  useEffect(() => {
    if (span === null || instrument.kind === 'currency') return;
    let isCurrent = true;
    const show = (points: PricePoint[]) => {
      if (isCurrent) setLoaded({ key, points });
    };
    // With no history, the chart still shows the prices seen live.
    market.intraday(instrument, span).then(show, () => show([]));
    return () => {
      isCurrent = false;
    };
  }, [market, instrument, span, key]);

  return useMemo(() => {
    if (span === null || instrument.kind === 'currency') return NOTHING;
    return loaded?.key === key ? { points: loaded.points, isLoading: false } : { points: [], isLoading: true };
  }, [span, instrument, loaded, key]);
}
