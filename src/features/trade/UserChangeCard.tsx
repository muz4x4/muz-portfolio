import type { Instrument, Trade, UserChange } from '../../domain';
import { Amounts, Button, Card, formatDate, formatMoney, formatPrice, formatUnits, MASK } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { useApp, useStore } from '../hooks';
import { tradePrice } from '../tradePrice';
import styles from './trade.module.css';

const SIDES = { buy: 'Buy', sell: 'Sell', opening: 'Held' };

/** The broker's figures beside the user's, only where they differ, and the way back. */
export function UserChangeCard({ change: { instrument, broker, yours }, isNamed, onPutBack }: { change: UserChange; isNamed?: boolean; onPutBack(): void }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const units = isHidden ? MASK : formatUnits(broker.units);
  return (
    <Card>
      {isNamed && <h2 style={{ fontSize: 19, marginBottom: 6 }}>{instrument.symbol}, {formatDate(broker.date)}</h2>}
      {yours
        ? <Comparison instrument={instrument} broker={broker} yours={yours} isHidden={isHidden} />
        : <p style={{ marginBottom: 12 }}><strong style={{ color: 'var(--mark)' }}>You deleted this.</strong> {SIDES[broker.side]} {units} at <Amounts>{tradePrice(broker, instrument)}</Amounts>, {formatMoney(broker.totalHome, { decimals: 2, isHidden })} in all.</p>}
      <Button look="raised" onClick={onPutBack}>Put back the broker’s</Button>
    </Card>
  );
}

function Comparison({ instrument, broker, yours, isHidden }: { instrument: Instrument; broker: Trade; yours: Trade; isHidden: boolean }) {
  const own = describe(yours, instrument, isHidden);
  // Whether they differ comes from the figures themselves, which may round to the same words.
  const rows = describe(broker, instrument, isHidden).map((row, index) => ({ ...row, mine: own[index]?.text })).filter(({ field }) => broker[field] !== yours[field]);
  return (
    <table className={styles.compare}>
      <thead><tr><th /><th>Broker</th><th>Yours</th></tr></thead>
      <tbody>{rows.map(({ name, text, mine }) => <tr key={name}><th>{name}</th><td><Amounts>{text}</Amounts></td><td><Amounts>{mine}</Amounts></td></tr>)}</tbody>
    </table>
  );
}

function describe({ side, units, priceEach, totalHome, date, reference }: Trade, { currency }: Instrument, isHidden: boolean) {
  return [
    { field: 'side', name: 'Kind', text: SIDES[side] },
    { field: 'units', name: 'Units', text: isHidden ? MASK : formatUnits(units) },
    { field: 'priceEach', name: 'Price', text: priceEach === null ? 'Not given' : formatPrice(priceEach, currencySymbol(currency)) },
    { field: 'totalHome', name: 'Total', text: formatMoney(totalHome, { decimals: 2, isHidden }) },
    { field: 'date', name: 'Date', text: formatDate(date) },
    { field: 'reference', name: 'Reference', text: reference ?? 'None' },
  ] as const;
}
