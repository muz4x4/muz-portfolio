import type { MarketView } from './portfolioSummary';
import type { Instrument } from './types';

/** A price the user wants to hear about. */
export interface PriceAlert {
  id: string;
  instrumentId: string;
  /** In the home currency, like every price on screen. An exchange rate is as shown. */
  price: number;
}

/** The latest price as screens show it: in the home currency, or an exchange rate as itself. */
export function shownPrice({ id, kind, currency }: Instrument, market: Pick<MarketView, 'quoteOf' | 'rateOf'>): number | null {
  const quote = market.quoteOf(id);
  const rate = kind === 'currency' ? 1 : market.rateOf(currency);
  return !quote || rate === null ? null : quote.price * rate;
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
