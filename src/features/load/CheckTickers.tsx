import { useMemo, useState } from 'react';
import { createInstrument, type Instrument } from '../../domain';
import type { StockName } from '../../services';
import { Actions, Button, MainAction, Message, Note, Row, SectionTitle } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { InstrumentPicker } from '../InstrumentPicker';
import styles from './load.module.css';
import { useTickerLookup, type TickerLookup } from './useTickerLookup';

interface CheckTickersProps {
  names: StockName[];
  stocks: Record<string, Instrument>;
  onChange(stocks: Record<string, Instrument>): void;
  onDone(): void;
  onCancel(): void;
}

/** A broker's files name each company but not its ticker, so the user confirms each one, once. */
export function CheckTickers({ names, stocks, onChange, onDone, onCancel }: CheckTickersProps) {
  /** Names the user is finding a ticker for by hand. */
  const [picking, setPicking] = useState<ReadonlySet<string>>(new Set());
  // Kept from the first look, so that answering one doesn't start the lookup again.
  const [asked] = useState(() => names.filter(({ name }) => !stocks[name]));
  const { status, matches, retry } = useTickerLookup(asked);
  const missing = names.filter(({ name }) => !stocks[name]).length;
  const isChanging = names.some(({ name }) => stocks[name] && picking.has(name));
  const isHeld = ({ unitsLeft }: StockName) => unitsLeft > 1e-9;

  function setIsPicking(name: string, isPicking: boolean): void {
    const next = new Set(picking);
    if (isPicking) next.add(name);
    else next.delete(name);
    setPicking(next);
  }

  function choose(name: string, instrument: Instrument): void {
    onChange({ ...stocks, [name]: instrument.name === instrument.symbol ? { ...instrument, name } : instrument });
    setIsPicking(name, false);
  }

  const show = (list: StockName[]) => list.map((stock) => {
    const { name } = stock;
    const chosen = stocks[name];
    if (chosen && !picking.has(name)) {
      return (
        <Row
          key={name} title={chosen.symbol} detail={`${name}${chosen.currency === 'USD' ? '' : `, priced in ${currencySymbol(chosen.currency)}`}`}
          end={<Button look="link" style={{ width: 'auto' }} aria-label={`Change ${chosen.symbol}, ${name}`} onClick={() => setIsPicking(name, true)}>Change</Button>}
        />
      );
    }
    const isWaiting = status === 'looking' && !stock.suggestion && stock.isInUsd && !matches[name];
    return (
      <div key={name} className={styles.pick}>
        <h3>{name}</h3>
        {picking.has(name) || !(isWaiting || stock.suggestion || matches[name]?.length)
          ? (
            <>
              {matches[name]?.length === 0 && !picking.has(name) && <p className={styles.checkHint}>The lookup found nothing that fits.</p>}
              <InstrumentPicker label="Which stock is this?" isForWatching={false} onPick={(instrument) => choose(name, instrument)} />
              {picking.has(name) && <Button look="link" onClick={() => setIsPicking(name, false)}>{chosen ? `Keep ${chosen.symbol}` : 'Back to the suggestions'}</Button>}
            </>
          )
          : (
            <>
              {isWaiting ? <p className={styles.checkHint}>Looking it up…</p> : <Suggestions stock={stock} matches={matches[name] ?? []} onChoose={(instrument) => choose(name, instrument)} />}
              <Button look="link" onClick={() => setIsPicking(name, true)}>{isWaiting ? 'Find it myself' : 'Something else'}</Button>
            </>
          )}
      </div>
    );
  });

  return (
    <>
      <SectionTitle title="Check the tickers" note={missing > 0 ? `${missing} to confirm` : `${names.length} found`} />
      <Note>Your files give names, not tickers. These are the app’s best guesses, and it remembers your answers. Two names can be the same stock.</Note>
      <LookupNote status={status} onRetry={retry} />
      {show(names.filter(isHeld))}
      {names.some((stock) => !isHeld(stock)) && (
        <>
          <SectionTitle title="Sold, or renamed since" note="Less important" />
          {show(names.filter((stock) => !isHeld(stock)))}
        </>
      )}
      <Actions><Button look="link" onClick={onCancel}>Cancel</Button></Actions>
      <MainAction><Button disabled={missing > 0 || isChanging} onClick={onDone}>{missing > 0 ? `${missing} still to confirm` : 'These are right'}</Button></MainAction>
    </>
  );
}

/** Possible tickers, each accepted with one tap. None counts until then. */
function Suggestions({ stock, matches, onChoose }: { stock: StockName; matches: TickerLookup['matches'][string]; onChoose(instrument: Instrument): void }) {
  const options = useMemo(
    () => (stock.suggestion ? [stock.suggestion] : matches.map(({ symbol, name }) => createInstrument('stock', symbol, name, 'USD'))),
    [stock.suggestion, matches],
  );
  return (
    <>
      <p className={styles.checkHint}>
        <b>Check this.</b> {stock.suggestion ? 'It’s your broker’s own code, which can be out of date.' : options.length > 1 ? 'Several fit, best first. Tap the right one.' : 'It’s the closest match by name.'}
      </p>
      {options.map((option) => (
        <button key={option.id} type="button" className={styles.option} onClick={() => onChoose(option)}>
          <span><b>{option.symbol}</b><small>{option.name}</small></span>
          <em>Yes, use this</em>
        </button>
      ))}
    </>
  );
}

function LookupNote({ status, onRetry }: { status: TickerLookup['status']; onRetry(): void }) {
  switch (status) {
    case 'not-needed':
      return null;
    case 'looking':
      return <Note>Looking up the rest with Finnhub, a few seconds each. It’s sent only the company names.</Note>;
    case 'done':
      return <Note>The rest were looked up with Finnhub, which was sent only the company names.</Note>;
    case 'no-key':
      return <div className={styles.message}><Message tone="plain">With a free Finnhub key, the app can look up the ones it doesn’t know. Without one, find them by hand below. Keys go in Settings, Price keys.</Message></div>;
    case 'offline':
      return <div className={styles.message}><Message tone="plain">You’re offline, so names can’t be looked up. That starts when you’re back online, or type the tickers below.</Message></div>;
    case 'failed':
      return (
        <div className={styles.message}>
          <Message tone="warning">The lookup isn’t answering. Find the rest by hand below, or try again.</Message>
          <Button look="link" onClick={onRetry}>Try again</Button>
        </div>
      );
  }
}
