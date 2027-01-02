import {
  averagePaidIn, brokerCheck, buildPosition, dividendsByStock, gainPercent, heldGain, HOME_CURRENCY, isIndicator, isStockInHome, listSold, nameOf, positionOf, pricedFrom, removeFromWatchlist, sessionAt, tradesOf,
  valueInstrument, withDividend, type Instrument, type Quote,
} from '../../domain';
import {
  Actions, Amounts, Button, Card, formatDate, formatMoney, formatMove, formatPercent, formatPrice, formatUnits, Icon, IconButton, MASK, Move, moveColour, ScreenHeader,
} from '../../ui';
import { currencyName, currencySymbol } from '../currencySymbol';
import { describePeriod, useDayName } from '../describeDay';
import { PROBLEM_WORDS } from '../indicators/problemWords';
import { useApp, useIndicatorProblem, useMarketVersion, useNow, usePortfolio, useQuote, useStore, useSummary, useToday, useWorkspace } from '../hooks';
import { StockInsightsButton } from '../insights/StockInsights';
import { RangePicker } from '../RangePicker';
import { goBack, go, goInstead } from '../router';
import { showPrice, showPriceMove } from '../showPrice';
import { describeCoin } from '../tickerLabel';
import { StockChart } from './StockChart';
import styles from './stock.module.css';
import { useChart } from './useChart';

/** One stock, coin or exchange rate: live price, chart, and what the user holds. */
export function StockScreen({ instrument, isBeside }: { instrument: Instrument; isBeside: boolean }) {
  const range = useStore(useApp().range);
  const { portfolio: store } = useWorkspace();
  const portfolio = usePortfolio();
  const quote = useQuote(instrument.id);
  const state = useChart(instrument, range);
  const { id, kind, currency } = instrument;

  const position = positionOf(portfolio, id);
  const isWatched = portfolio.watchlist.includes(id);
  const isLevel = isIndicator(instrument);
  const problem = useIndicatorProblem(id);
  const isInHome = isStockInHome(instrument);
  const source = portfolio.instruments[pricedFrom(instrument).id];
  const hasTrades = portfolio.trades.some((trade) => trade.instrumentId === id);
  const { change, changeBase, since } = state.chart;
  const day = useDayName(instrument, quote);
  const period = range === '1D' ? day : describePeriod(range, since);

  return (
    <div className={styles.page}>
      <ScreenHeader title={kind === 'stock' && !isLevel ? instrument.symbol : nameOf(instrument)} subtitle={isLevel ? instrument.symbol : isInHome ? `${instrument.name}, in ${currencyName(currency)}` : kind === 'stock' ? instrument.name : kind === 'crypto' ? describeCoin(instrument) : 'Exchange rate'} onBack={isBeside ? undefined : goBack}>
        <Neighbours id={id} />
      </ScreenHeader>
      <div className={styles.top}>
        <div className={styles.priceLine}>
          <div className={styles.price}><Amounts>{quote ? showPrice(instrument, quote.price) : problem ? PROBLEM_WORDS[problem].short : 'No price yet'}</Amounts></div>
          <StockInsightsButton instrument={instrument} />
        </div>
        <div className={styles.change}>
          <Move direction={moveColour(change)}>
            {change !== null && changeBase !== null && (
              <>{showPriceMove(instrument, change)} ({formatPercent((change / changeBase) * 100)}) {period}</>
            )}
          </Move>
        </div>
        {kind === 'stock' && !isLevel && <div className={styles.extended}>{quote && <ExtendedPrice instrument={instrument} quote={quote} />}</div>}
        <StockChart instrument={instrument} range={range} state={state} />
      </div>
      <div className={styles.ranges}><RangePicker /></div>
      <div className={styles.fullScreen}>
        <button type="button" onClick={() => go({ screen: 'ticker', id })}><Icon name="expand" size={18} weight={2.5} /> Ticker display</button>
        <button type="button" onClick={() => go({ screen: 'analyse', id })}><Icon name="graph" size={18} weight={2.5} /> Analyse</button>
      </div>
      {position.units > 0 ? <PositionFacts instrument={instrument} /> : <SoldFacts id={id} />}
      <div className={styles.actions}><Actions>
        {hasTrades && <Button look="plain" onClick={() => go({ screen: 'trades', id })}>{kind === 'stock' ? 'My buys, sells and dividends' : 'My buys and sells'}</Button>}
        {isInHome && source && <Button look="plain" onClick={() => go({ screen: 'stock', id: source.id })}>Open {source.symbol} in {currencySymbol(source.currency)}</Button>}
        {(instrument.priceSource === 'typed' || !quote || quote.delivery === 'typed') && kind !== 'currency' && !isInHome && !isLevel && (
          <Button look="link" onClick={() => go({ screen: 'typed-price', id })}>Type a price myself</Button>
        )}
        {isWatched && (
          <Button look="danger" onClick={() => void store.edit((current) => removeFromWatchlist(current, id)).then((problem) => problem || hasTrades || goInstead({ screen: 'home' }))}>
            Remove from {isLevel ? 'indicators' : 'watchlist'}
          </Button>
        )}
      </Actions></div>
      {quote?.delivery === 'typed' && <p className={styles.typed}>You typed this price on {formatDate(new Date(quote.time).toISOString().slice(0, 10))}.</p>}
    </div>
  );
}

