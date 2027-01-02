import { assetsNow, currentPoint, gainPercent, orderHoldings, RANGE_NAMES, splitProfit, splitWatchlist, summaryWithIncome, withHeldGain, type HoldingOrder, type LatestDay, type MovementKind, type PortfolioSummary, type Range } from '../../domain';
import { Button, Icon, formatDate, formatMoney, formatMove, formatPercent, moveColour, SectionTitle, Segments } from '../../ui';
import { HomeCashButton, HomeCashNote } from '../cash/HomeCash';
import { OldVersion } from '../drive/OldVersion';
import { describeDay } from '../describeDay';
import { useApp, useIsOffline, useLatestDay, useNow, usePortfolio, useRangeDay, useStore, useSummary, useWorkspace } from '../hooks';
import { MarketDropdown } from '../market/MarketDropdown';
import { RangePicker } from '../RangePicker';
import { go } from '../router';
import { describeSplit } from '../describeSplit';
import { useSplitSuggestions } from '../stock/useSplitSuggestions';
import { AssetsList } from './AssetsList';
import { FoldHeading } from './FoldHeading';
import { HoldingRow } from './HoldingRow';
import styles from './home.module.css';
import { NoLongerHeld } from './NoLongerHeld';
import { OverdueBar, StatusBar } from './StatusBar';
import { WatchRow } from './WatchRow';

const VIEWS = [{ value: 'value', text: 'Value' }, { value: 'price', text: 'Price' }, { value: 'held', text: 'Held' }] as const;

const ORDERS: Record<HoldingOrder, { name: string; spoken: string }> = {
  value: { name: 'Value', spoken: 'largest value first' },
  profit: { name: 'Profit', spoken: 'biggest profit first' },
  name: { name: 'A to Z', spoken: 'ticker, A to Z' },
};

