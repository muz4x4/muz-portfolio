import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { addDays, assetsChange, cashNow, gainPercent, gainSince, groupFlows, localDate, moneyMoved, RANGE_NAMES, withIncome, type FlowPeriod, type HistoryPoint, type Range } from '../../domain';
import { formatDate, formatMoney, formatMove, formatPercent, formatShortMove, MASK, Move, moveColour, Note, ScreenHeader, Segments } from '../../ui';
import type { ChartFlow, ChartHandle } from '../../ui/PriceChart';
import { addedSince, AssetsGraph, startMarks } from '../assets/AssetsGraph';
import { ChartTools } from '../charts/ChartTools';
import { SavedPrices, useSavedNote } from '../charts/SavedPrices';
import { describeDay } from '../describeDay';
import { useApp, useLatestDay, usePortfolio, useRangeDay, useStore, useSummary, useToday, useWorkspace } from '../hooks';
import { RangePicker } from '../RangePicker';
import { goBack, goInstead, type Graph } from '../router';
import styles from './portfolio.module.css';
import { usePortfolioHistory } from './usePortfolioHistory';

const PriceChart = lazy(() => import('../../ui/PriceChart'));

const GRAPHS = [{ value: 'value', text: 'Portfolio' }, { value: 'assets', text: 'Assets' }, { value: 'total', text: 'Total' }] as const;
const TITLES: Record<Graph, string> = { value: 'Portfolio value', assets: 'Assets', total: 'Total assets', profit: 'Profit and loss', cash: 'Cash' };
const OFFERED = ['flows', 'extremes', 'reference', 'timeLines'] as const;
const COLOURS = { up: '#45e397', down: '#ff8278', cash: '#5ad7ff' };
const MINUTE = 60_000;

/** Everything over time: the portfolio, the other assets, or both. Profit and cash open from their own places on Home. */
export function GraphScreen({ graph }: { graph: Graph }) {
  const portfolio = usePortfolio();
  // Without a portfolio the total is only the assets, which need no prices.
  const isOnlyAssets = graph === 'assets' || (graph === 'total' && portfolio.trades.length + portfolio.cashEntries.length + portfolio.movements.length === 0);
  const current = GRAPHS.find(({ value }) => value === graph);
  return (
    <>
      <ScreenHeader title={TITLES[graph]} onBack={goBack} />
      {current && <div className={styles.picker}><Segments label="Graph" options={GRAPHS} value={current.value} onChange={(id) => goInstead({ screen: 'graph', id })} /></div>}
      {isOnlyAssets ? <><AssetsGraph /><div className={styles.ranges}><RangePicker /></div></> : <PortfolioGraph graph={graph} />}
    </>
  );
}

function PortfolioGraph({ graph }: { graph: Exclude<Graph, 'assets'> }) {
  const app = useApp();
  const range = useStore(app.range);
  const isHidden = useStore(app.areAmountsHidden);
  const decimals = decimalsOf(graph);
  const portfolio = usePortfolio();
  const today = useToday();
  const isTotal = graph === 'total';
  const history = usePortfolioHistory(range, isTotal);
  const day = useLatestDay();
  const rangeDay = useRangeDay(range);
  const rangeGain = withIncome(useSummary(range).gain, portfolio, range, range === '1D' ? day.localDate : rangeDay);
  const current = history.now[graph];

  const [first] = history.points;

  // The same sum as Home. The graph's first point can't give it: on the first day of trading it already holds that day's gain.
  // The value also moves when money goes in or out, so its change alone would show a deposit as a gain.
  const stocksGain = range === '1D' || rangeGain.missing === 0 ? rangeGain.amount : gainSince(first, history.now, range === 'ALL');
  // The first point of 5D is a moment, and of anything longer a date.
  const from = range === 'ALL' ? null : range === '1D' ? addDays(day.localDate, -1) : first ? (range === '5D' ? localDate(first.time) : new Date(first.time).toISOString().slice(0, 10)) : today;
  const gain = isTotal && stocksGain !== null ? stocksGain + assetsChange(portfolio, from) : stocksGain;
  const base = range === '1D' && graph !== 'cash' ? current - (gain ?? 0) : (first?.[graph] ?? null);
  const change = graph === 'cash' ? (base === null ? null : current - base) : gain;
  const percent = range === '1D' && graph !== 'cash' && !isTotal ? gainPercent(rangeGain) : null;

  const period = graph !== 'cash' && rangeGain.since ? `since ${formatDate(rangeGain.since)}` : range === '1D' ? describeDay(day) : RANGE_NAMES[range];

  return (
    <>
      <div className={styles.top}>
        <div className={styles.amount}>{graph === 'profit' ? formatMove(current, { isHidden }) : formatMoney(current, { decimals, isHidden })}</div>
        <div className={styles.change}>
          {change !== null && <Move direction={moveColour(change)}>{formatMove(change, { decimals, isHidden })}{percent !== null && ` (${formatPercent(percent)})`}{graph === 'value' && (change < 0 ? ' lost' : ' made')}{isTotal && ' with valuations'} {period}</Move>}
        </div>
        {(graph === 'value' || isTotal) && <FlowsLeftOut from={first} isFromStart={range === 'ALL'} assetsAdded={isTotal ? addedSince(portfolio, from) : 0} isHidden={isHidden} />}
      </div>
      <History graph={graph} range={range} history={history} base={base} isDown={change !== null && change < 0} isHidden={isHidden} />
      <div className={styles.ranges}><RangePicker /></div>
      <Caveats graph={graph} history={history} range={range} />
    </>
  );
}

