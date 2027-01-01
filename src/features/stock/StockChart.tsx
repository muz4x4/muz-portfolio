import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { isGold, isIndicator, type ChartSpan, type Instrument, type PricePoint } from '../../domain';
import type { ChartHandle } from '../../ui/PriceChart';
import { changeFromStart } from '../charts/changeFromStart';
import { ChartTools } from '../charts/ChartTools';
import { SavedPrices, useSavedNote } from '../charts/SavedPrices';
import { useApp, useIndicatorProblem, useIsOffline, useStore, useWorkspace } from '../hooks';
import { PROBLEM_WORDS } from '../indicators/problemWords';
import { showPrice } from '../showPrice';
import styles from './stock.module.css';
import type { ChartState } from './useChart';
import { useDividendLines } from './useDividendLines';

const PriceChart = lazy(() => import('../../ui/PriceChart'));

const UP = '#45e397';
const DOWN = '#ff8278';
const MINUTE = 60_000;
/** How far apart the points of a 1D chart sit. */
const DAY_STEP = 5 * MINUTE;
/** What a stock's charts can show or hide, besides its dividends. */
export const OFFERED = ['volumes', 'extremes', 'reference', 'timeLines'] as const;
const WITH_DIVIDENDS = ['dividends', ...OFFERED] as const;

interface StockChartProps {
  instrument: Instrument;
  range: ChartSpan;
  state: ChartState;
  /** On the ticker display: the chart alone, because that screen has buttons of its own. */
  isTicker?: boolean;
}

export function StockChart({ instrument, range, state, isTicker = false }: StockChartProps) {
  const { chart, isLoading, isTooSoon, saved } = state;
  const savedNote = useSavedNote(saved);
  // Gold never has any others, which its help says.
  const note = chart.isPatchy && !isGold(instrument) && !isIndicator(instrument) ? 'Only prices seen while the app was open' : savedNote;
  const { points, extendedPoints, day, reference, volumes } = chart;
  const options = useStore(useApp().chartOptions);
  const handle = useRef<ChartHandle>(null);
  const [resets, setResets] = useState(0);
  const colour = (chart.change ?? 0) < 0 ? DOWN : UP;

  const { sessions, ...drawing } = useMemo(() => {
    const isBefore = (point: PricePoint) => day !== null && point.time < day.regularOpens;
    // The dashed line hangs on the first line, so that one can't be empty, as the main session's is before the market opens.
    const lines = [
      { points, colour },
      { points: extendedPoints.filter(isBefore), colour, isFaint: true },
      { points: extendedPoints.filter((point) => !isBefore(point)), colour, isFaint: true },
    ].filter((line) => line.points.length > 0);
    return {
      lines,
      shade: day && { start: day.regularOpens, end: day.regularCloses },
      sessions: day && [
        { name: 'Pre-market', share: stepsIn(extendedPoints.filter(isBefore)) },
        { name: 'Main session', share: stepsIn(points) },
        { name: 'After hours', share: stepsIn(extendedPoints.filter((point) => point.time >= day.regularCloses)) },
      ].filter(({ share }) => share > 0),
    };
  }, [points, extendedPoints, day, colour]);

  const show = (price: number) => showPrice(instrument, price);
  // A day's line can start before the market opens.
  const [first, early] = [points[0], extendedPoints[0]];
  const start = early && (!first || early.time < first.time) ? early : first;
  const dividends = useDividendLines(instrument, range, start?.time);
  // The ticker display shows nothing of what the user holds.
  const offered = !isTicker && dividends.hasAny ? WITH_DIVIDENDS : OFFERED;
  const tools = !isTicker && <div className={styles.tools}><ChartTools chart={handle} offered={offered} onReset={() => setResets(resets + 1)} /></div>;
  // Beside the user's own figures this line keeps its place while empty, so nothing below it jumps from one stock to the next.
  const hasSessions = isTicker ? sessions !== null : range === '1D' && instrument.kind === 'stock' && !isIndicator(instrument);
  if (isTooSoon || points.length + extendedPoints.length < 2) {
    return (
      <>
        <div className={styles.chart}><div className={styles.chartEmpty}><EmptyReason instrument={instrument} isLoading={isLoading || isTooSoon} range={range} /></div></div>
        {!isTicker && hasSessions && <div className={styles.sessions} />}
        {tools}
      </>
    );
  }
  return (
    <>
      <div className={styles.chart} data-noted={note ? '' : undefined}>
        <Suspense fallback={<div className={styles.chartEmpty}>Opening the chart…</div>}>
          <PriceChart
            {...drawing} ref={handle} view={`${instrument.id} ${range} ${resets}`} label={`Price chart of ${instrument.name}`}
            reference={options.reference ? (reference?.value ?? null) : null} referenceName={reference ? REFERENCE_NAMES[reference.kind] : undefined}
            volumes={options.volumes ? volumes : undefined}
            flowsFor={!isTicker && options.dividends ? dividends.flowsFor : undefined}
            hasExtremes={options.extremes} hasTimeLines={options.timeLines}
            step={range === '1H' || range === '4H' ? MINUTE : range === '1D' ? DAY_STEP : range === '5D' && !isIndicator(instrument) ? 15 * MINUTE : 'days'} formatPrice={show}
            formatChange={(price) => changeFromStart(price, start?.price)}
          />
        </Suspense>
        <SavedPrices note={note} />
      </div>
      {hasSessions && <div className={styles.sessions}>{sessions?.map(({ name, share }) => <span key={name} style={{ flexGrow: share }}>{name}</span>)}</div>}
      {options.volumes && volumes.length === 0 && <div className={styles.own}>No volumes for this one.</div>}
      {tools}
    </>
  );
}