/** The main screen: what it's all worth, then each holding. */
export function HomeScreen({ openId, isChartBeside }: { openId: string | null; isChartBeside: boolean }) {
  const app = useApp();
  const range = useStore(app.range);
  const stocks = useSummary(range);
  const portfolio = usePortfolio();
  const rangeDay = useRangeDay(range);
  const day = useLatestDay();
  const summary = summaryWithIncome(stocks, portfolio, range, range === '1D' ? day.localDate : rangeDay);
  const isHidden = useStore(app.areAmountsHidden);
  const { mode } = useWorkspace();
  const isEmpty = summary.holdings.length === 0;
  const folded = useStore(app.foldedLists);
  const view = useStore(app.holdingView);
  const isHeld = view === 'held';
  const shares = isHeld ? withHeldGain(summary.holdings) : summary.holdings;
  const order = useStore(app.holdingOrder);
  const areHoldingsOpen = !folded.includes('holdings');
  const { prices: watched, indicators } = splitWatchlist(portfolio);
  const areIndicatorsOpen = !folded.includes('indicators');
  const isWatchingOpen = !folded.includes('watching');

  return (
    <div className={styles.home}>
      <div>
        <StatusBar />
        <OverdueBar />
        <FinishSetup />
        <LikelySplits />
        <div className={styles.oldVersion}><OldVersion /></div>
        <Hero summary={summary} day={day} range={range} isHidden={isHidden} />
        {/* The buttons under a chart beside Home change both, so there is only ever one set. */}
        {!isChartBeside && <div className={styles.ranges}><RangePicker /></div>}
      </div>
      <div>
        <section className={styles.panel}>
          {isEmpty ? <SectionTitle title="Shares" /> : (
            <header className={styles.columns}>
              <FoldHeading isOpen={areHoldingsOpen} onToggle={() => app.toggleList('holdings')}>{areHoldingsOpen ? 'Shares' : `Shares (${summary.holdings.length})`}</FoldHeading>
              {areHoldingsOpen ? <>
                <div className={styles.shows}><Segments label="Shares show" options={VIEWS} value={view} onChange={app.setHoldingView} /></div>
                {/* Profit is over the range chosen above, so the button names it, except on Held, which has no range. */}
                <button type="button" className={styles.order} aria-label={`Order: ${ORDERS[order].spoken}. Change`} onClick={app.changeHoldingOrder}>
                  {ORDERS[order].name}{order === 'profit' && !isHeld && ` ${range}`}<Icon name="next" size={14} weight={2.6} />
                </button>
              </> : <b>{formatMoney(summary.stocksValue, { isHidden })}</b>}
            </header>
          )}
          {isEmpty && (
            <div className={styles.empty}>
              <p style={{ marginBottom: 12 }}>Nothing here yet. Load your broker’s files, add a stock by hand, or try the demo.</p>
              <Button look="plain" onClick={() => go({ screen: 'load-files' })}>Load files</Button>
              <Button look="link" onClick={() => go({ screen: 'trade' })}>Add a stock</Button>
              {mode === 'real' && <Button look="link" onClick={() => void app.enterDemo()}>Try the demo</Button>}
            </div>
          )}
          {areHoldingsOpen && !isEmpty && isHeld && <p className={styles.heldNote}>Profit on units still held, against your average price</p>}
          {areHoldingsOpen && orderHoldings(shares, order).map(({ instrument, value, gain }) => (
            <HoldingRow
              key={instrument.id} id={instrument.id} symbol={instrument.symbol} name={instrument.name} kind={instrument.kind}
              currency={instrument.currency}
              value={value === null ? null : formatMoney(value, { isHidden })}
              percent={formatPercent(gain && gainPercent(gain))}
              gain={gain ? formatMove(gain.amount, { isHidden }) : 'No history yet'}
              direction={moveColour(gain?.amount ?? null)}
              isOpen={instrument.id === openId}
              isPriceFirst={view === 'price'}
            />
          ))}
        </section>
        <AssetsList openId={openId} />
        <NoLongerHeld openId={openId} />
        <section className={`${styles.panel} ${styles.watching}`}>
          <header>
            <FoldHeading isOpen={isWatchingOpen} onToggle={() => app.toggleList('watching')}>{isWatchingOpen ? 'Watching' : `Watching (${watched.length})`}</FoldHeading>
            <button type="button" onClick={() => go({ screen: 'watchlist' })}>Edit</button>
          </header>
          {isWatchingOpen && watched.length === 0 && <p className={styles.empty}>Add prices to follow, such as Bitcoin.</p>}
          {isWatchingOpen && watched.map((instrument) => <WatchRow key={instrument.id} instrument={instrument} />)}
        </section>
        <section className={`${styles.panel} ${styles.watching}`}>
          <header>
            <FoldHeading isOpen={areIndicatorsOpen} onToggle={() => app.toggleList('indicators')}>{areIndicatorsOpen ? 'Indicators' : `Indicators (${indicators.length})`}</FoldHeading>
            <button type="button" aria-label="Edit indicators" onClick={() => go({ screen: 'indicators' })}>{indicators.length === 0 ? 'Add' : 'Edit'}</button>
          </header>
          {areIndicatorsOpen && indicators.length === 0 && <p className={styles.empty}>Add market levels to follow, such as the S&P 500 (^GSPC) or ^VIX.</p>}
          {areIndicatorsOpen && indicators.map((instrument) => <WatchRow key={instrument.id} instrument={instrument} />)}
        </section>
      </div>
    </div>
  );
}

/** Stays until the last step of the guide is done, so nobody forgets the first backup. */
function FinishSetup() {
  const app = useApp();
  const { mode } = useWorkspace();
  const step = useStore(app.setupLeftAt);
  if (mode === 'demo' || step === null) return null;
  return <button type="button" className={styles.finishSetup} onClick={() => app.setSetupStep(step)}><Icon name="guide" size={22} />Finish setup<Icon name="next" size={18} weight={2.5} /></button>;
}

/** A missing split makes the total badly wrong, so Home asks. */
function LikelySplits() {
  return useSplitSuggestions().map(({ key, instrument, doubted, newUnits, oldUnits }) => (
    <button key={key} type="button" className={styles.finishSetup} onClick={() => go(doubted ? { screen: 'split', id: doubted.id } : { screen: 'add-split', id: instrument.id })}>
      <Icon name="trade" size={22} />{instrument.symbol}: {doubted ? 'your split doesn’t fit the prices' : `${describeSplit({ newUnits, oldUnits })}? Check it`}<Icon name="next" size={18} weight={2.5} />
    </button>
  ));
}

/** More characters than this, such as −$12,345 −12.3%, would run into Total assets beside them. */
const LONG_GAIN = 13;