/** Cash shows to the cent, as everywhere. */
const decimalsOf = (graph: Graph) => (graph === 'cash' ? 2 : 0);

interface HistoryProps {
  graph: Exclude<Graph, 'assets'>;
  range: Range;
  history: ReturnType<typeof usePortfolioHistory>;
  base: number | null;
  /** Whether it lost over the range. */
  isDown: boolean;
  isHidden: boolean;
}

function History({ graph, range, history, base, isDown, isHidden }: HistoryProps) {
  const options = useStore(useApp().chartOptions);
  const handle = useRef<ChartHandle>(null);
  const [resets, setResets] = useState(0);
  const isIntraday = range === '1D' || range === '5D';
  const { points: past, now, progress, saved, isEarlierDay } = history;
  const note = useSavedNote(saved, isEarlierDay);
  const latest = now[graph];
  const colour = graph === 'cash' ? COLOURS.cash : isDown ? COLOURS.down : COLOURS.up;

  const lines = useMemo(() => {
    const points = past.map((point: HistoryPoint) => ({ time: point.time, price: point[graph] }));
    // The live value belongs to a later day than an earlier day's line.
    return [{ points: isEarlierDay ? points : [...points, { time: now.time, price: latest }], colour }];
  }, [past, graph, now.time, latest, colour, isEarlierDay]);
  const flowsFor = useFlows(isIntraday, graph === 'total', isHidden);

  if (past.length === 0) {
    return <div className={styles.chart}><div className={styles.empty}>{progress ? `Getting prices, ${progress.done} of ${progress.of} stocks. The free plan allows 8 a minute.` : <EmptyReason range={range} />}</div></div>;
  }
  const reference = graph === 'profit' && range !== '1D' ? 0 : range === '1D' && graph !== 'cash' ? base : null;
  return (
    <>
      <div className={styles.chart} data-noted={note ? '' : undefined}>
        <Suspense fallback={<div className={styles.empty}>Opening the chart…</div>}>
          <PriceChart
            ref={handle} view={`${graph} ${range} ${resets}`} label={`${TITLES[graph]} over time`} lines={lines}
            reference={options.reference && !isEarlierDay ? reference : null} referenceName={graph === 'profit' && range !== '1D' ? 'Break even' : 'Prev close'}
            hasExtremes={options.extremes} hasTimeLines={options.timeLines}
            flowsFor={options.flows ? flowsFor : undefined} step={range === '1D' ? 5 * MINUTE : range === '5D' ? 15 * MINUTE : 'days'}
            shade={null} formatPrice={(amount) => formatMoney(amount, { symbol: '$', decimals: decimalsOf(graph), isHidden })}
          />
        </Suspense>
        <SavedPrices note={note} />
      </div>
      <ChartTools chart={handle} offered={OFFERED} onReset={() => setResets(resets + 1)} />
    </>
  );
}

