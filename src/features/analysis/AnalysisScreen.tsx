import { useId, useMemo, useRef, useState } from 'react';
import {
  ANALYSIS_RANGES, closeOn, DEFAULT_ANALYSIS_SWITCHES, isIndicator, MOST_COMPARED, nameOf, positionOf, pricePeriod, tradesOf, type AnalysisMode, type AnalysisOptions,
  type Instrument, type Portfolio, type Range,
} from '../../domain';
import { Amounts, formatPercent, Move, moveColour, Segments } from '../../ui';
import type { ChartHandle } from '../../ui/chartSetup';
import { describePeriod } from '../describeDay';
import { useApp, usePortfolio, useStore, useToday, useWorkspace } from '../hooks';
import { RangePicker } from '../RangePicker';
import { goBack } from '../router';
import { showPrice } from '../showPrice';
import { EmptyReason } from '../stock/StockChart';
import styles from './analysis.module.css';
import { Mode, type ModeProps } from './AnalysisModes';
import { OptionsPanel } from './OptionsPanel';
import { useDailyPrices, type DailyPrices } from './useDailyPrices';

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

  const trades = useMemo(() => tradesOf(portfolio, instrument.id), [portfolio, instrument.id]);
  const candidates = useMemo(() => followed(portfolio).filter(({ id }) => id !== instrument.id), [portfolio, instrument.id]);
  const needsOthers = (mode: AnalysisMode) => (mode === 'compare' || mode === 'ratio') && chosenOthers({ ...options, mode }, candidates).length === 0;
  const needsChoice = needsOthers(options.mode);
  const [isPanelOpen, setIsPanelOpen] = useState(needsChoice);
  const instruments = useMemo(() => [instrument, ...chosenOthers(options, candidates)], [instrument, options, candidates]);
  // In this one's own currency, whatever it is compared with.
  const prices = useDailyPrices(instruments, instrument.currency);
  const { days } = prices[0] ?? { days: [] };

  const period = pricePeriod(range, today, days[0]?.date) ?? { from: today, since: null };
  const firstTrade = trades.reduce<string | null>((first, { date }) => (first === null || date < first ? date : first), null);
  // What is held has no value before the first trade, so the change beside that chart starts there too.
  const { from, since } = options.mode === 'holding' && firstTrade !== null && firstTrade > period.from ? { from: firstTrade, since: firstTrade } : period;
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
          <h1>{instrument.kind === 'stock' && !isIndicator(instrument) ? instrument.symbol : nameOf(instrument)}</h1>
          <PriceNow instrument={instrument} prices={prices[0]} from={from} since={describePeriod(range, since)} />
          <DemoTag />
        </header>
        <Segments label="What to look at" options={MODES} value={options.mode} onChange={changeMode} />
      </div>

      <div className={styles.body} data-panel={isPanelShown || undefined}>
        {days.length < 2
          ? <div className={styles.empty}><EmptyReason instrument={instrument} isLoading={false} /></div>
          : <Mode {...mode} />}
        {isPanelShown && <aside id={panelId} className={styles.panel} aria-label="Chart options"><OptionsPanel candidates={candidates} hasTrades={trades.length > 0} /></aside>}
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
function followed(portfolio: Portfolio): Instrument[] {
  return Object.values(portfolio.instruments)
    .filter(({ id, kind }) => kind !== 'currency' && (portfolio.watchlist.includes(id) || positionOf(portfolio, id).units > 0))
    .sort((a, b) => a.symbol.localeCompare(b.symbol, undefined, { numeric: true }));
}

function chosenOthers({ mode, compareWith, ratioWith }: AnalysisOptions, candidates: readonly Instrument[]): Instrument[] {
  if (mode === 'ratio') return candidates.filter(({ id }) => id === ratioWith);
  if (mode !== 'compare') return [];
  return compareWith.flatMap((id) => candidates.find((candidate) => candidate.id === id) ?? []).slice(0, MOST_COMPARED);
}
