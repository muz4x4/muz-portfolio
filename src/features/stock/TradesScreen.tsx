import { useState, type ReactNode } from 'react';
import { buildPosition, dividendsOf, inTradeOrder, isLeftOver, recordOf, splitsOf, tradesOf, type Instrument, type IsoDate, type Movement, type StockSplit, type Trade } from '../../domain';
import {
  Actions, Amounts, Button, Card, formatDate, formatMoney, formatMove, formatPercent, formatUnits, Icon, MASK, Message, Move, moveColour, Note, ScreenHeader, SectionTitle,
} from '../../ui';
import type { TransactionKind } from '../../storage';
import { describeSplit } from '../describeSplit';
import { useApp, usePortfolio, useQuote, useStore, useWorkspace } from '../hooks';
import { go, goBack } from '../router';
import { showPrice } from '../showPrice';
import { tradePrice } from '../tradePrice';
import { PositionFacts, SoldFacts } from './StockScreen';
import chartStyles from '../charts/charts.module.css';
import styles from './stock.module.css';

/** The switches above the list. Splits have none, because they explain the units in all the rest. */
const SWITCHES: { kind: TransactionKind; text: string }[] = [{ kind: 'buy', text: 'Buys' }, { kind: 'sell', text: 'Sells' }, { kind: 'dividend', text: 'Dividends' }];
const SIDE_NAMES = { buy: 'Buy', sell: 'Sell', opening: 'Held' };

