import type { ChartSpan } from './chart';

/** What the ticker display can show, kept apart from the range that Home and the charts share. A week is the five-day chart. */
export const TICKER_PERIODS = [
  { value: '1H', text: '1H', name: 'past hour' },
  { value: '4H', text: '4H', name: 'past 4 hours' },
  { value: '1D', text: '1D', name: 'today' },
  { value: '5D', text: '1W', name: 'past week' },
] as const satisfies readonly { value: ChartSpan; text: string; name: string }[];

export type TickerPeriod = (typeof TICKER_PERIODS)[number]['value'];

/** The period last chosen for a ticker, or a day when there is none this version knows. */
export function tickerPeriod(saved: unknown): (typeof TICKER_PERIODS)[number] {
  return TICKER_PERIODS.find(({ value }) => value === saved) ?? TICKER_PERIODS[2];
}
