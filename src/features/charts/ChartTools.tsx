import { useId, useState, type RefObject } from 'react';
import { DEFAULT_CHART_OPTIONS, type ChartOptions } from '../../domain';
import type { ChartHandle } from '../../ui/PriceChart';
import { useApp, useStore } from '../hooks';
import styles from './charts.module.css';

const NAMES: Record<keyof ChartOptions, string> = {
  flows: 'Cash in and out',
  dividends: 'Dividends',
  volumes: 'Volume',
  extremes: 'High and low',
  reference: 'Dashed line',
  timeLines: 'Time lines',
};

const STEP = 1.8;

/** Zoom buttons, and switches for what the chart shows. Every chart shares the switches, and the device remembers them. */
export function ChartTools({ chart, offered, onReset }: { chart: RefObject<ChartHandle | null>; offered: readonly (keyof ChartOptions)[]; onReset(): void }) {
  const app = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const id = useId();

  return (
    <>
      <div className={styles.tools}>
        <button type="button" aria-label="Zoom out" onClick={() => chart.current?.zoom(1 / STEP)}>−</button>
        <button type="button" aria-label="Zoom in" onClick={() => chart.current?.zoom(STEP)}>+</button>
        <button type="button" aria-expanded={isOpen} aria-controls={id} onClick={() => setIsOpen(!isOpen)}>Show or hide</button>
        <button type="button" onClick={() => { app.setChartOptions(DEFAULT_CHART_OPTIONS); onReset(); }}>Reset</button>
      </div>
      {isOpen && <div id={id} className={styles.options} role="group" aria-label="Shown on charts"><ChartSwitches offered={offered} /></div>}
    </>
  );
}

/** One button for each part of a chart, white while it is shown. */
export function ChartSwitches({ offered }: { offered: readonly (keyof ChartOptions)[] }) {
  const app = useApp();
  const options = useStore(app.chartOptions);
  return offered.map((name) => (
    <button key={name} type="button" aria-pressed={options[name]} onClick={() => app.setChartOptions({ ...options, [name]: !options[name] })}>{NAMES[name]}</button>
  ));
}
