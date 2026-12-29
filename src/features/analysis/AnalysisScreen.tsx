import { useId, useMemo, useRef, useState, type RefObject } from 'react';
import {
  ANALYSIS_RANGES, buildPosition, closeOn, DEFAULT_ANALYSIS_SWITCHES, HOME_CURRENCY, MOST_COMPARED, RANGE_NAMES, rangeStart, type AnalysisMode, type AnalysisOptions,
  type Instrument, type Range, type Trade,
} from '../../domain';
import { Amounts, formatPercent, Move, moveColour, Segments } from '../../ui';
import type { ChartHandle } from '../../ui/chartSetup';
import { useApp, usePortfolio, useStore, useToday, useWorkspace } from '../hooks';
import { RangePicker } from '../RangePicker';
import { goBack } from '../router';
import { showPrice } from '../showPrice';
import { EmptyReason } from '../stock/StockChart';
import styles from './analysis.module.css';
import { ChartArea } from './ChartArea';
import { OptionsPanel } from './OptionsPanel';
import { useDailyPrices, type DailyPrices } from './useDailyPrices';
import { useHoldingDrawing } from './useHoldingDrawing';
import { useCompareDrawing, useRatioDrawing } from './useOthersDrawing';
import { usePriceDrawing } from './usePriceDrawing';

const MODES: { value: AnalysisMode; text: string }[] = [
  { value: 'price', text: 'Price' }, { value: 'holding', text: 'My holding' }, { value: 'compare', text: 'Compare' }, { value: 'ratio', text: 'Ratio' },
];
/** Stands in for 1D and 5D, which daily prices can't show. */
const USUAL_RANGE: Range = '6M';
const ZOOM_STEP = 1.8;

/** One stock's chart over the whole window, for a closer look. */
export function AnalysisScreen({ instrument }: { instrument: Instrument }) {
  const app = useApp();
  const portfolio = usePortfolio();
  const options = useStore(app.analysisOptions);
  const chosenRange = useStore(app.range);
  const range = ANALYSIS_RANGES.includes(chosenRange) ? chosenRange : USUAL_RANGE;
  const today = useToday();
  const chart = useRef<ChartHandle>(null);
  const [resets, setResets] = useState(0);
  const panelId = useId();

  const trades = useMemo(() => portfolio.trades.filter((trade) => trade.instrumentId === instrument.id), [portfolio.trades, instrument.id]);
  const candidates = useMemo(() => followed(portfolio.instruments, portfolio.trades, portfolio.watchlist).filter(({ id }) => id !== instrument.id), [portfolio, instrument.id]);
  const needsOthers = (mode: AnalysisMode) => (mode === 'compare' || mode === 'ratio') && chosenOthers({ ...options, mode }, candidates).length === 0;
  const needsChoice = needsOthers(options.mode);
  const [isPanelOpen, setIsPanelOpen] = useState(needsChoice);
  const instruments = useMemo(() => [instrument, ...chosenOthers(options, candidates)], [instrument, options, candidates]);
  // In this one's own currency, whatever it is compared with.
  const prices = useDailyPrices(instruments, instrument.currency);
  const { days } = prices[0] ?? { days: [] };

  const firstDay = days[0]?.date ?? today;
  const firstTrade = trades.reduce<string | null>((first, { date }) => (first === null || date < first ? date : first), null);
  const start = rangeStart(range, today) ?? firstTrade ?? firstDay;
  const from = start < firstDay ? firstDay : start;
  const isPanelShown = isPanelOpen || needsChoice;

  function changeMode(next: AnalysisMode) {
    app.setAnalysisOptions({ ...options, mode: next });
    // Opened rather than just shown, so it stays open after the first choice.
    if (needsOthers(next)) setIsPanelOpen(true);
  }

  const mode: ModeProps = { chart, instruments, prices, trades, from, options, view: `${instruments.map(({ id }) => id).join(' ')} ${options.mode} ${range} ${resets}` };

  return (
    <main className={styles.screen}>
      <div className={styles.top}>
        <header className={styles.header}>
          <button type="button" className={styles.close} onClick={goBack}>Close</button>
          <h1>{instrument.kind === 'stock' ? instrument.symbol : instrument.name}</h1>
          <PriceNow instrument={instrument} prices={prices[0]} from={from} since={range === 'ALL' && trades.length === 0 ? 'since records start' : RANGE_NAMES[range]} />
          <DemoTag />
        </header>
        <Segments label="What to look at" options={MODES} value={options.mode} onChange={changeMode} />
      </div>

      <div className={styles.body} data-panel={isPanelShown || undefined}>
        {days.length < 2
          ? <div className={styles.empty}><EmptyReason instrument={instrument} isLoading={false} /></div>
          : <Mode {...mode} />}
        {isPanelShown && <aside id={panelId} className={styles.panel} aria-label="Chart options"><OptionsPanel instrument={instrument} candidates={candidates} hasTrades={trades.length > 0} /></aside>}
      </div>

      <div className={styles.bottom}>
        <div className={styles.tools}>
          <button type="button" aria-label="Zoom out" onClick={() => chart.current?.zoom(1 / ZOOM_STEP)}>−</button>
          <button type="button" aria-label="Zoom in" onClick={() => chart.current?.zoom(ZOOM_STEP)}>+</button>
          <button type="button" aria-expanded={isPanelShown} aria-controls={panelId} disabled={needsChoice} onClick={() => setIsPanelOpen(!isPanelOpen)}>Options</button>
          <button type="button" onClick={() => { app.setAnalysisOptions({ ...options, ...DEFAULT_ANALYSIS_SWITCHES }); setResets(resets + 1); }}>Reset</button>
        </div>
        <div className={styles.ranges}><RangePicker offered={ANALYSIS_RANGES} shown={range} /></div>
      </div>
    </main>
  );
}

