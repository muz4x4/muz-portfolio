import { parseAmount, type CurrencyCode, type TradeEntry } from '../../domain';
import { formatPrice, Message } from '../../ui';
import { useWorkspace } from '../hooks';

/** A bigger gap than this between the total and today's rate is more likely a mistake than a real price. */
const SUSPICIOUS_GAP = 0.1;

/** Points out a total that doesn't fit the price and today's exchange rate, such as a missing zero. */
export function RateCheck({ currency, entry }: { currency: CurrencyCode; entry: TradeEntry }) {
  const { market } = useWorkspace();
  const rate = market.view.rateOf(currency);
  const units = parseAmount(entry.units);
  const priceEach = parseAmount(entry.priceEach);
  const total = parseAmount(entry.totalHome);
  if (entry.side === 'opening' || !units || !priceEach || !total || rate === null) return null;
  const expected = units * priceEach * rate;
  if (Math.abs(total / expected - 1) <= SUSPICIOUS_GAP) return null;
  return <Message tone="warning">At today’s rate that would be about {formatPrice(expected)}. Check the units, price and total.</Message>;
}
