import { createIndicator } from './instrument';
import type { Instrument } from './types';

/** Offered by name, under the symbols Yahoo Finance uses, which most people know. */
export const KNOWN_INDICATORS: readonly Instrument[] = (
  [
    ['GSPC', 'S&P 500'], ['VIX', 'VIX volatility index'], ['NDX', 'Nasdaq 100'], ['DJI', 'Dow Jones Industrial Average'], ['RUT', 'Russell 2000 small companies'],
  ] as const
).map(([symbol, name]) => createIndicator(symbol, name));

export function findIndicators(text: string): Instrument[] {
  const wanted = text.trim().toLowerCase().replace('^', '');
  return KNOWN_INDICATORS.filter(({ symbol, name }) => `${symbol} ${name}`.toLowerCase().includes(wanted));
}