/** Less room for each day means adding up by month, then by year. */
function useFlows(isIntraday: boolean, withAssets: boolean, isHidden: boolean): (pixelsPerDay: number) => ChartFlow[] {
  const portfolio = usePortfolio();
  return useMemo(() => {
    const starts = withAssets ? startMarks(portfolio, isIntraday, isHidden) : [];
    const flowsBy = (period: FlowPeriod): ChartFlow[] => [...groupFlows(portfolio.movements, period).map(({ date, amount }) => ({
      time: isIntraday ? new Date(`${date}T12:00:00`).getTime() : Date.parse(`${date}T00:00:00Z`),
      isIn: amount > 0,
      text: isHidden ? MASK : formatShortMove(amount),
    })), ...starts];
    const [byDay, byMonth, byYear] = [flowsBy('day'), flowsBy('month'), flowsBy('year')];
    return (pixelsPerDay) => (pixelsPerDay >= 6 ? byDay : pixelsPerDay >= 0.8 ? byMonth : byYear);
  }, [portfolio, isIntraday, withAssets, isHidden]);
}

/** Explains why the line can rise while the stocks lost money. */
function FlowsLeftOut({ from, isFromStart, assetsAdded, isHidden }: { from: HistoryPoint | undefined; isFromStart: boolean; assetsAdded: number; isHidden: boolean }) {
  const { movements } = usePortfolio();
  if (!from) return null;
  const { moneyIn, moneyOut } = moneyMoved(movements, isFromStart ? null : localDate(from.time));
  if (moneyIn === 0 && moneyOut === 0 && assetsAdded === 0) return null;
  return (
    <div className={styles.flows}>
      Not counting {listed([moneyIn > 0 && `${formatMoney(moneyIn, { isHidden })} put in`, moneyOut > 0 && `${formatMoney(moneyOut, { isHidden })} taken out`, assetsAdded > 0 && `${formatMoney(assetsAdded, { isHidden })} of assets added`].filter((part) => part !== false))}.
    </div>
  );
}

/** `a, b or c`. */
function listed(parts: string[]): string {
  const last = parts.at(-1) ?? '';
  return parts.length < 2 ? last : `${parts.slice(0, -1).join(', ')} or ${last}`;
}

function EmptyReason({ range }: { range: Range }) {
  const { market } = useWorkspace();
  const { trades, cashEntries, movements } = usePortfolio();
  if (trades.length + cashEntries.length + movements.length === 0) return <>Nothing to show yet. Add a trade, or load your broker’s files.</>;
  if (!market.hasHistory) return <>This needs a free Twelve Data key. Add one in Settings, Price keys.</>;
  return range === '1D' || range === '5D' ? <>No prices for these days yet. Try a longer range.</> : <>Your records start today, so there’s nothing before now to draw.</>;
}

/** What the graph can't know, said plainly. */
function Caveats({ graph, history, range }: { graph: HistoryProps['graph']; history: HistoryProps['history']; range: Range }) {
  const portfolio = usePortfolio();
  const { atCost, cashFrom } = history;
  const cash = cashNow(portfolio);
  const names = atCost.map((id) => portfolio.instruments[id]?.symbol ?? id);
  return (
    <>
      {graph === 'profit' && <Note>Made or lost on shares, sold ones included, with dividends, other fees and interest. Money in or out never changes it.</Note>}
      {graph === 'cash' && (!cash || cash.source === 'records') && <Note>Worked out from your {cash ? 'files, and anything you’ve added since' : 'records, because no balance has been entered'}.</Note>}
      {graph === 'cash' && cash?.source === 'override' && <Note>The past comes from your files. Only the last point is your own figure.</Note>}
      {graph !== 'cash' && names.length > 0 && <Note>Counted at what you paid on days with no price: {names.join(', ')}.</Note>}
      {graph !== 'profit' && cashFrom && <Note>Cash counts from {formatDate(cashFrom)}, when you first entered it. Load your broker’s Transactions file to fill in the days before.</Note>}
      {graph === 'total' && <Note>Your portfolio and your other assets. An asset counts from its first valuation, and each value holds until the next.</Note>}
      {(range === '1D' || range === '5D') && graph !== 'cash' && <Note>The line shows the main session only, at today’s exchange rate.{range === '5D' && ' The gain above counts the change in the rate too.'}</Note>}
    </>
  );
}
