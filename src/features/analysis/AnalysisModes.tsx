import { useMemo, type RefObject } from 'react';
import { HOME_CURRENCY, type AnalysisOptions, type Instrument, type Trade } from '../../domain';
import { Amounts } from '../../ui';
import type { ChartHandle } from '../../ui/chartSetup';
import { useApp, useStore, useWorkspace } from '../hooks';
import styles from './analysis.module.css';
import { ChartArea } from './ChartArea';
import { useDailyPrices, type DailyPrices } from './useDailyPrices';
import { useHoldingDrawing } from './useHoldingDrawing';
import { useCompareDrawing, useRatioDrawing } from './useOthersDrawing';
import { usePriceDrawing } from './usePriceDrawing';

export interface ModeProps {
  chart: RefObject<ChartHandle | null>;
  /** This one, then any to compare with. */
  instruments: readonly Instrument[];
  prices: readonly DailyPrices[];
  trades: readonly Trade[];
  from: string;
  options: AnalysisOptions;
  view: string;
}

/** The chart for whichever mode is chosen. */
export function Mode(props: ModeProps) {
  switch (props.options.mode) {
    case 'price':
      return <PriceMode {...props} />;
    case 'holding':
      return props.trades.length === 0
        ? <div className={styles.empty}>You haven’t held this one, so there’s no value to show. If you have, load your broker’s files, or add a trade in Settings.</div>
        : <HoldingMode {...props} />;
    case 'compare':
      return props.instruments.length === 1 ? <div className={styles.empty}>Choose something to compare it with.</div> : <CompareMode {...props} />;
    case 'ratio':
      return props.instruments.length === 1 ? <div className={styles.empty}>Choose what to divide it by.</div> : <RatioMode {...props} />;
  }
}

function PriceMode({ chart, instruments: [instrument], prices: [prices], trades, from, options, view }: ModeProps) {
  if (!instrument || !prices) return null;
  return <PriceChartArea chart={chart} instrument={instrument} prices={prices} trades={trades} from={from} options={options} view={view} />;
}

function PriceChartArea({ chart, instrument, prices, trades, from, options, view }: Omit<ModeProps, 'instruments' | 'prices'> & { instrument: Instrument; prices: DailyPrices }) {
  const drawing = usePriceDrawing(prices, instrument, trades, from, options);
  const all = useStore(useWorkspace().alerts.list);
  const alerts = useMemo(() => all.filter(({ instrumentId }) => instrumentId === instrument.id), [all, instrument.id]);
  return (
    <ChartArea
      chart={chart} instrument={instrument} drawing={drawing} label={`Price chart of ${instrument.name}`} view={view} days={prices.days}
      {...(options.trades && { trades })} {...(options.alerts && { alerts })}
    >
      {options.candles && !drawing.hasCandles && (
        <p className={styles.note}>Candlesticks need each day’s open, high and low, and this device doesn’t have them for this range, so here’s the line instead.</p>
      )}
      {options.volumes && drawing.volumes?.length === 0 && <p className={styles.note}>No volumes for this one.</p>}
    </ChartArea>
  );
}

function HoldingMode({ chart, instruments: [instrument], ...rest }: ModeProps) {
  return instrument ? <HoldingChartArea chart={chart} instrument={instrument} {...rest} /> : null;
}

function HoldingChartArea({ chart, instrument, trades, from, options, view }: Omit<ModeProps, 'instruments' | 'prices'> & { instrument: Instrument }) {
  const isHidden = useStore(useApp().areAmountsHidden);
  // What the user holds is valued in the home currency, like every other value.
  const instruments = useMemo(() => [instrument], [instrument]);
  const days = useDailyPrices(instruments, HOME_CURRENCY)[0]?.days ?? [];
  const drawing = useHoldingDrawing(days, trades, from, options.averageCost, isHidden);
  return (
    <ChartArea chart={chart} instrument={instrument} drawing={drawing} label={`Value of your ${instrument.name}`} view={view} days={days} {...(options.trades && { trades })}>
      {options.trades && <p className={styles.note}>Tap a mark to see that buy or sale.</p>}
    </ChartArea>
  );
}

function CompareMode({ chart, instruments, prices, from, view }: ModeProps) {
  const [instrument] = instruments;
  const drawing = useCompareDrawing(instruments, prices, from);
  const missing = instruments.filter((_, index) => (prices[index]?.history.length ?? 0) === 0).map(({ symbol }) => symbol);
  if (!instrument) return null;
  return (
    <ChartArea chart={chart} instrument={instrument} drawing={drawing} label="Change of each since the range began" view={view} days={prices[0]?.days ?? []}>
      {missing.length > 0 && <p className={styles.note}>No history yet for {missing.join(', ')}.</p>}
      {drawing.from > from && <p className={styles.note}>This starts later than the range, on the first day they all have prices.</p>}
    </ChartArea>
  );
}

function RatioMode({ chart, instruments: [top, bottom], prices, from, view }: ModeProps) {
  if (!top) return null;
  return <RatioChartArea chart={chart} top={top} bottom={bottom} prices={prices} from={from} view={view} />;
}

function RatioChartArea({ chart, top, bottom, prices, from, view }: Pick<ModeProps, 'chart' | 'prices' | 'from' | 'view'> & { top: Instrument; bottom: Instrument | undefined }) {
  const drawing = useRatioDrawing(top, bottom, prices, from);
  if (!drawing) return <div className={styles.empty}>There aren’t enough days with a price for both yet.</div>;
  return (
    <ChartArea chart={chart} instrument={top} drawing={drawing} label={`${top.symbol} divided by ${bottom?.symbol ?? ''}`} view={view} days={prices[0]?.days ?? []}>
      <p className={styles.summary}><Amounts>{drawing.summary}</Amounts></p>
    </ChartArea>
  );
}
