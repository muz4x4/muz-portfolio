import { useEffect, useMemo, useState } from 'react';
import { createInstrument, findKnown, isGold, type CurrencyCode, type Instrument } from '../domain';
import type { SearchResult } from '../services';
import { Field, Row, Segments } from '../ui';
import { currencySymbol } from './currencySymbol';
import { useIsOffline, usePortfolio, useWorkspace } from './hooks';
import { describeLookup, type Lookup } from './instrumentLookup';
import { describeCoin } from './tickerLabel';

const SEARCH_DELAY = 400;
const TYPED_CURRENCIES = (['USD', 'CAD', 'AUD'] as const).map((value: CurrencyCode) => ({ value, text: currencySymbol(value) }));

interface InstrumentPickerProps {
  label: string;
  /** Trades can't be in an exchange rate, so the trade form leaves those out. */
  allowRates: boolean;
  onPick(instrument: Instrument): void;
}

/** Finds a stock, coin or exchange rate by name or ticker. */
export function InstrumentPicker({ label, allowRates, onPick }: InstrumentPickerProps) {
  const [text, setText] = useState('');
  const [typedCurrency, setTypedCurrency] = useState<CurrencyCode>('USD');
  const { instruments } = usePortfolio();
  const wanted = text.trim();
  const { found, lookup } = useLookup(wanted);

  const options = useMemo(() => {
    const lower = wanted.toLowerCase();
    if (!lower) return [];
    const own = Object.values(instruments).filter(({ symbol, name }) => `${symbol} ${name}`.toLowerCase().includes(lower));
    // Room is kept for the user's own, which come last.
    const stocks = found.slice(0, 5).map(({ symbol, name }) => createInstrument('stock', symbol, name, 'USD'));
    const known = findKnown(wanted);
    // Typing a full name, such as Gold, means that one rather than the many companies named after it.
    const exact = known.filter(({ name }) => name.toLowerCase() === lower);
    const unique = new Map([...exact, ...stocks, ...known, ...own].map((option) => [option.id, option]));
    return [...unique.values()].filter((option) => allowRates || option.kind !== 'currency').slice(0, 9);
  }, [wanted, instruments, found, allowRates]);

  const isTicker = /^[A-Za-z][A-Za-z0-9.-]{0,11}$/.test(wanted);
  const isListed = options.some((option) => option.kind === 'stock' && option.symbol === wanted.toUpperCase());

  return (
    <div>
      <Field
        label={label} value={text} onChange={(event) => setText(event.target.value)} placeholder="Name or ticker" autoCapitalize="characters"
        hint={<span role="status">{describeLookup(lookup, wanted, options.length > 0)}</span>}
      />
      {options.map((option) => (
        <Row key={option.id} title={option.name} detail={describe(option)} onClick={() => onPick(option)} />
      ))}
      {isTicker && !isListed && lookup !== 'looking' && (
        <>
          {lookup !== 'done' && <Row title={`Use ${wanted.toUpperCase()}`} detail="US stock, not checked" onClick={() => onPick(createInstrument('stock', wanted, '', 'USD'))} />}
          <Row
            title={`Not listed? Add ${wanted.toUpperCase()} anyway`} detail={`You type its price yourself, in ${currencySymbol(typedCurrency)}`}
            onClick={() => onPick(createInstrument('stock', wanted, '', typedCurrency, 'typed'))}
          />
          <div style={{ marginTop: 8 }}>
            <Segments label="Currency for a price you type" options={TYPED_CURRENCIES} value={typedCurrency} onChange={(currency) => setTypedCurrency(currency)} />
          </div>
        </>
      )}
    </div>
  );
}

function describe(instrument: Instrument): string {
  const { kind, symbol, currency, priceSource } = instrument;
  if (isGold(instrument)) return describeCoin(instrument);
  if (kind === 'crypto') return `${symbol}, in ${currencySymbol(currency)}`;
  if (kind === 'currency') return 'Exchange rate';
  return priceSource === 'typed' ? `${symbol}, you type the price` : `${symbol}, US stock`;
}

/**
 * Waits for a pause in typing before asking, to stay inside the free plan's limit.
 * Without a key or a connection nothing is asked, and the ticker is taken as typed.
 */
function useLookup(wanted: string): { found: SearchResult[]; lookup: Lookup } {
  const { search } = useWorkspace().market;
  const isOffline = useIsOffline();
  /** The last answer, and what it was for. Null results mean the search failed. */
  const [answer, setAnswer] = useState<{ wanted: string; results: SearchResult[] | null }>({ wanted: '', results: [] });

  useEffect(() => {
    if (!search || isOffline || wanted === '') return;
    let isCurrent = true;
    const settle = (results: SearchResult[] | null) => {
      if (isCurrent) setAnswer({ wanted, results });
    };
    const timer = setTimeout(() => void search.search(wanted).then(settle, () => settle(null)), SEARCH_DELAY);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [search, isOffline, wanted]);

  // While more is typed, the matches so far stay on screen.
  const found = (wanted.startsWith(answer.wanted) && wanted !== '' && answer.results) || [];
  if (!search) return { found, lookup: 'no-key' };
  if (isOffline) return { found, lookup: 'offline' };
  if (answer.wanted !== wanted) return { found, lookup: 'looking' };
  return { found, lookup: answer.results ? 'done' : 'failed' };
}
