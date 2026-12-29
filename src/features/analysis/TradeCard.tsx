import type { Instrument, TradeDay, TradeDetail } from '../../domain';
import { Amounts, formatDate, formatMoney, formatMove, formatPercent, formatUnits, IconButton, MASK, Move, moveColour } from '../../ui';
import { useApp, usePortfolio, useStore } from '../hooks';
import { tradePrice } from '../tradePrice';
import styles from './analysis.module.css';

const SIDE_NAMES = { buy: 'Bought', sell: 'Sold', opening: 'Already held' };

/** Every trade of one day on the chart, with buttons to step to the trades either side. */
export function TradeCard({ day, instrument, onClose, onEarlier, onLater }:
  { day: TradeDay; instrument: Instrument; onClose(): void; onEarlier: (() => void) | undefined; onLater: (() => void) | undefined }) {
  return (
    <section className={styles.tradeCard} aria-label="Buys and sells on this day">
      <div className={styles.tradeSteps}>
        <IconButton icon="back" label="Earlier trade" isFilled disabled={!onEarlier} onClick={onEarlier} />
        <IconButton icon="next" label="Later trade" isFilled disabled={!onLater} onClick={onLater} />
        <span />
        <IconButton icon="close" label="Close the trade" isFilled onClick={onClose} />
      </div>
      <div className={styles.trades}>
        {day.trades.map((detail) => <TradeFacts key={detail.trade.id} detail={detail} instrument={instrument} />)}
      </div>
    </section>
  );
}

function TradeFacts({ detail: { trade, unitsAfter, profit, profitPercent }, instrument }: { detail: TradeDetail; instrument: Instrument }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  const { side, date, units, totalHome } = trade;
  const asMade = usePortfolio().trades.find(({ id }) => id === trade.id) ?? trade;
  return (
    <div className={styles.trade}>
      <h2><span className={styles.side} data-side={side}>{SIDE_NAMES[side]}</span> {formatDate(date)}</h2>
      <dl>
        <div><dt>Units</dt><dd>{isHidden ? MASK : formatUnits(Number(units.toFixed(8)))}</dd></div>
        <div><dt>Price each</dt><dd><Amounts>{isHidden ? MASK : tradePrice(trade, instrument)}</Amounts></dd></div>
        {asMade.units !== units && <div><dt>Before the split</dt><dd><Amounts>{isHidden ? MASK : `${formatUnits(asMade.units)} at ${tradePrice(asMade, instrument)}`}</Amounts></dd></div>}
        <div><dt>Total</dt><dd>{formatMoney(totalHome, { isHidden })}</dd></div>
        <div><dt>Units held after</dt><dd>{isHidden ? MASK : formatUnits(Number(unitsAfter.toFixed(8)))}</dd></div>
        {profit !== null && (
          <div>
            <dt>{profit < 0 ? 'Loss' : 'Profit'} on this sale</dt>
            <dd><Move direction={moveColour(profit)}>{formatMove(profit, { isHidden })} ({formatPercent(profitPercent)})</Move></dd>
          </div>
        )}
      </dl>
    </div>
  );
}
