import { useEffect, useMemo, useState } from 'react';
import { buildChart, buildPosition, inTradeOrder, localDate, type Instrument, type PriceChart, type PricePoint, type Range } from '../../domain';
import { useMarketVersion, useNow, usePortfolio, useQuote, useWorkspace } from '../hooks';

export interface ChartState {
  chart: PriceChart;
  isLoading: boolean;
}

/** Gathers everything a chart needs and keeps it live. */
export function useChart(instrument: Instrument, range: Range): ChartState {
  const { market } = useWorkspace();
  const portfolio = usePortfolio();
  const quote = useQuote(instrument.id);
  const intraday = useIntraday(instrument, range);
  const version = useMarketVersion();
  const now = useNow(60_000);

  return useMemo(() => {
    const trades = inTradeOrder(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id));
    const daily = market.view.historyOf(instrument.id);
    // An exchange rate is shown as itself, not turned into A$.
    const isRate = instrument.kind === 'currency';
    const chart = buildChart(
      {
        instrument,
        quote,
        rate: isRate ? 1 : market.view.rateOf(instrument.currency),
        rateOn: isRate ? () => 1 : (date) => market.view.rateOn(instrument.currency, date),
        daily,
        intraday: intraday.points,
        samples: market.samplesOf(instrument.id),
        averageCost: buildPosition(trades).averageHome,
        firstTradeDate: trades[0]?.date ?? null,
        now,
        today: localDate(now),
      },
      range,
    );
    return { chart, isLoading: intraday.isLoading };
    // `version` stands for the rates and history read through `market.view`.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [market, portfolio, instrument, quote, intraday, range, version, now]);
}

const NOTHING = { points: [] as PricePoint[], isLoading: false };

function useIntraday(instrument: Instrument, range: Range) {
  const { market } = useWorkspace();
  const days = range === '1D' ? 1 : range === '5D' ? 5 : null;
  const [loaded, setLoaded] = useState<{ key: string; points: PricePoint[] } | null>(null);
  const key = `${instrument.id} ${days}`;

  useEffect(() => {
    if (days === null || instrument.kind === 'currency') return;
    let isCurrent = true;
    const show = (points: PricePoint[]) => {
      if (isCurrent) setLoaded({ key, points });
    };
    // With no history, the chart still shows the prices seen live.
    market.intraday(instrument, days).then(show, () => show([]));
    return () => {
      isCurrent = false;
    };
  }, [market, instrument, days, key]);

  return useMemo(() => {
    if (days === null || instrument.kind === 'currency') return NOTHING;
    return loaded?.key === key ? { points: loaded.points, isLoading: false } : { points: [], isLoading: true };
  }, [days, instrument, loaded, key]);
}
