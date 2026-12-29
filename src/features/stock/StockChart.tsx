import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { isGold, type ChartSpan, type Instrument, type PricePoint } from '../../domain';
import type { ChartHandle } from '../../ui/PriceChart';
import { ChartTools } from '../charts/ChartTools';
import { useApp, useIsOffline, useStore, useWorkspace } from '../hooks';
import { showPrice } from '../showPrice';
import styles from './stock.module.css';
import type { ChartState } from './useChart';

const PriceChart = lazy(() => import('../../ui/PriceChart'));

const UP = '#45e397';
const DOWN = '#ff8278';
const LATE = '#aab5ff';
const MINUTE = 60_000;
/** How far apart the points of a 1D chart sit. */
const DAY_STEP = 5 * MINUTE;
const OFFERED = ['volumes', 'extremes', 'reference', 'timeLines'] as const;

interface StockChartProps {
  instrument: Instrument;
  range: ChartSpan;
  state: ChartState;
  /** On the ticker display: the chart alone, without buttons, volumes or what the user paid. */
  isTicker?: boolean;
}

export function StockChart({ instrument, range, state, isTicker = false }: StockChartProps) {
  const { chart, isLoading } = state;
  const { points, extendedPoints, day, reference, volumes } = chart;
  const chosen = useStore(useApp().chartOptions);
  const options = isTicker ? { ...chosen, volumes: false, reference: chosen.reference && (reference?.kind === 'previous-close' || reference?.kind === 'day-ago') } : chosen;
  const handle = useRef<ChartHandle>(null);
  const [resets, setResets] = useState(0);
  const colour = (chart.change ?? 0) < 0 ? DOWN : UP;

  const { sessions, ...drawing } = useMemo(() => {
    const isBefore = (point: PricePoint) => day !== null && point.time < day.regularOpens;
    const lines = [
      { points, colour },
      { points: extendedPoints.filter(isBefore), colour: LATE },
      { points: extendedPoints.filter((point) => !isBefore(point)), colour: LATE },
    ];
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
  const tools = !isTicker && <div className={styles.tools}><ChartTools chart={handle} offered={OFFERED} onReset={() => setResets(resets + 1)} /></div>;
  // Beside the user's own figures these lines keep their place while empty, so nothing below them jumps from one stock to the next.
  const hasSessions = isTicker ? sessions !== null : range === '1D' && instrument.kind === 'stock';
  const hasReference = options.reference && (!isTicker || reference !== null);
  if (points.length + extendedPoints.length < 2) {
    return (
      <>
        <div className={styles.chart}><div className={styles.chartEmpty}><EmptyReason instrument={instrument} isLoading={isLoading} range={range} /></div></div>
        {!isTicker && hasSessions && <div className={styles.sessions} />}
        {!isTicker && hasReference && <div className={styles.reference} />}
        {tools}
      </>
    );
  }
  return (
    <>
      <div className={styles.chart}>
        <Suspense fallback={<div className={styles.chartEmpty}>Opening the chart…</div>}>
          <PriceChart
            {...drawing} ref={handle} view={`${instrument.id} ${range} ${resets}`} label={`Price chart of ${instrument.name}`}
            reference={options.reference ? (reference?.value ?? null) : null} volumes={options.volumes ? volumes : undefined}
            hasExtremes={options.extremes} hasTimeLines={options.timeLines}
            step={range === '1H' || range === '4H' ? MINUTE : range === '1D' ? DAY_STEP : range === '5D' ? 15 * MINUTE : 'days'} formatPrice={show}
          />
        </Suspense>
      </div>
      {hasSessions && <div className={styles.sessions}>{sessions?.map(({ name, share }) => <span key={name} style={{ flexGrow: share }}>{name}</span>)}</div>}
      {hasReference && <div className={styles.reference}>{reference ? `${REFERENCE_NAMES[reference.kind]}, ${show(reference.value)}` : 'No dashed line, because the earlier price isn’t known'}</div>}
      {options.volumes && volumes.length === 0 && <div className={styles.own}>No volumes for this one.</div>}
      {tools}
    </>
  );
}

/** How much of a 1D chart's width these take, as only steps with a price have any. */
function stepsIn(points: readonly PricePoint[]): number {
  return new Set(points.map(({ time }) => Math.floor(time / DAY_STEP))).size;
}

const REFERENCE_NAMES = {
  'previous-close': 'Dashed line, if in view: previous close',
  'day-ago': 'Dashed line, if in view: 24 hours ago',
  'average-cost': 'Dashed line, if in view: your average price',
  'range-start': 'Dashed line: where this graph starts',
};

export function EmptyReason({ instrument, isLoading, range }: { instrument: Instrument; isLoading: boolean; range?: ChartSpan }) {
  const { market } = useWorkspace();
  const isOffline = useIsOffline();
  if (isLoading) return <>Getting prices…</>;
  if (instrument.priceSource === 'typed') return <>No chart, because you type this price yourself.</>;
  if (range === '1H' || range === '4H') return <>No price changes seen in the {range === '1H' ? 'last hour' : 'last 4 hours'}{instrument.kind === 'stock' && ', as when the market is closed'}. Leave this open to fill it in, or try a longer period.</>;
  if (!market.hasHistory) return <>Charts need a free Twelve Data key. Add one in Settings, Price keys.</>;
  if (isGold(instrument)) return <>No free source has gold minute by minute, so 1D fills in while the app is open. Try a longer range.</>;
  if (isOffline) return <>You’re offline, and these prices aren’t on this device yet. Try a longer range.</>;
  return <>No history for this yet. New stocks and long lists can take a few minutes.</>;
}
