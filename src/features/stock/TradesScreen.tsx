import { buildPosition, inTradeOrder, type Instrument, type Trade } from '../../domain';
import {
  Amounts, Card, formatDate, formatMoney, formatMove, formatPercent, formatUnits, MASK, Move, moveColour, Note, ScreenHeader, SectionTitle,
} from '../../ui';
import { useApp, usePortfolio, useQuote, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { showPrice } from '../showPrice';
import { tradePrice } from '../tradePrice';
import { PositionFacts, SoldFacts } from './StockScreen';
import styles from './stock.module.css';

const SIDE_NAMES = { buy: 'Buy', sell: 'Sell', opening: 'Held' };

/** Every trade in one stock, newest first, with the profit or loss on each. */
export function TradesScreen({ instrument }: { instrument: Instrument }) {
  const portfolio = usePortfolio();
  const { market } = useWorkspace();
  const isHidden = useStore(useApp().areAmountsHidden);
  const quote = useQuote(instrument.id);
  const rate = market.view.rateOf(instrument.currency);
  const priceNow = quote && rate !== null ? quote.price * rate : null;

  const trades = inTradeOrder(portfolio.trades.filter((trade) => trade.instrumentId === instrument.id));
  const position = buildPosition(trades);
  const heldProfit = priceNow === null ? null : position.units * priceNow - position.costHome;

  return (
    <>
      <ScreenHeader
        title={`${instrument.symbol} buys and sells`} onBack={goBack}
        subtitle={`${instrument.name}${!quote ? '' : `, now ${showPrice(instrument, quote.price)}`}`}
      />
      {position.units > 0 ? <PositionFacts instrument={instrument} /> : <SoldFacts id={instrument.id} />}
      <SectionTitle title="Transactions" note="Newest first" />
      {trades.map((trade, index) => (
        <TradeRow
          key={trade.id} trade={trade} instrument={instrument} priceNow={priceNow} isHidden={isHidden}
          unitsLeft={position.unitsLeft.get(trade.id) ?? 0} averageBefore={buildPosition(trades.slice(0, index)).averageHome}
        />
      )).reverse()}
      <div style={{ height: 16 }} />
      <Card>
        <dl className={styles.profits} style={{ margin: 0 }}>
          <dt>Profit on units still held</dt>
          <dd><Move direction={moveColour(heldProfit)}>{heldProfit === null ? '–' : formatMove(heldProfit, { isHidden })}</Move></dd>
          <dt>Profit on sales</dt>
          <dd><Move direction={moveColour(position.salesProfit)}>{formatMove(position.salesProfit, { isHidden })}</Move></dd>
        </dl>
      </Card>
      <Note>A sale takes the same share from each earlier buy, so the buys add up to the profit still held. Tap a transaction to see all of it.</Note>
    </>
  );
}

function TradeRow({ trade, instrument, priceNow, unitsLeft, averageBefore, isHidden }:
  { trade: Trade; instrument: Instrument; priceNow: number | null; unitsLeft: number; averageBefore: number | null; isHidden: boolean }) {
  const each = trade.totalHome / trade.units;
  const isSale = trade.side === 'sell';
  // A sale is measured against the average cost just before it, and a buy against the price now.
  const cost = isSale ? averageBefore : each;
  const worth = isSale ? each : priceNow;
  const units = isSale ? trade.units : unitsLeft;
  const profit = cost === null || worth === null ? null : units * (worth - cost);
  const leftText = !isSale && unitsLeft < trade.units - 1e-9 ? `, ${formatUnits(Number(unitsLeft.toFixed(4)))} left` : '';

  return (
    <button type="button" className={styles.trade} onClick={() => go({ screen: 'edit-trade', id: trade.id })}>
      <span>
        <span className={styles.side} data-side={trade.side}>{SIDE_NAMES[trade.side]}</span>
        <b><Amounts>{isHidden ? MASK : `${formatUnits(trade.units)} at ${tradePrice(trade, instrument)}`}</Amounts></b>
        <strong>{formatMoney(trade.totalHome, { isHidden })}</strong>
      </span>
      <span>
        <span className={styles.muted}>{trade.side === 'opening' ? 'Entered ' : ''}{formatDate(trade.date)}{isHidden ? '' : leftText}</span>
        {profit !== null && cost !== null && worth !== null && units > 0 && (
          <Move direction={moveColour(profit)}>
            <strong style={{ fontSize: 14 }}>{formatMove(profit, { isHidden })} ({formatPercent(cost > 0 ? (worth / cost - 1) * 100 : null)})</strong>
          </Move>
        )}
      </span>
    </button>
  );
}
