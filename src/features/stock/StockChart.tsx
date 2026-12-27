import { lazy, Suspense, useMemo } from 'react';
import { highAndLow, type Instrument, type PricePoint, type Range } from '../../domain';
import { formatPrice } from '../../ui';
import { useIsOffline, useWorkspace } from '../hooks';
import styles from './stock.module.css';
import type { ChartState } from './useChart';

const PriceChart = lazy(() => import('../../ui/PriceChart'));

const UP = '#45e397';
const DOWN = '#ff8278';
const LATE = '#aab5ff';
const MINUTE = 60_000;

export function StockChart({ instrument, range, state }: { instrument: Instrument; range: Range; state: ChartState }) {
  const { chart, isLoading } = state;
  const { points, extendedPoints, day, reference } = chart;
  const colour = (chart.change ?? 0) < 0 ? DOWN : UP;

  const drawing = useMemo(() => {
    const isBefore = (point: PricePoint) => day !== null && point.time < day.regularOpens;
    const lines = [
      { points, colour },
      { points: extendedPoints.filter(isBefore), colour: LATE },
      { points: extendedPoints.filter((point) => !isBefore(point)), colour: LATE },
    ];
    const extremes = highAndLow([...points, ...extendedPoints]);
    return {
      lines,
      high: extremes?.high ?? null,
      low: extremes?.low ?? null,
      frame: day && { start: day.opens, end: day.closes },
      shade: day && { start: day.regularOpens, end: day.regularCloses },
    };
  }, [points, extendedPoints, day, colour]);

  const showPrice = instrument.kind === 'currency' ? showRate : formatPrice;
  if (points.length + extendedPoints.length < 2) {
    return <div className={styles.chart}><div className={styles.chartEmpty}><EmptyReason instrument={instrument} isLoading={isLoading} /></div></div>;
  }
  return (
    <>
      <div className={styles.chart}>
        <Suspense fallback={<div className={styles.chartEmpty}>Opening the chart…</div>}>
          <PriceChart
            {...drawing} label={`Price chart of ${instrument.name}`} reference={reference?.value ?? null}
            step={range === '1D' ? 5 * MINUTE : range === '5D' ? 15 * MINUTE : 'days'} formatPrice={showPrice}
          />
        </Suspense>
      </div>
      {day && <div className={styles.sessions}><span>Pre-market</span><span>Main session</span><span>After hours</span></div>}
      {reference && (
        <div className={styles.reference}>
          {REFERENCE_NAMES[reference.kind]}, {showPrice(reference.value)}
        </div>
      )}
    </>
  );
}

const REFERENCE_NAMES = {
  'previous-close': 'Dashed line: previous close',
  'day-ago': 'Dashed line: 24 hours ago',
  'average-cost': 'Dashed line, if in view: your average price',
};

function showRate(rate: number): string {
  return rate.toFixed(4);
}

function EmptyReason({ instrument, isLoading }: { instrument: Instrument; isLoading: boolean }) {
  const { market } = useWorkspace();
  const isOffline = useIsOffline();
  if (isLoading) return <>Getting prices…</>;
  if (instrument.priceSource === 'typed') return <>No chart, because you type this price yourself.</>;
  if (!market.hasHistory) return <>Charts need a free Twelve Data key. Add one in Settings, Price keys.</>;
  if (isOffline) return <>You’re offline, and these prices aren’t on this device yet. Try a longer range.</>;
  return <>No history for this yet. New stocks and long lists can take a few minutes.</>;
}
