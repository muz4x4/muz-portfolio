import { listStockChanges, type InboxItem } from '../../services';
import { formatDate, formatMoney, formatMove, formatPrice, formatUnits, MASK, Note, Row } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { useApp, usePortfolio, useStore } from '../hooks';
import { tickerLabel } from '../tickerLabel';

interface Props {
  statement: InboxItem['statement'];
  /** What it added, where that is known. The rest was here before it. */
  newIds?: readonly string[];
}

/** Units and average cost before and after, for each stock it traded. */
export function StockChanges({ statement, newIds }: Props) {
  const { areAmountsHidden } = useApp();
  const portfolio = usePortfolio();
  const isHidden = useStore(areAmountsHidden);
  const units = (count: number) => (isHidden ? MASK : formatUnits(count));
  const average = (cost: number | null) => (cost === null ? 'none' : isHidden ? MASK : formatPrice(cost));

  return listStockChanges(portfolio, statement, newIds).map(({ instrument, unitsBefore, unitsAfter, averageBefore, averageAfter, salesProfit }) => (
    <Row
      key={instrument.id} title={`${tickerLabel(instrument)}: ${units(unitsBefore)} → ${units(unitsAfter)} units`}
      detail={salesProfit === null ? `Average cost: ${average(averageBefore)} → ${average(averageAfter)}` : 'Profit or loss on what was sold'}
      end={salesProfit !== null && <strong>{formatMove(salesProfit, { decimals: 2, isHidden })}</strong>}
    />
  ));
}

/** Each trade and cash line, as the broker gave it. */
export function StatementLines({ statement: { trades, movements }, newIds }: Props) {
  const { areAmountsHidden } = useApp();
  const isHidden = useStore(areAmountsHidden);
  const wasHere = (id: string) => (newIds && !newIds.includes(id) ? '. You already had this' : '');
  return (
    <>
      {trades.map(({ id, stock, side, units, priceEach, currency, totalHome, date }) => (
        <Row
          key={id} title={`${side === 'sell' ? 'Sold' : 'Bought'} ${isHidden ? MASK : formatUnits(units)} ${stock}`}
          detail={`${formatDate(date)}, at ${formatPrice(priceEach, currencySymbol(currency))}${wasHere(id)}`} end={<strong>{formatMoney(totalHome ?? 0, { decimals: 2, isHidden })}</strong>}
        />
      ))}
      {movements.map(({ id, note, date, amount }) => <Row key={id} title={note} detail={`${formatDate(date)}${wasHere(id)}`} end={<strong>{formatMove(amount, { decimals: 2, isHidden })}</strong>} />)}
      {trades.length + movements.length === 0 && <Note>No trades or payments on it.</Note>}
    </>
  );
}
