import { lazy, Suspense, useMemo, useRef, useState, type ReactNode } from 'react';
import type { AssetPoint } from '../../domain';
import { formatMoney } from '../../ui';
import type { ChartFlow, ChartHandle } from '../../ui/PriceChart';
import { ChartTools } from '../charts/ChartTools';
import { useApp, useStore } from '../hooks';
import styles from './assets.module.css';

const PriceChart = lazy(() => import('../../ui/PriceChart'));

const COLOUR = '#c9a7ff';

interface AssetChartProps {
  label: string;
  view: string;
  points: AssetPoint[];
  /** The days to put a dot on. */
  dots?: number[];
  /** Marks where an asset was added, so that a jump doesn't look like a gain. */
  starts?: ChartFlow[];
  /** What to say when there is nothing to draw yet. */
  empty: ReactNode;
}

/** Hand-entered values over time, in steps, because each holds until the next. */
export function AssetChart({ label, view, points, dots, starts, empty }: AssetChartProps) {
  const app = useApp();
  const options = useStore(app.chartOptions);
  const isHidden = useStore(app.areAmountsHidden);
  const handle = useRef<ChartHandle>(null);
  const [resets, setResets] = useState(0);
  const lines = useMemo(() => [{ points: points.map(({ time, value }) => ({ time, price: value })), colour: COLOUR }], [points]);
  const flowsFor = useMemo(() => starts && (() => starts), [starts]);

  if (points.length < 2) return <div className={styles.chart}><div className={styles.empty}>{empty}</div></div>;
  return (
    <>
      <div className={styles.chart}>
        <Suspense fallback={<div className={styles.empty}>Opening the chart…</div>}>
          <PriceChart
            ref={handle} view={`${view} ${resets}`} label={label} lines={lines} isStepped dots={dots} reference={null}
            hasExtremes={options.extremes} hasTimeLines={options.timeLines} flowsFor={options.flows ? flowsFor : undefined}
            step="days" shade={null} formatPrice={(value) => formatMoney(value, { isHidden })}
          />
        </Suspense>
      </div>
      <ChartTools chart={handle} offered={starts ? ['flows', 'extremes', 'timeLines'] : ['extremes', 'timeLines']} onReset={() => setResets(resets + 1)} />
    </>
  );
}
