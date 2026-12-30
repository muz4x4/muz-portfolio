import { createIndicator, isIndicator } from './instrument';
import type { Instrument } from './types';

export interface KnownIndicator {
  instrument: Instrument;
  /** What its level says, in a few words. */
  meaning: string;
}

function known(symbol: string, name: string, meaning: string): KnownIndicator {
  return { instrument: createIndicator(symbol, name), meaning };
}

/** Under the symbols Yahoo Finance uses, which most people know. The user has seen each of these work on the free plan. */
export const FREE_INDICATORS: readonly KnownIndicator[] = [
  known('GSPC', 'S&P 500', '500 of the largest US companies. The usual measure of the US market'),
  known('IXIC', 'Nasdaq Composite', 'Nearly every stock on the Nasdaq, so mostly technology'),
  known('VIX', 'VIX volatility index', 'How far traders expect the S&P 500 to swing. Higher means more worry'),
];

/** The free plan has only some of these, and doesn't say which, so they are offered once the user's own plan has answered. */
export const OTHER_INDICATORS: readonly KnownIndicator[] = [
  known('DJI', 'Dow Jones Industrial Average', '30 large, long-established US companies'),
  known('NDX', 'Nasdaq 100', 'The 100 largest Nasdaq companies, without the banks'),
  known('RUT', 'Russell 2000', 'About 2,000 smaller US companies'),
  known('SOX', 'PHLX Semiconductor', '30 companies that design or make computer chips'),
  known('NYA', 'NYSE Composite', 'The stocks on the New York Stock Exchange'),
  known('TNX', 'US 10-year yield', 'The interest rate on 10-year US government debt'),
  known('TYX', 'US 30-year yield', 'The interest rate on 30-year US government debt'),
  known('IRX', 'US 13-week yield', 'The interest rate on short US government debt'),
  known('AXJO', 'S&P/ASX 200', '200 of the largest Australian companies'),
  known('FTSE', 'FTSE 100', '100 of the largest companies in London'),
  known('GDAXI', 'DAX', '40 of the largest German companies'),
  known('STOXX50E', 'Euro Stoxx 50', '50 of the largest companies in the euro area'),
  known('N225', 'Nikkei 225', '225 large Japanese companies'),
  known('HSI', 'Hang Seng', 'The largest companies in Hong Kong'),
];

const NAMES = new Map([...FREE_INDICATORS, ...OTHER_INDICATORS].map(({ instrument }) => [instrument.id, instrument.name]));

/** One that the user added by typing its symbol has only that for a name. */
export function nameOf(instrument: Instrument): string {
  const { id, symbol, name } = instrument;
  return (isIndicator(instrument) && name === symbol && NAMES.get(id)) || name;
}

export function matchIndicators(offered: readonly KnownIndicator[], text: string): KnownIndicator[] {
  const wanted = text.trim().toLowerCase().replace('^', '');
  return offered.filter(({ instrument, meaning }) => `${instrument.symbol} ${instrument.name} ${meaning}`.toLowerCase().includes(wanted));
}
