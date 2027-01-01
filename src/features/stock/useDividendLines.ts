import { useMemo } from 'react';
import { dividendsOf, type ChartSpan, type Instrument, type IsoDate } from '../../domain';
import { formatDate, formatDayMonth, formatMove, MASK } from '../../ui';
import type { ChartFlow } from '../../ui/PriceChart';
import { useApp, usePortfolio, useStore } from '../hooks';

/** From here up the cents don't matter on a graph. */
const WHOLE_DOLLARS = 10;

interface DividendLines {
  /** Whether this stock ever paid one, so that the switch is there only when it does something. */
  hasAny: boolean;
  /** Undefined when the range has none, so that no room is kept for them. */
  flowsFor: (() => ChartFlow[]) | undefined;
}

/**
 * The dividends of one stock as upright lines, each with its amount and date. A record holds only the day,
 * so a graph within one day can't say where the line goes and has none.
 */
export function useDividendLines(instrument: Instrument, range: ChartSpan, start: number | undefined): DividendLines {
  const portfolio = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);
  return useMemo(() => {
    // One line a day: a broker may pay in parts, or take one back and pay it again.
    const byDay = new Map<IsoDate, number>();
    for (const { date, amount } of dividendsOf(portfolio, instrument.id)) byDay.set(date, (byDay.get(date) ?? 0) + amount);
    const isWithinDay = range === '1H' || range === '4H' || range === '1D';
    const lines = isWithinDay || start === undefined ? [] : [...byDay].map(([date, amount]): ChartFlow => ({
      time: range === '5D' ? new Date(`${date}T12:00:00`).getTime() : Date.parse(`${date}T00:00:00Z`),
      isIn: amount > 0,
      text: formatMove(amount, { decimals: Math.abs(amount) < WHOLE_DOLLARS ? 2 : 0, isHidden }),
      under: formatDayMonth(date),
      detail: `Dividend ${isHidden ? MASK : formatMove(amount, { decimals: 2 })}, ${formatDate(date)}`,
    })).filter(({ time }) => time >= start);
    return { hasAny: byDay.size > 0, flowsFor: lines.length > 0 ? () => lines : undefined };
  }, [portfolio, instrument.id, range, start, isHidden]);
}
