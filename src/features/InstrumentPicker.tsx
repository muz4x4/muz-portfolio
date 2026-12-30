import { useEffect, useMemo, useState } from 'react';
import { createInstrument, createStockInHome, findKnown, isGold, isIndicator, isStockInHome, type CurrencyCode, type Instrument } from '../domain';
import type { SearchResult } from '../services';
import { Field, Row, Segments } from '../ui';
import { currencyName, OFFERED_CURRENCIES } from './currencySymbol';
import { useIsOffline, usePortfolio, useWorkspace } from './hooks';
import { describeLookup, type Lookup } from './instrumentLookup';
import { describeCoin } from './tickerLabel';

const SEARCH_DELAY = 400;
const TYPED_CURRENCIES = OFFERED_CURRENCIES.map((value) => ({ value, text: currencyName(value) }));

interface InstrumentPickerProps {
  label: string;
  /** Offers exchange rates and stocks in A$ as well. Those can only be watched, so the trade form leaves them out. */
  isForWatching: boolean;
  onPick(instrument: Instrument): void;
}

/** Finds a stock, coin or exchange rate by name or ticker. */
export function InstrumentPicker({ label, isForWatching, onPick }: InstrumentPickerProps) {
  const [text, setText] = useState('');
  const [typedCurrency, setTypedCurrency] = useState<CurrencyCode>('USD');
  const { instruments } = usePortfolio();
  const wanted = text.trim();
  const { found, lookup } = useLookup(wanted);

  const options = useMemo(() => {
    const lower = wanted.toLowerCase();
    if (!lower) return [];
    const own = Object.values(instruments).filter((item) => !isIndicator(item) && `${item.symbol} ${item.name}`.toLowerCase().includes(lower));
    // Room is kept for the user's own, which come last.
    const stocks = found.slice(0, 5).map(({ symbol, name }) => createInstrument('stock', symbol, name, 'USD'));
    const known = findKnown(wanted).filter(({ currency }) => OFFERED_CURRENCIES.includes(currency));
    // Typing a full name, such as Gold, means that one rather than the many companies named after it.
    const exact = known.filter(({ name }) => name.toLowerCase() === lower);
    const unique = new Map([...exact, ...stocks, ...known, ...own].map((option) => [option.id, option]));
    const all = [...unique.values()];
    if (!isForWatching) return all.filter((option) => option.kind !== 'currency' && !isStockInHome(option)).slice(0, 9);
    return withStockInHome(all, wanted).slice(0, 10);
  }, [wanted, instruments, found, isForWatching]);

  const isTicker = /^[A-Za-z][A-Za-z0-9.-]{0,11}$/.test(wanted);
  const isListed = options.some((option) => option.kind === 'stock' && !isStockInHome(option) && option.symbol === wanted.toUpperCase());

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
            title={`Not listed? Add ${wanted.toUpperCase()} anyway`} detail={`You type its price yourself, in ${currencyName(typedCurrency)}`}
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

/** Offers the likeliest stock in A$ too, right after it. Offering every one would double the list. */
function withStockInHome(options: Instrument[], wanted: string): Instrument[] {
  const stocks = options.filter((option) => option.kind === 'stock' && option.priceSource === 'feed' && !isStockInHome(option));
  const likeliest = stocks.find(({ symbol }) => symbol === wanted.toUpperCase()) ?? stocks[0];
  if (!likeliest) return options;
  const inHome = createStockInHome(likeliest);
  return options.filter(({ id }) => id !== inHome.id).flatMap((option) => (option === likeliest ? [option, inHome] : [option]));
}

function describe(instrument: Instrument): string {
  const { kind, symbol, currency, priceSource } = instrument;
  if (isGold(instrument)) return describeCoin(instrument);
  if (kind === 'crypto') return `${symbol}, in ${currencyName(currency)}`;
  if (kind === 'currency') return 'Exchange rate';
  if (isStockInHome(instrument)) return `${symbol}, US stock in ${currencyName(currency)}`;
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
