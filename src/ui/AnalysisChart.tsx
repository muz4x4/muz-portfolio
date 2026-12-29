import { createChart, createSeriesMarkers, LineStyle, type IChartApi, type ISeriesMarkersPluginApi, type Logical, type SeriesMarkerShape, type Time } from 'lightweight-charts';
import { useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { AlertLine } from './AlertLine';
import styles from './AnalysisChart.module.css';
import { chartTime, dateOf, lastDate, mainValueOn } from './analysisChartData';
import type { AnalysisChartProps, ChartMarkLook } from './analysisChartTypes';
import { drawSeries, type AnySeries, type MainSeries } from './analysisSeries';
import { CHART_LOOK, zoomChart } from './chartSetup';

export type { AnalysisChartProps, AnalysisLine, ChartCandle, ChartDay, ChartMarkLook } from './analysisChartTypes';

const MARKS: Record<ChartMarkLook, { position: 'aboveBar' | 'belowBar'; shape: SeriesMarkerShape; color: string }> = {
  buy: { position: 'belowBar', shape: 'arrowUp', color: '#5ad7ff' },
  sell: { position: 'aboveBar', shape: 'arrowDown', color: '#ff9f45' },
  held: { position: 'belowBar', shape: 'circle', color: '#c5f04a' },
};
/** How far a finger can miss a mark by. */
const REACH = 26;
const MARGINS = { hasVolumes: { top: 0.1, bottom: 0.24 }, plain: { top: 0.1, bottom: 0.1 } };

/**
 * The full-screen chart for one stock: daily values only, with a scale, extra lines, marks for
 * trades and alert lines to drag. It draws what it is given and works nothing out.
 */
export default function AnalysisChart(props: AnalysisChartProps) {
  const { ref, label, view, from, candles, lines, volumes, strength, levels, marks, selected, alerts, formatValue, onMoveAlert, onRemoveAlert } = props;
  const holder = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const drawn = useRef(new Map<string, { series: AnySeries; data: unknown }>());
  const markers = useRef<{ on: MainSeries; plugin: ISeriesMarkersPluginApi<Time> } | null>(null);
  const main = useRef<MainSeries | null>(null);
  const shownView = useRef('');
  const latest = useRef(props);
  const [scale, setScale] = useState<Scale>({ height: 0, right: 0, spots: [] });

  useEffect(() => {
    latest.current = props;
  });

  const measure = useCallback(() => {
    const series = main.current;
    const height = chart.current?.panes()[0]?.getHeight() ?? 0;
    setScale({ height, right: series?.priceScale().width() ?? 0, spots: latest.current.alerts.map(({ price }) => series?.priceToCoordinate(price) ?? null) });
  }, []);

  /** Crosses the lines on the main line, not on whichever average or band is nearest the finger. */
  const crossAt = useCallback((time: Time) => {
    if (main.current) chart.current?.setCrosshairPosition(mainValueOn(latest.current, dateOf(time)) ?? 0, time, main.current);
  }, []);

  /** The library keeps the upright line at a spot on the screen, so it is put back on its day. */
  const pointToSelected = useCallback(() => {
    const { selected: day } = latest.current;
    if (!day || !main.current) return;
    crossAt(chartTime(day));
    // Placing the line doesn't report a move, so say which day it is on.
    latest.current.onInspect(day);
  }, [crossAt]);

  // Create the chart once.
  useEffect(() => {
    if (!holder.current) return;
    const series = drawn.current;
    const api = createChart(holder.current, {
      ...CHART_LOOK,
      layout: { ...CHART_LOOK.layout, panes: { separatorColor: '#4a4e5d', enableResize: false } },
      grid: { vertLines: { color: '#3a3d49' }, horzLines: { color: '#2c2e38' } },
      rightPriceScale: { borderVisible: false },
      timeScale: { ...CHART_LOOK.timeScale, lockVisibleTimeRangeOnResize: true },
    });
    chart.current = api;
    let frame = 0;
    // After the library's own redraw, so alert lines use the scale it settled on.
    const place = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };
    api.timeScale().subscribeSizeChange(() => {
      place();
      requestAnimationFrame(pointToSelected);
    });
    api.timeScale().subscribeVisibleLogicalRangeChange(place);
    api.subscribeCrosshairMove(({ time }) => {
      if (time !== undefined) crossAt(time);
      latest.current.onInspect(time === undefined ? null : dateOf(time));
    });
    api.subscribeClick(({ point, time }) => {
      if (!point) return;
      const { marks: shown, onTap } = latest.current;
      let nearest: { date: string; away: number } | null = null;
      for (const { date } of shown) {
        const x = api.timeScale().timeToCoordinate(chartTime(date));
        if (x === null) continue;
        const away = Math.abs(x - point.x);
        if (away <= REACH && away < (nearest?.away ?? Infinity)) nearest = { date, away };
      }
      // A tap leaves the lines where it was made, since a finger can't hover.
      if (time !== undefined && main.current) {
        crossAt(time);
        latest.current.onInspect(dateOf(time));
      }
      onTap(nearest?.date ?? null);
    });
    return () => {
      cancelAnimationFrame(frame);
      api.remove();
      chart.current = null;
      main.current = null;
      markers.current = null;
      series.clear();
      shownView.current = '';
    };
  }, [measure, pointToSelected, crossAt]);

  useEffect(pointToSelected, [selected, pointToSelected]);

  useImperativeHandle(ref, () => ({
    zoom(factor) {
      const last = lastDate(latest.current);
      const index = last && chart.current?.timeScale().timeToIndex(chartTime(last), true);
      if (chart.current && typeof index === 'number') zoomChart(chart.current, factor, index + 1);
    },
  }));

  // Draw what changed. A live price replaces only the lines it is part of.
  useEffect(() => {
    const api = chart.current;
    if (!api) return;
    const mainSeries = drawSeries(api, { drawn: drawn.current, markers, latest }, latest.current);
    const [top, below] = api.panes();
    top?.setStretchFactor(3);
    below?.setStretchFactor(1);

    main.current = mainSeries;
    if (mainSeries) {
      mainSeries.priceScale().applyOptions({ scaleMargins: volumes ? MARGINS.hasVolumes : MARGINS.plain });
      if (markers.current?.on !== mainSeries) {
        markers.current?.plugin.detach();
        markers.current = { on: mainSeries, plugin: createSeriesMarkers<Time>(mainSeries) };
      }
      markers.current.plugin.setMarkers(marks.map(({ date, look }) => ({ time: chartTime(date), size: 1.6, ...MARKS[look] })));
      for (const line of mainSeries.priceLines()) mainSeries.removePriceLine(line);
      for (const { value, colour, text } of levels) {
        mainSeries.createPriceLine({ price: value, color: colour, lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: false, title: text });
      }
    }

    const last = lastDate({ candles, lines });
    if (shownView.current !== view && last) {
      const time = api.timeScale();
      const start = time.timeToIndex(chartTime(from), true) ?? 0;
      const end = time.timeToIndex(chartTime(last), true) ?? 0;
      time.setVisibleLogicalRange({ from: start as unknown as Logical, to: (end + 0.5) as Logical });
      shownView.current = view;
    }
    const frame = requestAnimationFrame(measure);
    return () => cancelAnimationFrame(frame);
  }, [candles, lines, volumes, strength, levels, marks, alerts, view, from, formatValue, measure]);

  return (
    <div className={styles.frame} role="group" aria-label={label}>
      <div ref={holder} className={styles.canvas} />
      {alerts.map((alert, index) => (
        <AlertLine
          key={alert.id} price={alert.price} y={scale.spots[index] ?? null} height={scale.height} right={scale.right} formatPrice={formatValue}
          priceAt={(y) => main.current?.coordinateToPrice(y) ?? null}
          onMove={(price) => onMoveAlert(alert.id, price)} onRemove={() => onRemoveAlert(alert.id)}
        />
      ))}
    </div>
  );
}

/** Where each alert falls, in the same order. Null before the chart is ready. */
interface Scale {
  height: number;
  /** The width of the scale on the right, which alert lines stop short of. */
  right: number;
  spots: (number | null)[];
}
