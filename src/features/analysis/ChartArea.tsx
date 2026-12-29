import { lazy, Suspense, useMemo, useState, type ReactNode, type RefObject } from 'react';
import { tradeDays, type DailyClose, type Instrument, type PriceAlert, type Trade } from '../../domain';
import { Amounts, formatDate } from '../../ui';
import type { AnalysisChartProps, ChartMarkLook } from '../../ui/AnalysisChart';
import type { ChartHandle } from '../../ui/chartSetup';
import { useWorkspace } from '../hooks';
import styles from './analysis.module.css';
import type { Drawing } from './drawing';
import { TradeCard } from './TradeCard';

const AnalysisChart = lazy(() => import('../../ui/AnalysisChart'));

const NO_TRADES: readonly Trade[] = [];
const NO_ALERTS: readonly PriceAlert[] = [];
const LOOKS: Record<Trade['side'], ChartMarkLook> = { buy: 'buy', sell: 'sell', opening: 'held' };

interface ChartAreaProps {
  chart: RefObject<ChartHandle | null>;
  /** The one whose trades and days these are. */
  instrument: Instrument;
  drawing: Drawing;
  label: string;
  view: string;
  days: readonly DailyClose[];
  /** Trades to mark, when they are on. */
  trades?: readonly Trade[];
  alerts?: readonly PriceAlert[];
  /** Anything to say under the chart. */
  children?: ReactNode;
}

/** The figures, the chart, and the details of a tapped trade. The same for every mode. */
export function ChartArea({ chart, instrument, drawing, label, view, days, trades = NO_TRADES, alerts = NO_ALERTS, children }: ChartAreaProps) {
  const { alerts: priceAlerts } = useWorkspace();
  const [inspected, setInspected] = useState<string | null>(null);
  const [opened, setOpened] = useState<string | null>(null);

  const groups = useMemo(() => tradeDays(days, trades), [days, trades]);
  const marks = useMemo(
    (): AnalysisChartProps['marks'] => groups.flatMap(({ date, trades: details }) => [...new Set(details.map(({ trade }) => LOOKS[trade.side]))].map((look) => ({ date, look }))),
    [groups],
  );
  const at = groups.findIndex(({ date }) => date === opened);
  const group = groups[at];
  const day = inspected ?? days.at(-1)?.date;

  return (
    <div className={styles.area}>
      <dl className={styles.readout} aria-live="off">
        <div><dt>{inspected ? 'On' : 'Latest'}</dt><dd>{day ? formatDate(day) : '–'}</dd></div>
        {drawing.readout(inspected).map(({ name, value, colour }) => (
          <div key={name}><dt>{colour && <i style={{ background: colour }} />}<Amounts>{name}</Amounts></dt><dd><Amounts>{value}</Amounts></dd></div>
        ))}
      </dl>
      <div className={styles.split}>
        <div className={styles.chart}>
          <Suspense fallback={<div className={styles.empty}>Opening the chart…</div>}>
            <AnalysisChart
              ref={chart} label={label} view={view} from={drawing.from} candles={drawing.candles} lines={drawing.lines} volumes={drawing.volumes}
              strength={drawing.strength} levels={drawing.levels} formatValue={drawing.formatValue} marks={marks} selected={group?.date ?? null} alerts={alerts}
              onInspect={setInspected} onTap={setOpened} onMoveAlert={priceAlerts.move} onRemoveAlert={priceAlerts.remove}
            />
          </Suspense>
        </div>
        {group && (
          <TradeCard
            day={group} instrument={instrument} onClose={() => setOpened(null)}
            onEarlier={at > 0 ? () => setOpened(groups[at - 1]?.date ?? null) : undefined}
            onLater={at < groups.length - 1 ? () => setOpened(groups[at + 1]?.date ?? null) : undefined}
          />
        )}
      </div>
      {children}
    </div>
  );
}