export function ExtendedPrice({ instrument, quote }: { instrument: Instrument; quote: Quote }) {
  const { extended } = quote;
  const now = useNow(60_000);
  if (!extended) return sessionAt(now) === 'regular' ? null : <div className={styles.own}>No trades outside the main session yet</div>;
  const name = { 'pre-market': 'Pre-market', 'after-hours': 'After hours', overnight: 'Overnight', closed: 'After hours', regular: 'Late' }[extended.session];
  return (
    <div className={styles.late}>
      <i aria-hidden="true" />
      <span>{name} <Amounts>{showPrice(instrument, extended.price)}</Amounts> ({formatPercent((extended.price / quote.price - 1) * 100)})</span>
    </div>
  );
}

/** Steps through the holdings, or the stocks no longer held, in the same order as Home. */
function Neighbours({ id }: { id: string }) {
  const holdings = useSummary('1D').holdings;
  const portfolio = usePortfolio();
  const isHeld = holdings.some(({ instrument }) => instrument.id === id);
  const ids = (isHeld ? holdings : listSold(portfolio)).map(({ instrument }) => instrument.id);
  const at = ids.indexOf(id);
  if (at < 0 || ids.length < 2) return null;
  const step = (by: number) => {
    const next = ids[(at + by + ids.length) % ids.length];
    if (next) goInstead({ screen: 'stock', id: next });
  };
  return (
    <>
      <IconButton icon="back" label="Previous stock" isFilled onClick={() => step(-1)} />
      <IconButton icon="next" label="Next stock" isFilled onClick={() => step(1)} />
    </>
  );
}

