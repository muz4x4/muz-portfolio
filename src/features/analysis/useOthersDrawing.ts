import { useMemo } from 'react';
import { compareFrom, describeRatio, ratioOf, type DailyClose, type Instrument } from '../../domain';
import { formatPercent, formatRatio } from '../../ui';
import { tickerLabel } from '../tickerLabel';
import { BARE, COLOURS, valueOn, type Drawing } from './drawing';
import type { DailyPrices } from './useDailyPrices';

/** This stock against others, each as its change in % since the range began. */
export function useCompareDrawing(instruments: readonly Instrument[], prices: readonly DailyPrices[], from: string): Drawing {
  return useMemo(() => {
    const { from: start, lines } = compareFrom(prices.map(({ days }) => days), from);
    const named = instruments.map((instrument, index) => ({
      id: `compare ${instrument.id}`,
      name: tickerLabel(instrument),
      colour: index === 0 ? COLOURS.white : (COLOURS.compared[index - 1] ?? COLOURS.white),
      look: 'solid' as const,
      values: lines[index] ?? [],
    }));
    return {
      ...BARE,
      from: start,
      lines: named,
      formatValue: formatPercent,
      readout: (date) => named.map(({ name, colour, values }) => ({ name, colour, value: formatPercent(valueOn(values, date)) })),
    };
  }, [instruments, prices, from]);
}

export interface RatioDrawing extends Drawing {
  /** Where the ratio is now, in a sentence. */
  summary: string;
}

/** One stock's price divided by another's. The average leaves out the live price, so it stays put. */
export function useRatioDrawing(top: Instrument, bottom: Instrument | undefined, prices: readonly DailyPrices[], from: string): RatioDrawing | null {
  const history = prices[0]?.history;
  const otherHistory = prices[1]?.history;
  const ratio = useMemo(() => (history && otherHistory ? ratioOf(history, otherHistory, from) : null), [history, otherHistory, from]);
  const liveRatio = ratioNow(prices[0]?.days, prices[1]?.days);

  return useMemo(() => {
    if (!ratio || !bottom) return null;
    const { values, average, deviation } = ratio;
    const last = values.at(-1);
    const now = liveRatio ?? last?.value ?? average;
    // The latest day ends at the live prices.
    const shown = last ? [...values.slice(0, -1), { date: last.date, value: now }] : values;
    const level = (away: number, colour: string, text: string) => ({ value: average + away * deviation, colour, text });
    return {
      ...BARE,
      from: shown[0]?.date ?? from,
      lines: [{ id: 'ratio', colour: COLOURS.white, look: 'solid', values: shown }],
      levels: [
        level(0, COLOURS.paid, 'Average'), level(1, COLOURS.shortAverage, '+1 SD'), level(-1, COLOURS.shortAverage, '−1 SD'),
        level(2, COLOURS.down, '+2 SD'), level(-2, COLOURS.down, '−2 SD'),
      ],
      formatValue: formatRatio,
      readout: (date) => [
        { name: 'Ratio', value: formatRatio(valueOn(shown, date) ?? now), colour: COLOURS.white },
        { name: 'Average', value: formatRatio(average), colour: COLOURS.paid },
        { name: '1 SD', value: `±${formatRatio(deviation)}`, colour: COLOURS.shortAverage },
      ],
      summary: `One ${tickerLabel(top)} is worth ${formatRatio(now)} ${tickerLabel(bottom)} now, ${describeRatio({ now, average, deviation })} of ${formatRatio(average)} for this range.`,
    };
  }, [ratio, bottom, top, liveRatio, from]);
}

function ratioNow(top: readonly DailyClose[] | undefined, bottom: readonly DailyClose[] | undefined): number | null {
  const [a, b] = [top?.at(-1)?.close, bottom?.at(-1)?.close];
  return a && b ? a / b : null;
}
