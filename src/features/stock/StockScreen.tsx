import {
  averagePaidIn, brokerCheck, buildPosition, gainPercent, heldGain, HOME_CURRENCY, isIndicator, isStockInHome, listSold, nameOf, positionOf, pricedFrom, priceSince, removeFromWatchlist, sessionAt, tradesOf,
  valueInstrument, type Holding, type Instrument, type Quote,
} from '../../domain';
import {
  Actions, Amounts, Button, Card, formatDate, formatMoney, formatMove, formatPercent, formatPrice, formatUnits, Icon, IconButton, MASK, Move, moveColour, ScreenHeader,
} from '../../ui';
import { currencyName, currencySymbol } from '../currencySymbol';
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
  const { change, changeBase } = state.chart;
  const since = priceSince(range, hasTrades);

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
              <>{showPriceMove(instrument, change)} ({formatPercent((change / changeBase) * 100)}) {since}</>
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
        {hasTrades && <Button look="plain" onClick={() => go({ screen: 'trades', id })}>My buys and sells</Button>}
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
  const hasSold = trades.some(({ side }) => side === 'sell');
  const held = heldGain(holding);
  return (
    <Card isBrand>
      <dl className={styles.facts} data-has-sold={hasSold || undefined} style={{ margin: 0 }}>
        <div>
          <dt>Average price paid</dt>
          <dd>{averagePaid === null ? (averageInHome ?? '–') : <Amounts>{showPrice(instrument, averagePaid)}</Amounts>}</dd>
          {averagePaid !== null && instrument.currency !== HOME_CURRENCY && <dt>{averageInHome}</dt>}
        </div>
        <div><dt>Total value</dt><dd>{value === null ? 'No price yet' : formatMoney(value, { isHidden })}</dd></div>
        <div><dt>Units held</dt><dd>{isHidden ? MASK : formatUnits(units)}</dd></div>
        {hasSold && <>
          <ProfitFact name="Still held" amount={held?.amount ?? null} percent={held && gainPercent(held)} isHidden={isHidden} />
          <ProfitFact name="Sold" amount={salesProfit} isHidden={isHidden} />
        </>}
        <ProfitFact name="Total profit" amount={gain?.amount ?? null} percent={gain && gainPercent(gain)} isHidden={isHidden} />
      </dl>
      {instrument.currency !== HOME_CURRENCY && <HeldParts holding={holding} hasSold={hasSold} />}
    </Card>
  );
}

/** How much of the profit still held came from the price, and how much from the exchange rate. The same split as IG check. */
function HeldParts({ holding, hasSold }: { holding: Holding; hasSold: boolean }) {
  const { market } = useWorkspace();
  const isHidden = useStore(useApp().areAmountsHidden);
  const { profit, difference, leftOut } = brokerCheck([holding], market.view);
  // Without the price paid in the stock's own currency there is nothing to split.
  if (leftOut.length > 0) return null;
  return <p className={styles.parts}>{hasSold ? 'Still held: price' : 'Price'} {formatMove(profit, { isHidden })}, exchange rate and fees {formatMove(difference, { isHidden })}</p>;
}

function ProfitFact({ name, amount, percent, isHidden }: { name: string; amount: number | null; /** Left out where there is none to give. */ percent?: number | null; isHidden: boolean }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd data-direction={moveColour(amount)}>
        {amount === null ? '–' : formatMove(amount, { isHidden })}
        {amount !== null && percent != null && <> <small>({formatPercent(percent)})</small></>}
      </dd>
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
        <div>
          <dt>Final profit</dt>
          <dd data-direction={moveColour(sold.profit)}>{formatMove(sold.profit, { isHidden })} ({formatPercent(sold.profitPercent)})</dd>
        </div>
      </dl>
    </Card>
  );
}
