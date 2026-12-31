import { createIndicator } from './instrument';
import type { Instrument } from './types';

export interface KnownIndicator {
  instrument: Instrument;
  /** What its level says, in a few words. */
  meaning: string;
}

function known(symbol: string, name: string, meaning: string): KnownIndicator {
  return { instrument: createIndicator(symbol, name), meaning };
}

/** The nine in the free plan, seen working with a real free key on 31 December 2026, under the symbols Yahoo Finance uses. */
export const FREE_INDICATORS: readonly KnownIndicator[] = [
  known('GSPC', 'S&P 500', '500 of the largest US companies. The usual measure of the US market'),
  known('IXIC', 'Nasdaq Composite', 'Nearly every stock on the Nasdaq, so mostly technology'),
  known('DJI', 'Dow Jones', '30 large, long-established US companies'),
  known('RUT', 'Russell 2000', 'About 2,000 smaller US companies'),
  known('VIX', 'VIX volatility index', 'How far traders expect the S&P 500 to swing. Higher means more worry'),
  known('FTSE', 'FTSE 100', '100 of the largest companies in London'),
  known('STOXX50E', 'Euro Stoxx 50', '50 of the largest companies in the euro area'),
  known('N225', 'Nikkei 225', '225 large Japanese companies'),
  known('HSI', 'Hang Seng', 'The largest companies in Hong Kong'),
];

const NAMES = new Map(FREE_INDICATORS.map(({ instrument }) => [instrument.id, instrument.name]));

/** The app's own name for an indicator it knows, whatever name was saved with it. That may be only its symbol, or too long for Home. */
export function nameOf({ id, name }: Pick<Instrument, 'id' | 'name'>): string {
  return NAMES.get(id) ?? name;
}

export function matchIndicators(text: string): KnownIndicator[] {
  const wanted = text.trim().toLowerCase().replace('^', '');
  return FREE_INDICATORS.filter(({ instrument, meaning }) => `${instrument.symbol} ${instrument.name} ${meaning}`.toLowerCase().includes(wanted));
}