/** The user's own numbers: what they paid, hold and have made. */
export function PositionFacts({ instrument }: { instrument: Instrument }) {
  const portfolio = usePortfolio();
  const { market } = useWorkspace();
  const isHidden = useStore(useApp().areAmountsHidden);
  // Draws this again with each new price or exchange rate, which `market.view` then gives.
  useMarketVersion();
  const today = useToday();
  const trades = tradesOf(portfolio, instrument.id);
  const position = buildPosition(trades);
  const { units, averageHome, salesProfit } = position;
  const averagePaid = averagePaidIn(instrument.currency, position);
  const averageInHome = averageHome === null ? null : formatPrice(averageHome, currencySymbol(HOME_CURRENCY));
  // The same sum as this stock's row on Home with ALL chosen, so the two always agree.
  const holding = { instrument, ...valueInstrument(instrument, trades, market.view, 'ALL', today) };
  const { value, gain } = holding;
  const dividends = dividendsByStock(portfolio).get(instrument.id) ?? 0;
  const total = withDividend(gain, dividends);
  const held = heldGain(holding);
  const split = instrument.currency === HOME_CURRENCY ? null : brokerCheck([holding], market.view);
  const parts: ProfitPart[] = [
    { name: 'Still held', amount: held?.amount ?? null },
    // Left out without the price paid in the stock's own currency. The same split as IG check.
    ...(split && split.leftOut.length === 0 ? [{ name: 'Price', amount: split.profit, isWithin: true }, { name: 'Exchange rate and fees', amount: split.difference, isWithin: true }] : []),
    ...(trades.some(({ side }) => side === 'sell') ? [{ name: 'Sold', amount: salesProfit }] : []),
    ...(dividends === 0 ? [] : [{ name: 'Dividends', amount: dividends }]),
  ];
  return (
    <Card isBrand>
      <dl className={styles.facts} style={{ margin: 0 }}>
        <div>
          <dt>Average price paid</dt>
          <dd>{averagePaid === null ? (averageInHome ?? '–') : <Amounts>{showPrice(instrument, averagePaid)}</Amounts>}</dd>
          {averagePaid !== null && instrument.currency !== HOME_CURRENCY && <dt>{averageInHome}</dt>}
        </div>
        <div><dt>Total value</dt><dd>{value === null ? 'No price yet' : formatMoney(value, { isHidden })}</dd></div>
        <div><dt>Units held</dt><dd>{isHidden ? MASK : formatUnits(units)}</dd></div>
      </dl>
      <ProfitParts name="Total profit" amount={total?.amount ?? null} percent={total && gainPercent(total)} parts={parts} />
    </Card>
  );
}

interface ProfitPart {
  name: string;
  amount: number | null;
  /** Part of the line above it, not of the total. */
  isWithin?: boolean;
}

/** A profit on one line, which opens to what it is made of. The parts show cents, and then so does the total, so they can be added up by hand. */
function ProfitParts({ name, amount, percent, parts }: { name: string; amount: number | null; percent: number | null; parts: readonly ProfitPart[] }) {
  const app = useApp();
  const isHidden = useStore(app.areAmountsHidden);
  const isWanted = useStore(app.isStockProfitOpen);
  // One part says the same as the total.
  const canOpen = parts.length > 1 && amount !== null;
  const isOpen = canOpen && isWanted;
  const show = (value: number | null) => (value === null ? '–' : formatMove(value, { decimals: isOpen ? 2 : 0, isHidden }));
  const line = <><span>{name}</span><b data-direction={moveColour(amount)}>{show(amount)}{amount !== null && ` (${formatPercent(percent)})`}</b></>;
  return (
    <div className={styles.profit}>
      {canOpen ? <button type="button" aria-expanded={isOpen} onClick={app.toggleStockProfit}>{line}<Icon name="next" size={18} weight={2.6} /></button> : <p>{line}</p>}
      {isOpen && (
        <dl>
          {parts.map((part) => <div key={part.name} data-within={part.isWithin}><dt>{part.name}</dt><dd data-direction={moveColour(part.amount)}>{show(part.amount)}</dd></div>)}
        </dl>
      )}
    </div>
  );
}

/** The same place on the screen for a stock that was sold completely: how it turned out. Nothing for one never held. */
export function SoldFacts({ id }: { id: string }) {
  const sold = listSold(usePortfolio()).find(({ instrument }) => instrument.id === id);
  const isHidden = useStore(useApp().areAmountsHidden);
  if (!sold) return null;
  return (
    <Card isBrand>
      <dl className={styles.facts} style={{ margin: 0 }}>
        <div><dt>Paid</dt><dd>{formatMoney(sold.cost, { isHidden })}</dd></div>
        <div><dt>Sold for</dt><dd>{formatMoney(sold.proceeds, { isHidden })}</dd></div>
        <div><dt>Last sold</dt><dd>{formatDate(sold.soldOn)}</dd></div>
      </dl>
      <ProfitParts name="Final profit" amount={sold.profit} percent={sold.profitPercent} parts={[{ name: 'Sold', amount: sold.salesProfit }, ...(sold.dividends === 0 ? [] : [{ name: 'Dividends', amount: sold.dividends }])]} />
    </Card>
  );
}
