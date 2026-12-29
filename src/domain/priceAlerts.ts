import type { MarketView } from './portfolioSummary';
import type { CurrencyCode, Instrument } from './types';

/** A price the user wants to hear about. */
export interface PriceAlert {
  id: string;
  instrumentId: string;
  price: number;
  /** The instrument's own currency. Missing on alerts from before 0.6.4, which are in the home currency. */
  currency?: CurrencyCode;
}

/** Puts an alert from before 0.6.4 into the instrument's own currency. Null until the exchange rate is known. */
export function upgradeAlert(alert: PriceAlert, { kind, currency }: Instrument, market: Pick<MarketView, 'rateOf'>): PriceAlert | null {
  if (alert.currency !== undefined) return alert;
  const rate = kind === 'currency' ? 1 : market.rateOf(currency);
  return rate === null ? null : { ...alert, price: alert.price / rate, currency };
}

/** What is remembered about an alert between prices. */
export interface AlertWatch {
  /** The side the user was last told about. */
  isAbove: boolean;
  /** The price has crossed but not moved clear yet. */
  isHovering: boolean;
}

/** How far a price must move past the line before crossing back counts. Stops one alert telling many times. */
const CLEAR = 0.005;

export function watchAlert(watch: AlertWatch | undefined, alertPrice: number, price: number): { watch: AlertWatch; hasCrossed: boolean } {
  const isAbove = price >= alertPrice;
  if (!watch) return { watch: { isAbove, isHovering: false }, hasCrossed: false };
  const isClear = Math.abs(price / alertPrice - 1) >= CLEAR;
  if (isAbove === watch.isAbove) return { watch: { isAbove, isHovering: watch.isHovering && !isClear }, hasCrossed: false };
  if (watch.isHovering && !isClear) return { watch, hasCrossed: false };
  return { watch: { isAbove, isHovering: !isClear }, hasCrossed: true };
}
