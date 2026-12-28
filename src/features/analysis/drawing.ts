import type { AnalysisChartProps, ChartDay } from '../../ui/AnalysisChart';

export interface ReadoutItem {
  name: string;
  value: string;
  /** Matches the line it describes. */
  colour?: string;
}

/** What one mode puts on the chart, and the figures to show for a day. */
export interface Drawing extends Pick<AnalysisChartProps, 'from' | 'candles' | 'lines' | 'volumes' | 'strength' | 'levels' | 'formatValue'> {
  /** The figures for a day, or for the latest when null. */
  readout(date: string | null): ReadoutItem[];
}

export const BARE = { candles: null, volumes: null, strength: null, levels: [] } satisfies Partial<Drawing>;

export const COLOURS = {
  up: '#45e397',
  down: '#ff8278',
  white: '#ffffff',
  shortAverage: '#ffd23f',
  longAverage: '#ff8ae2',
  bands: '#aab5ff',
  paid: '#c5f04a',
  strength: '#aab5ff',
  compared: ['#5ad7ff', '#ff9f45', '#ff8ae2'],
} as const;

/** Looks up a line's value on a day. Without one there, or for the latest, it is the last known before. */
export function valueOn(values: readonly ChartDay[], date: string | null): number | null {
  if (date === null) return values.at(-1)?.value ?? null;
  return values.findLast((day) => day.date <= date)?.value ?? null;
}

/** Joins one answer per day to its date, leaving out the days without one. */
export function datedValues<T>(days: readonly { date: string }[], answers: readonly (T | null)[], pick: (answer: T) => number | null): ChartDay[] {
  return answers.flatMap((answer, index) => {
    const date = days[index]?.date;
    const value = answer === null ? null : pick(answer);
    return date === undefined || value === null ? [] : [{ date, value }];
  });
}
