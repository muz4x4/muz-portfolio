import type { Time, UTCTimestamp } from 'lightweight-charts';
import type { AnalysisChartProps, ChartDay } from './analysisChartTypes';

export function chartTime(date: string): UTCTimestamp {
  return (Date.parse(`${date}T00:00:00Z`) / 1000) as UTCTimestamp;
}

export function dateOf(time: Time): string {
  return new Date(Number(time) * 1000).toISOString().slice(0, 10);
}

export function lineData(values: readonly ChartDay[]) {
  return values.map(({ date, value }) => ({ time: chartTime(date), value }));
}

/** The highest and lowest values between two moments, which is all a scale needs. */
export function valuesIn(values: readonly ChartDay[], from: number, to: number): number[] {
  const inView = values.filter(({ date }) => chartTime(date) >= from && chartTime(date) <= to).map(({ value }) => value);
  return inView.length === 0 ? [] : [Math.min(...inView), Math.max(...inView)];
}

export function mainValueOn({ candles, lines }: Pick<AnalysisChartProps, 'candles' | 'lines'>, date: string): number | undefined {
  return candles ? candles.find((day) => day.date === date)?.close : lines[0]?.values.find((day) => day.date === date)?.value;
}

export function lastDate({ candles, lines }: Pick<AnalysisChartProps, 'candles' | 'lines'>): string | null {
  return (candles ?? lines[0]?.values)?.at(-1)?.date ?? null;
}
