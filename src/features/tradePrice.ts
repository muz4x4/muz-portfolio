import { HOME_CURRENCY, type Instrument, type Trade } from '../domain';
import { showPrice } from './showPrice';

/** What one unit cost or fetched, in the stock's own currency. In the home currency if that was never recorded. */
export function tradePrice({ priceEach, totalHome, units }: Trade, instrument: Instrument): string {
  return priceEach === null ? showPrice({ kind: instrument.kind, currency: HOME_CURRENCY }, totalHome / units) : showPrice(instrument, priceEach);
}