/** Every trade in one stock, newest first, with the profit or loss on each, and its dividends among them. */
export function TradesScreen({ instrument }: { instrument: Instrument }) {
  const portfolio = usePortfolio();
  const { market } = useWorkspace();
  const app = useApp();
  const isHidden = useStore(app.areAmountsHidden);
  const hidden = useStore(app.hiddenTransactions);
  const quote = useQuote(instrument.id);
  const rate = market.view.rateOf(instrument.currency);
  const priceNow = quote && rate !== null ? quote.price * rate : null;

  const trades = inTradeOrder(tradesOf(portfolio, instrument.id));
  const asMade = new Map(portfolio.trades.map((trade) => [trade.id, trade]));
  const splits = splitsOf(portfolio.splits, instrument.id);
  const own = portfolio.trades.filter(({ instrumentId }) => instrumentId === instrument.id);
  const splitRow = (split: StockSplit) => <SplitRow key={split.id} split={split} isRecorded={recordOf(split, own, splits) !== null} />;
  const position = buildPosition(trades);
  const typed = trades.filter(({ source }) => source === 'typed');
  const [chosen, setChosen] = useState<readonly string[] | null>(null);
  const choose = (id: string) => setChosen((ids) => (ids?.includes(id) ? ids.filter((other) => other !== id) : [...(ids ?? []), id]));
  const dividends = dividendsOf(portfolio, instrument.id);
  const dividendTotal = dividends.reduce((total, { amount }) => total + amount, 0);
  // Oldest first. A split counts from the start of its day, so it comes before that day's trades.
  const rows: { date: IsoDate; kind?: TransactionKind; row: ReactNode }[] = [
    ...splits.map((split) => ({ date: split.date, row: splitRow(split) })),
    ...trades.flatMap((trade, index) => (isLeftOver(trade) ? [] : [{
      date: trade.date,
      kind: trade.side === 'sell' ? 'sell' as const : 'buy' as const,
      row: <TradeRow
        key={trade.id} trade={trade} asMade={asMade.get(trade.id) ?? trade} instrument={instrument} priceNow={priceNow} isHidden={isHidden}
        isChosen={chosen?.includes(trade.id)} onChoose={chosen === null ? undefined : () => choose(trade.id)}
        unitsLeft={position.unitsLeft.get(trade.id) ?? 0} averageBefore={buildPosition(trades.slice(0, index)).averageHome}
      />,
    }])),
    ...dividends.map((dividend) => ({ date: dividend.date, kind: 'dividend' as const, row: <DividendRow key={dividend.id} dividend={dividend} isHidden={isHidden} isDisabled={chosen !== null} /> })),
  ].sort((a, b) => a.date.localeCompare(b.date));
  // Choosing what to delete shows everything, so nothing chosen can be out of sight.
  const shown = chosen === null ? rows.filter(({ kind }) => !kind || !hidden.includes(kind)) : rows;
  const heldProfit = priceNow === null ? null : position.units * priceNow - position.costHome;

  return (
    <>
      <ScreenHeader
        title={`${instrument.symbol} transactions`} onBack={goBack}
        subtitle={`${instrument.name}${!quote ? '' : `, now ${showPrice(instrument, quote.price)}`}`}
      />
      {position.units > 0 ? <PositionFacts instrument={instrument} /> : <SoldFacts id={instrument.id} />}
      <SectionTitle title="Transactions" note="Newest first" />
      {chosen === null && (
        <div className={styles.switches}><div className={chartStyles.options} role="group" aria-label="Shown in this list">
          {SWITCHES.map(({ kind, text }) => <button key={kind} type="button" aria-pressed={!hidden.includes(kind)} onClick={() => app.toggleTransactions(kind)}>{text}</button>)}
        </div></div>
      )}
      {shown.map(({ row }) => row).reverse()}
      {shown.length === 0 && <Note>Nothing to show. Turn on more of the buttons above.</Note>}
      {typed.length > 1 && (chosen === null
        ? <Actions><Button look="link" onClick={() => setChosen([])}>Select several to delete</Button></Actions>
        : <DeleteChosen ids={chosen} hasBrokerTrades={typed.length < trades.length} onDone={() => setChosen(null)} />)}
      {chosen === null && instrument.kind === 'stock' && <Actions><Button look="link" onClick={() => go({ screen: 'add-split', id: instrument.id })}>Add a share split</Button></Actions>}
      <div style={{ height: 16 }} />
      <Card>
        <dl className={styles.profits} style={{ margin: 0 }}>
          <dt>Profit on units still held</dt>
          <dd><Move direction={moveColour(heldProfit)}>{heldProfit === null ? '–' : formatMove(heldProfit, { isHidden })}</Move></dd>
          <dt>Profit on sales</dt>
          <dd><Move direction={moveColour(position.salesProfit)}>{formatMove(position.salesProfit, { isHidden })}</Move></dd>
          {dividends.length > 0 && <><dt>Dividends</dt><dd><Move direction={moveColour(dividendTotal)}>{formatMove(dividendTotal, { isHidden })}</Move></dd></>}
        </dl>
      </Card>
      <Note>A sale takes the same share from each earlier buy, so the buys add up to the profit still held. Tap a transaction to see all of it.</Note>
    </>
  );
}

/** Only trades the user typed. One from a broker's file is changed on its own screen, so a slip of the finger can't. */
function DeleteChosen({ ids, hasBrokerTrades, onDone }: { ids: readonly string[]; hasBrokerTrades: boolean; onDone(): void }) {
  const { portfolio: store } = useWorkspace();
  const [isAsking, setIsAsking] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const what = `${ids.length} ${ids.length === 1 ? 'trade' : 'trades'}`;

  async function remove(): Promise<void> {
    const refused = await store.deleteTrades(ids);
    setIsAsking(false);
    setProblem(refused);
    if (!refused) onDone();
  }

  return (
    <>
      {hasBrokerTrades && <Note>Only trades you typed can be selected.</Note>}
      {problem && <div style={{ padding: '0 12px' }}><Message tone="problem">{problem} Nothing was deleted.</Message></div>}
      <Actions>
        {isAsking && ids.length > 0 ? (
          <>
            <Message tone="warning">Your units, average price and gains are worked out again without {ids.length === 1 ? 'it' : 'them'}. You can bring {ids.length === 1 ? 'it' : 'them'} back in Settings, Changes, until you close the app.</Message>
            <Button look="danger" onClick={() => void remove()}>Yes, delete {what}</Button>
          </>
        ) : <Button look="raised" disabled={ids.length === 0} onClick={() => setIsAsking(true)}>{ids.length === 0 ? 'Tap the trades to delete' : `Delete ${what}`}</Button>}
        <Button look="link" onClick={onDone}>Cancel</Button>
      </Actions>
    </>
  );
}

