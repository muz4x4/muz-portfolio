import { useState } from 'react';
import type { Instrument } from '../../domain';
import type { StockName } from '../../services';
import { Actions, Button, Note, Row, SectionTitle } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { InstrumentPicker } from '../InstrumentPicker';
import styles from './load.module.css';

interface CheckTickersProps {
  names: StockName[];
  stocks: Record<string, Instrument>;
  onChange(stocks: Record<string, Instrument>): void;
  onDone(): void;
  onCancel(): void;
}

/** A broker's files name each company but not its ticker, so the user confirms each one, once. */
export function CheckTickers({ names, stocks, onChange, onDone, onCancel }: CheckTickersProps) {
  const [changing, setChanging] = useState<string | null>(null);
  const missing = names.filter(({ name }) => !stocks[name]).length;
  const isHeld = ({ unitsLeft }: StockName) => unitsLeft > 1e-9;

  const show = (list: StockName[]) => list.map(({ name }) => {
    const chosen = stocks[name];
    if (chosen && changing !== name) {
      return (
        <Row
          key={name} title={chosen.symbol} detail={`${name}${chosen.currency === 'USD' ? '' : `, priced in ${currencySymbol(chosen.currency)}`}`}
          end={<Button look="link" style={{ width: 'auto' }} aria-label={`Change ${chosen.symbol}, ${name}`} onClick={() => setChanging(name)}>Change</Button>}
        />
      );
    }
    return (
      <div key={name} className={styles.pick}>
        <h3>{name}</h3>
        <InstrumentPicker
          label="Which stock is this?" allowRates={false}
          onPick={(instrument) => {
            onChange({ ...stocks, [name]: instrument.name === instrument.symbol ? { ...instrument, name } : instrument });
            setChanging(null);
          }}
        />
        {chosen && <Button look="link" onClick={() => setChanging(null)}>Keep {chosen.symbol}</Button>}
      </div>
    );
  });

  return (
    <>
      <SectionTitle title="Check the tickers" note={missing > 0 ? `${missing} to find` : `${names.length} found`} />
      <Note>Your files give names, not tickers. These are the app’s best guesses, and it remembers your answers. Two names can be the same stock.</Note>
      {show(names.filter(isHeld))}
      {names.some((stock) => !isHeld(stock)) && (
        <>
          <SectionTitle title="Sold, or renamed since" note="Less important" />
          {show(names.filter((stock) => !isHeld(stock)))}
        </>
      )}
      <Actions>
        <Button disabled={missing > 0 || changing !== null} onClick={onDone}>These are right</Button>
        <Button look="link" onClick={onCancel}>Cancel</Button>
      </Actions>
    </>
  );
}
