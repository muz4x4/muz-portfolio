import { useState, type FormEvent } from 'react';
import type { Instrument } from '../../domain';
import { Amounts, Icon } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { useQuote, useStore, useWorkspace } from '../hooks';
import { showPrice } from '../showPrice';
import styles from './analysis.module.css';

/** Where a new line goes when no price is typed: near enough to see, clear of the price itself. */
const ABOVE = 1.02;

/** Adds and lists price alerts. They can also be dragged and removed on the chart. */
export function AlertEditor({ instrument }: { instrument: Instrument }) {
  const { alerts } = useWorkspace();
  const list = useStore(alerts.list).filter(({ instrumentId }) => instrumentId === instrument.id);
  const [typed, setTyped] = useState('');
  const [isWrong, setIsWrong] = useState(false);
  const now = useQuote(instrument.id)?.price;

  function add(event: FormEvent) {
    event.preventDefault();
    const text = typed.replace(/[\s,$a-z]/gi, '');
    const price = text === '' && now !== undefined ? now * ABOVE : Number(text);
    if (!Number.isFinite(price) || price <= 0) return setIsWrong(true);
    alerts.add(instrument, price);
    setTyped('');
    setIsWrong(false);
  }

  return (
    <div className={styles.alertEditor}>
      <form onSubmit={add}>
        <input
          type="text" inputMode="decimal" autoComplete="off" aria-label="Alert price" aria-invalid={isWrong}
          placeholder={instrument.kind === 'currency' ? 'Alert at' : `Alert at ${currencySymbol(instrument.currency)}`} value={typed} onChange={(event) => setTyped(event.target.value)}
        />
        <button type="submit"><Icon name="bell" size={18} /> Add alert</button>
      </form>
      {isWrong && <p className={styles.problem} role="alert">Type a price, such as 25.50.</p>}
      {list.map(({ id, price }) => (
        <div key={id} className={styles.alertRow}>
          <span><Amounts>{showPrice(instrument, price)}</Amounts></span>
          <button type="button" aria-label={`Remove the alert at ${showPrice(instrument, price)}`} onClick={() => alerts.remove(id)}>Remove</button>
        </div>
      ))}
      <p className={styles.note}>
        Leave it blank to put one just above the price, then drag it on the chart. <strong>Alerts only work while this app is open on your screen.</strong> It
        can’t send a notification when it’s closed.
      </p>
    </div>
  );
}