function SplitRow({ split, isRecorded }: { split: StockSplit; /** Whether the broker's sale and new buy for it are counted here. */ isRecorded: boolean }) {
  return (
    <button type="button" className={styles.trade} onClick={() => go({ screen: 'split', id: split.id })}>
      <span><span className={styles.side} data-side="split">Split</span><b>{describeSplit(split)}</b></span>
      <span><span className={styles.muted}>{formatDate(split.date)}{isRecorded && ', with your broker’s sale and new buy'}</span></span>
    </button>
  );
}

function DividendRow({ dividend, isHidden, isDisabled }: { dividend: Movement; isHidden: boolean; isDisabled: boolean }) {
  return (
    <button type="button" className={styles.trade} disabled={isDisabled} onClick={() => go({ screen: 'edit-movement', id: dividend.id })}>
      <span>
        <span className={styles.side} data-side="dividend">Dividend</span>
        <b>{formatDate(dividend.date)}</b>
        <strong>{formatMove(dividend.amount, { decimals: 2, isHidden })}</strong>
      </span>
    </button>
  );
}

function TradeRow({ trade, asMade, instrument, priceNow, unitsLeft, averageBefore, isHidden, isChosen = false, onChoose }:
  { /** In today's units, for the sums. */ trade: Trade; /** As the user or the broker recorded it. */ asMade: Trade; /** Set while several are being selected. */ onChoose?: (() => void) | undefined; isChosen?: boolean | undefined; instrument: Instrument; priceNow: number | null; unitsLeft: number; averageBefore: number | null; isHidden: boolean }) {
  const each = trade.totalHome / trade.units;
  const isSale = trade.side === 'sell';
  // A sale is measured against the average cost just before it, and a buy against the price now.
  const cost = isSale ? averageBefore : each;
  const worth = isSale ? each : priceNow;
  const units = isSale ? trade.units : unitsLeft;
  const profit = cost === null || worth === null ? null : units * (worth - cost);
  const nowText = trade.units === asMade.units ? '' : `, ${formatUnits(Number(trade.units.toFixed(4)))} since the split`;
  const leftText = !isSale && unitsLeft < trade.units - 1e-9 ? `, ${formatUnits(Number(unitsLeft.toFixed(4)))} left` : '';

  return (
    <button
      type="button" className={styles.trade} aria-pressed={onChoose && isChosen} disabled={onChoose && trade.source === 'file'}
      onClick={onChoose ?? (() => go({ screen: 'edit-trade', id: trade.id }))}
    >
      <span>
        {onChoose && trade.source !== 'file' && <i className={styles.choice}>{isChosen && <Icon name="tick" size={16} weight={3} />}</i>}
        <span className={styles.side} data-side={trade.side}>{SIDE_NAMES[trade.side]}</span>
        <b><Amounts>{isHidden ? MASK : `${formatUnits(asMade.units)} at ${tradePrice(asMade, instrument)}`}</Amounts></b>
        <strong>{formatMoney(trade.totalHome, { isHidden })}</strong>
      </span>
      <span>
        <span className={styles.muted}>{trade.side === 'opening' ? 'Entered ' : ''}{formatDate(trade.date)}{isHidden ? '' : nowText + leftText}</span>
        {profit !== null && cost !== null && worth !== null && units > 0 && (
          <Move direction={moveColour(profit)}>
            <strong style={{ fontSize: 14 }}>{formatMove(profit, { isHidden })} ({formatPercent(cost > 0 ? (worth / cost - 1) * 100 : null)})</strong>
          </Move>
        )}
      </span>
    </button>
  );
}