function Hero({ summary, day, range, isHidden }: { summary: PortfolioSummary; day: LatestDay; range: Range; isHidden: boolean }) {
  const { gain, total, missingPrices, holdings } = summary;
  const app = useApp();
  const isSplitOpen = useStore(app.isProfitSplitOpen);
  const portfolio = usePortfolio();
  const hasTraded = portfolio.trades.length > 0;
  const hasAssets = portfolio.assets.length > 0;
  const totalText = formatMoney(total, { isHidden });
  const { market } = useWorkspace();
  const connection = useStore(market.connection);
  const isOffline = useIsOffline();
  const newest = Math.max(0, ...holdings.map(({ instrument }) => market.view.quoteOf(instrument.id)?.time ?? 0));
  const isGainKnown = holdings.length > 0 && gain.missing < holdings.length;
  const amountText = formatMove(gain.amount, { isHidden });
  const percentText = formatPercent(gainPercent(gain));
  const period = gain.since ? `since ${formatDate(gain.since)}` : range === '1D' ? describeDay(day) : RANGE_NAMES[range];

  return (
    <section className={styles.hero}>
      <header>
        <h1>Portfolio</h1>
        <HomeCashButton />
        <button type="button" aria-label="Graph" onClick={() => go({ screen: 'graph', id: 'value' })}><Icon name="graph" size={20} /><span>Graph</span></button>
      </header>
      <div className={styles.headline}>
        <div className={styles.total} data-long={totalText.length > 9 ? '' : undefined}>{totalText}</div>
        {hasTraded && (
          <button type="button" aria-expanded={isSplitOpen} aria-label="Profit so far" onClick={app.toggleProfitSplit}>Profit<Icon name="next" size={20} weight={2.6} /></button>
        )}
      </div>
      <div className={styles.change}>
        {holdings.length > 0 && (
          <div className={styles.gain} data-direction={moveColour(isGainKnown ? gain.amount : null)} data-long={amountText.length + percentText.length > LONG_GAIN ? '' : undefined}>
            {isGainKnown && <>
              <div><span>{amountText}</span> <span>{percentText} <i>on shares</i></span></div>
              {/* Yellow on every other range, so that an older loss isn't taken for today's. */}
              <small>{range === '1D' ? period : <mark>{period}<span>, not today</span></mark>}</small>
            </>}
          </div>
        )}
        {hasAssets && (
          <button type="button" className={styles.totalAssets} onClick={() => go({ screen: 'graph', id: 'total' })}>
            <small>Total assets</small><b>{formatMoney(total + assetsNow(portfolio), { isHidden })}</b>
          </button>
        )}
      </div>
      {hasTraded && isSplitOpen && <ProfitSoFar isHidden={isHidden} />}
      <p className={styles.heroNote}><HomeCashNote /></p>
      {missingPrices > 0 && <p className={styles.heroNote}>{missingPrices} without a price, left out of the total.</p>}
      {missingPrices === 0 && isGainKnown && gain.missing > 0 && <p className={styles.heroNote}>{gain.missing} without history yet, left out of the change.</p>}
      {(isOffline || connection === 'down') && (
        <p className={styles.heroNote} role="status">
          {isOffline ? 'You’re offline.' : 'Can’t reach the price feeds.'} {newest > 0 && 'These are the last known prices.'} It reconnects by itself.
        </p>
      )}
      <MarketDropdown />
    </section>
  );
}

/** Every part of the profit, whatever the range, so a loss that was sold can't drop out of sight. With cents, so it can be added up by hand. */
function ProfitSoFar({ isHidden }: { isHidden: boolean }) {
  const portfolio = usePortfolio();
  const { market } = useWorkspace();
  const { sold, held, dividends, other, total } = splitProfit(portfolio, currentPoint(portfolio, market.view, useNow(60_000)));
  const has = (kind: MovementKind) => portfolio.movements.some((movement) => movement.kind === kind);
  const parts: [string, number][] = [
    ['Sold', sold], ['Still held', held], ...(has('dividend') ? [['Dividends', dividends] as [string, number]] : []),
    // A trade's own fees are already in the two above.
    ...(has('other') ? [['Other fees and interest', other] as [string, number]] : []), ['Total profit', total],
  ];
  return (
    <button type="button" className={styles.soFar} onClick={() => go({ screen: 'graph', id: 'profit' })}>
      {parts.map(([name, amount]) => (
        <span key={name}><small>{name}</small><b data-direction={moveColour(amount)}>{formatMove(amount, { decimals: 2, isHidden })}</b></span>
      ))}
    </button>
  );
}
