import { useCallback, useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { DEFAULT_CHART_OPTIONS, isGold, isIndicator, nameOf, TICKER_PERIODS, tickerPeriod, type ChartSpan, type Instrument, type PricePoint, type Timestamp } from '../../domain';
import { stayAwake } from '../../services';
import { formatPercent, formatTime, Icon, Move, moveColour, Segments } from '../../ui';
import { ChartSwitches } from '../charts/ChartTools';
import { useDayName } from '../describeDay';
import { useApp, useIsOffline, useNow, useQuote, useStore, useWorkspace } from '../hooks';
import { PriceAge } from '../PriceAge';
import { goBack } from '../router';
import { showPrice, showPriceMove } from '../showPrice';
import { OFFERED, StockChart } from '../stock/StockChart';
import { ExtendedPrice } from '../stock/StockScreen';
import { useChart } from '../stock/useChart';
import { ChangingPrice } from './ChangingPrice';
import styles from './ticker.module.css';

const BUTTONS_SHOWN_FOR = 5_000;
/** Prices that start this much later than the period began don't cover it. */
const LATE_START = 5 * 60_000;

/** Where the picture sits each minute, in pixels, so a screen left on for hours isn't marked by it. */
const SHIFTS = [[0, 0], [5, 3], [8, 0], [5, -3], [0, -5], [-5, -3], [-8, 0], [-5, 3]] as const;

/** One ticker in large letters, with its price and chart. It stays on, and shows nothing the user holds. */
export function TickerScreen({ instrument }: { instrument: Instrument }) {
  const app = useApp();
  const { value: range, name: periodName } = tickerPeriod(useStore(app.tickerPeriods)[instrument.id]);
  const [areButtonsShown, showButtons] = useShownForAWhile();
  const quote = useQuote(instrument.id);
  const day = useDayName(instrument, quote);
  const state = useChart(instrument, range, { hidesHolding: true });
  const [areOptionsOpen, setAreOptionsOpen] = useState(false);
  const [resets, setResets] = useState(0);
  const optionsId = useId();
  const isAwake = useStayAwake();
  const isOffline = useIsOffline();
  const isDemo = useWorkspace().mode === 'demo';
  const now = useNow(60_000);
  const minute = Math.floor(now / 60_000);
  const { symbol, kind } = instrument;
  const name = nameOf(instrument);
  const { change, changeBase } = state.chart;
  const code = isGold(instrument) ? name : symbol;
  const letters = quote ? showPrice(instrument, quote.price, { hasCents: true }).replace('US$', '$').length : 12;
  const [x, y] = SHIFTS[minute % SHIFTS.length] ?? [0, 0];

  return (
    <main className={styles.screen} aria-label={`${name}, full screen`} onPointerDown={showButtons}>
      <div className={styles.picture} style={{ transform: `translate(${x}px, ${y}px)` }}>
        <header className={styles.header}>
          <h1 style={{ '--letters': code.length } as CSSProperties}>{code}</h1>
          <div className={styles.corner}>
            <button type="button" className={styles.minimise} onClick={goBack}><Icon name="shrink" size={18} weight={2.5} /> Minimise</button>
            {isDemo && <span className={styles.demo}>Demo</span>}
          </div>
        </header>
        <div className={styles.price} style={{ '--letters': letters } as CSSProperties}>{quote ? <ChangingPrice instrument={instrument} price={quote.price} /> : 'No price yet'}</div>
        <div className={styles.change}>
          <Move direction={moveColour(change)}>
            {change !== null && changeBase !== null && (
              <>{showPriceMove(instrument, change)} ({formatPercent((change / changeBase) * 100)}) {sinceWhen(range, range === '1D' ? day : periodName, state.chart.points, now)}</>
            )}
          </Move>
          <span className={styles.age}>{isOffline ? 'Offline. ' : ''}{quote && <PriceAge kind={kind} quote={quote} />}</span>
        </div>
        {kind === 'stock' && !isIndicator(instrument) && quote && <ExtendedPrice instrument={instrument} quote={quote} />}
        <div className={styles.chart}><StockChart key={resets} instrument={instrument} range={range} state={state} isTicker /></div>
        <div className={styles.periods} data-shown={areButtonsShown} onFocus={showButtons}>
          <Segments label="Period" options={TICKER_PERIODS} value={range} onChange={(period) => app.setTickerPeriod(instrument.id, period)} />
          <button type="button" className={styles.optionsButton} aria-label="Show or hide" aria-expanded={areOptionsOpen} aria-controls={optionsId} onClick={() => setAreOptionsOpen(!areOptionsOpen)}>
            <Icon name="sliders" size={20} weight={2.5} /><span>Show or hide</span>
          </button>
          {areOptionsOpen && (
            <div id={optionsId} className={styles.options} role="group" aria-label="Shown on charts">
              <ChartSwitches offered={OFFERED} />
              <button type="button" onClick={() => { app.setChartOptions(DEFAULT_CHART_OPTIONS); setResets(resets + 1); }}>Reset</button>
            </div>
          )}
        </div>
        {isAwake === false && (
          <p className={styles.note} role="status">This device may turn its screen off by itself. An iPhone or iPad needs version 18.4 or later, with Low Power Mode off. Or set Auto-Lock to Never in its settings.</p>
        )}
      </div>
    </main>
  );
}

/** Says when the prices start if they don't reach back the whole period, as when the app has only just opened. */
function sinceWhen(range: ChartSpan, name: string, [first]: readonly PricePoint[], now: Timestamp): string {
  const hours = range === '1H' ? 1 : range === '4H' ? 4 : null;
  return hours && first && first.time > now - hours * 3_600_000 + LATE_START ? `since ${formatTime(first.time)}` : name;
}

/** True for a few seconds after each touch, so the buttons don't clutter a screen left on. */
function useShownForAWhile(): [boolean, () => void] {
  const [isShown, setIsShown] = useState(true);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const hideLater = useCallback(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setIsShown(false), BUTTONS_SHOWN_FOR);
  }, []);
  useEffect(() => {
    hideLater();
    return () => clearTimeout(timer.current);
  }, [hideLater]);
  const show = useCallback(() => {
    setIsShown(true);
    hideLater();
  }, [hideLater]);
  return [isShown, show];
}

/** Whether the screen is being kept on. Null until the device has answered. */
function useStayAwake(): boolean | null {
  const [isAwake, setIsAwake] = useState<boolean | null>(null);
  useEffect(() => stayAwake(setIsAwake), []);
  return isAwake;
}
