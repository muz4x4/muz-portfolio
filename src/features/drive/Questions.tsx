import { useState } from 'react';
import { clashKey, type Clash, type Instrument, type Movement, type StockSplit, type Trade, type Valuation } from '../../domain';
import { Button, formatDate, formatDateTime, formatMoney, formatMove, formatUnits, MASK, Message, SectionTitle } from '../../ui';
import { useApp, usePortfolio, useStore, useWorkspace } from '../hooks';
import { describeSplit } from '../describeSplit';
import { KIND_NAMES } from '../money/movementText';
import styles from './drive.module.css';

/** What only the user can settle, because two devices changed the same thing before they met. */
export function Questions() {
  const { portfolio: store } = useWorkspace();
  const { sync } = useStore(store);
  const describe = useDescriptions();
  const [problem, setProblem] = useState<string | null>(null);
  if (sync.clashes.length + sync.setAside.length === 0) return null;

  const settle = (change: Promise<string | null>) => void change.then(setProblem);

  return (
    <>
      <SectionTitle title="Please check" note={`${sync.clashes.length + sync.setAside.length}`} />
      {problem && <Message tone="problem">{problem}</Message>}
      {sync.clashes.map((clash) => (
        <section key={clashKey(clash)} className={styles.question}>
          <h3>{{ trade: 'Which trade is right?', movement: 'Which payment is right?', split: 'Which share split is right?', asset: 'Which asset is right?', valuation: 'Which valuation is right?', cash: 'Which cash balance is right?' }[clash.kind]}</h3>
          <p>You changed this on two devices before they synced. The later one is in use.</p>
          <div className={styles.versions}>
            <Button look="light" onClick={() => settle(store.answerClash(clash, 'kept'))}>Keep: {describe.kept(clash)}</Button>
            <Button look="raised" onClick={() => settle(store.answerClash(clash, 'other'))}>Use: {describe.other(clash)}</Button>
          </div>
        </section>
      ))}
      {sync.setAside.map(({ trade, instrument }) => (
        <section key={trade.id} className={styles.question}>
          <h3>This sale doesn’t fit</h3>
          <p>{describe.trade(trade, instrument)}. With the sales from your other device, it’s more than you held, so it isn’t counted. If a buy is missing, add it and this sale comes back by itself.</p>
          <Button look="raised" onClick={() => settle(store.dropSetAside(trade.id))}>Delete this sale</Button>
        </section>
      ))}
    </>
  );
}

function useDescriptions() {
  const { trades, movements, splits, assets, valuations, cashEntries, instruments } = usePortfolio();
  const isHidden = useStore(useApp().areAmountsHidden);

  const trade = ({ side, units, totalHome, date }: Trade, instrument: Instrument | undefined) =>
    `${{ buy: 'Bought', sell: 'Sold', opening: 'Held' }[side]} ${isHidden ? MASK : formatUnits(units)} ${instrument?.symbol ?? ''}, ${formatMoney(totalHome, { decimals: 2, isHidden })}, ${formatDate(date)}`;
  const movement = ({ kind, amount, date }: Movement) => `${KIND_NAMES[kind]} ${formatMove(amount, { decimals: 2, isHidden })}, ${formatDate(date)}`;
  const split = (item: StockSplit) => `${describeSplit(item)} ${instruments[item.instrumentId]?.symbol ?? ''}, ${formatDate(item.date)}`;
  const valuation = ({ assetId, value, date, comment }: Valuation) => `${assets.find(({ id }) => id === assetId)?.name ?? ''} ${formatMoney(value, { isHidden })}, ${formatDate(date)}${comment ? `, ${comment}` : ''}`;
  const balance = (id: string) => {
    const entry = cashEntries.find((each) => each.id === id);
    return entry ? `${formatMoney(entry.balance, { decimals: 2, isHidden })}, set ${formatDateTime(entry.enteredAt)}` : '';
  };

  return {
    trade,
    kept(clash: Clash): string {
      if (clash.kind === 'cash') return balance(clash.keptId);
      if (clash.kind === 'movement') {
        const kept = movements.find(({ id }) => id === clash.recordId);
        return kept ? movement(kept) : 'Deleted';
      }
      if (clash.kind === 'split') {
        const kept = splits.find(({ id }) => id === clash.recordId);
        return kept ? split(kept) : 'Deleted';
      }
      if (clash.kind === 'asset') return assets.find(({ id }) => id === clash.recordId)?.name ?? 'Deleted';
      if (clash.kind === 'valuation') {
        const kept = valuations.find(({ id }) => id === clash.recordId);
        return kept ? valuation(kept) : 'Deleted';
      }
      const kept = trades.find(({ id }) => id === clash.recordId);
      return kept ? trade(kept, instruments[kept.instrumentId]) : 'Deleted';
    },
    other(clash: Clash): string {
      if (clash.kind === 'cash') return balance(clash.otherId);
      if (clash.other === null) return 'Delete it';
      if (clash.kind === 'split') return split(clash.other);
      if (clash.kind === 'asset') return clash.other.name;
      if (clash.kind === 'valuation') return valuation(clash.other);
      return clash.kind === 'trade' ? trade(clash.other.trade, clash.other.instrument) : movement(clash.other);
    },
  };
}