/** How much of a 1D chart's width these take, as only steps with a price have any. */
function stepsIn(points: readonly PricePoint[]): number {
  return new Set(points.map(({ time }) => Math.floor(time / DAY_STEP))).size;
}

/** Short, because they sit on the chart beside the dashed line. */
const REFERENCE_NAMES = { 'previous-close': 'Prev close', 'day-ago': '24 hours ago', 'average-cost': 'Avg price', 'range-start': 'Start' };

const SLOW = 3_000;

/** Says why only once the wait is long enough to wonder. */
function GettingPrices() {
  const [isSlow, setIsSlow] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setIsSlow(true), SLOW);
    return () => clearTimeout(timer);
  }, []);
  return <>Getting prices…{isSlow && ' The free price plan allows only a few a minute, so this can take a minute or so.'}</>;
}

export function EmptyReason({ instrument, isLoading, range }: { instrument: Instrument; isLoading: boolean; range?: ChartSpan }) {
  const { market } = useWorkspace();
  const isOffline = useIsOffline();
  const problem = useIndicatorProblem(instrument.id);
  if (isLoading) return <GettingPrices />;
  if (instrument.priceSource === 'typed') return <>No chart, because you type this price yourself.</>;
  if (problem) return <>{PROBLEM_WORDS[problem].full}</>;
  if (isIndicator(instrument)) return <IndicatorReason hasFeed={market.hasIndicatorFeed} isOffline={isOffline} range={range} />;
  if (range === '1H' || range === '4H') return <>No price changes seen in the {range === '1H' ? 'last hour' : 'last 4 hours'}{instrument.kind === 'stock' && ', as when the market is closed'}. Leave this open to fill it in, or try a longer period.</>;
  if (!market.hasHistory) return <>Charts need a free Twelve Data key. Add one in Settings, Price keys.</>;
  if (isGold(instrument)) return <>No free source has gold minute by minute, so 1D fills in while the app is open. Try a longer range.</>;
  if (isOffline) return <>You’re offline, and these prices aren’t on this device yet. Try a longer range.</>;
  return <>No history for this yet. New stocks and long lists can take a few minutes.</>;
}

function IndicatorReason({ hasFeed, isOffline, range }: { hasFeed: boolean; isOffline: boolean; range: ChartSpan | undefined }) {
  if (!hasFeed) return <>Indicators need a free Financial Modeling Prep key. Add one in Settings, Price keys.</>;
  if (range === '1H' || range === '4H' || range === '1D') return <>The free source has one level a day, so there’s no graph within the day. Try 5D or longer.</>;
  if (isOffline) return <>You’re offline, and this one’s history isn’t on this device yet.</>;
  return <>No history yet. If this stays, your plan may not include this index’s history, or today’s requests are used up.</>;
}