interface ModeProps {
  chart: RefObject<ChartHandle | null>;
  /** This one, then any to compare with. */
  instruments: readonly Instrument[];
  prices: readonly DailyPrices[];
  trades: readonly Trade[];
  from: string;
  options: AnalysisOptions;
  view: string;
}

function Mode(props: ModeProps) {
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

function PriceNow({ instrument, prices, from, since }: { instrument: Instrument; prices: DailyPrices | undefined; from: string; since: string }) {
  const days = prices?.days ?? [];
  const price = days.at(-1)?.close;
  if (price === undefined) return null;
  const before = closeOn({ currency: instrument.currency, closes: [...days] }, from);
  const change = before === null ? null : (price / before - 1) * 100;
  return (
    <p className={styles.now}>
      <strong><Amounts>{showPrice(instrument, price)}</Amounts></strong>
      <Move direction={moveColour(change)}>{formatPercent(change)} <span>{since}</span></Move>
    </p>
  );
}

/** The demo's bar is covered here, so something must still say that none of this is real. */
function DemoTag() {
  return useWorkspace().mode === 'demo' ? <span className={styles.demo}>Demo</span> : null;
}

/** Stocks and coins that are held or watched, by name. */
function followed(instruments: Record<string, Instrument>, trades: readonly Trade[], watchlist: readonly string[]): Instrument[] {
  const isHeld = (id: string) => buildPosition(trades.filter((trade) => trade.instrumentId === id)).units > 0;
  return Object.values(instruments)
    .filter(({ id, kind }) => kind !== 'currency' && (watchlist.includes(id) || isHeld(id)))
    .sort((a, b) => a.symbol.localeCompare(b.symbol, undefined, { numeric: true }));
}

function chosenOthers({ mode, compareWith, ratioWith }: AnalysisOptions, candidates: readonly Instrument[]): Instrument[] {
  if (mode === 'ratio') return candidates.filter(({ id }) => id === ratioWith);
  if (mode !== 'compare') return [];
  return compareWith.flatMap((id) => candidates.find((candidate) => candidate.id === id) ?? []).slice(0, MOST_COMPARED);
}
