import { useEffect, useState, type CSSProperties } from 'react';
import { isStockInHome, RANGE_NAMES, type Instrument } from '../../domain';
import { stayAwake } from '../../services';
import { formatMove, formatPercent, Icon, Move, moveColour } from '../../ui';
import { currencySymbol } from '../currencySymbol';
import { useApp, useIsOffline, useNow, useQuote, useStore, useWorkspace } from '../hooks';
import { PriceAge } from '../PriceAge';
import { goBack } from '../router';
import { showPrice } from '../showPrice';
import { StockChart } from '../stock/StockChart';
import { ExtendedPrice } from '../stock/StockScreen';
import { useChart } from '../stock/useChart';
import styles from './ticker.module.css';

/** Where the picture sits each minute, in pixels, so a screen left on for hours isn't marked by it. */
const SHIFTS = [[0, 0], [5, 3], [8, 0], [5, -3], [0, -5], [-5, -3], [-8, 0], [-5, 3]] as const;

/** One price, as large as the screen allows, with its chart. It stays on, and shows nothing the user holds. */
export function TickerScreen({ instrument }: { instrument: Instrument }) {
  const range = useStore(useApp().range);
  const quote = useQuote(instrument.id);
  const state = useChart(instrument, range);
  const isAwake = useStayAwake();
  const isOffline = useIsOffline();
  const isDemo = useWorkspace().mode === 'demo';
  const minute = Math.floor(useNow(60_000) / 60_000);
  const { name, symbol, kind, currency } = instrument;
  const { change, changeBase } = state.chart;
  const price = quote ? showPrice(instrument, quote.price) : 'No price yet';
  const [x, y] = SHIFTS[minute % SHIFTS.length] ?? [0, 0];

  return (
    <main className={styles.screen} aria-label={`${name}, full screen`}>
      <div className={styles.picture} style={{ transform: `translate(${x}px, ${y}px)` }}>
        <header className={styles.header}>
          <h1>{kind === 'stock' ? symbol : name}{(kind === 'crypto' || isStockInHome(instrument)) && <small> in {currencySymbol(currency)}</small>}</h1>
          {isDemo && <span className={styles.demo}>Demo</span>}
          <button type="button" className={styles.minimise} onClick={goBack}><Icon name="shrink" size={18} weight={2.5} /> Minimise</button>
        </header>
        {/* The price grows to the width it needs, so a dear coin still fits a phone. */}
        <div className={styles.price} style={{ '--letters': price.length } as CSSProperties}>{price}</div>
        <div className={styles.change}>
          <Move direction={moveColour(change)}>
            {change !== null && changeBase !== null && (
              <>{formatMove(change, { decimals: kind === 'currency' ? 4 : 2, symbol: kind === 'currency' ? '' : currencySymbol(currency) })} ({formatPercent((change / changeBase) * 100)}) {range === 'ALL' ? 'since records start' : RANGE_NAMES[range]}</>
            )}
          </Move>
          <span className={styles.age}>{isOffline ? 'Offline. ' : ''}{quote && <PriceAge kind={kind} quote={quote} />}</span>
        </div>
        {kind === 'stock' && quote && <ExtendedPrice instrument={instrument} quote={quote} />}
        <div className={styles.chart}><StockChart instrument={instrument} range={range} state={state} isTicker /></div>
        {isAwake === false && (
          <p className={styles.note} role="status">This device may turn its screen off by itself. An iPhone or iPad needs version 18.4 or later, with Low Power Mode off. Or set Auto-Lock to Never in its settings.</p>
        )}
      </div>
    </main>
  );
}

/** Whether the screen is being kept on. Null until the device has answered. */
function useStayAwake(): boolean | null {
  const [isAwake, setIsAwake] = useState<boolean | null>(null);
  useEffect(() => stayAwake(setIsAwake), []);
  return isAwake;
}
