import { quoteAge, type InstrumentKind, type Quote } from '../domain';
import { useNow } from './hooks';

/** How old a price is, counting up by itself. Amber when it is too old to trust. */
export function PriceAge({ kind, quote }: { kind: InstrumentKind; quote: Quote }) {
  const now = useNow(1_000);
  const { text, isStale } = quoteAge(kind, quote, now);
  return <span style={isStale ? { color: 'var(--warn)' } : undefined}>{text}</span>;
}
