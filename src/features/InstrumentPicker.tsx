import { useEffect, useMemo, useState } from 'react';
import { createInstrument, findKnown, type CurrencyCode, type Instrument } from '../domain';
import type { SearchResult } from '../services';
import { Field, Row, Segments } from '../ui';
import { currencySymbol } from './currencySymbol';
import { useIsOffline, usePortfolio, useWorkspace } from './hooks';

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
  const { found, canSearch } = useSearch(text);
  const wanted = text.trim();

  const options = useMemo(() => {
    const lower = wanted.toLowerCase();
    if (!lower) return [];
    const own = Object.values(instruments).filter(({ symbol, name }) => `${symbol} ${name}`.toLowerCase().includes(lower));
    const stocks = found.map(({ symbol, name }) => createInstrument('stock', symbol, name, 'USD'));
    const unique = new Map([...stocks, ...findKnown(wanted), ...own].map((option) => [option.id, option]));
    return [...unique.values()].filter((option) => allowRates || option.kind !== 'currency').slice(0, 8);
  }, [wanted, instruments, found, allowRates]);

  const isTicker = /^[A-Za-z][A-Za-z0-9.-]{0,11}$/.test(wanted);
  const isListed = options.some((option) => option.kind === 'stock' && option.symbol === wanted.toUpperCase());

  return (
    <div>
      <Field label={label} value={text} onChange={(event) => setText(event.target.value)} placeholder="Name or ticker" autoCapitalize="characters" />
      {options.map((option) => (
        <Row key={option.id} title={option.name} detail={describe(option)} onClick={() => onPick(option)} />
      ))}
      {isTicker && !isListed && (
        <>
          {!canSearch && <Row title={`Use ${wanted.toUpperCase()}`} detail="US stock, not checked" onClick={() => onPick(createInstrument('stock', wanted, '', 'USD'))} />}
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

function describe({ kind, symbol, priceSource }: Instrument): string {
  if (kind === 'crypto') return `${symbol}, in A$`;
  if (kind === 'currency') return 'Exchange rate';
  return priceSource === 'typed' ? `${symbol}, you type the price` : `${symbol}, US stock`;
}

/**
 * Waits for a pause in typing before asking, to stay inside the free plan's limit.
 * Without a key or a connection, `canSearch` is false and the ticker is taken as typed.
 */
function useSearch(text: string): { found: SearchResult[]; canSearch: boolean } {
  const { market } = useWorkspace();
  const [found, setFound] = useState<{ text: string; results: SearchResult[] }>({ text: '', results: [] });
  const [hasFailed, setHasFailed] = useState(false);
  const isOffline = useIsOffline();
  const wanted = text.trim();

  useEffect(() => {
    const { search } = market;
    if (!search || wanted === '') return;
    let isCurrent = true;
    const timer = setTimeout(() => {
      search.search(wanted).then(
        (results) => {
          if (!isCurrent) return;
          setHasFailed(false);
          setFound({ text: wanted, results });
        },
        () => isCurrent && setHasFailed(true),
      );
    }, SEARCH_DELAY);
    return () => {
      isCurrent = false;
      clearTimeout(timer);
    };
  }, [market, wanted]);

  return {
    found: wanted !== '' && wanted.startsWith(found.text) ? found.results : [],
    canSearch: market.search !== null && !isOffline && !hasFailed,
  };
}
