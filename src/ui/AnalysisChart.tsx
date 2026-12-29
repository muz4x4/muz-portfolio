import {
  AreaSeries, CandlestickSeries, createChart, createSeriesMarkers, HistogramSeries, LineSeries, LineStyle, LineType, type AutoscaleInfo,
  type IChartApi, type ISeriesApi, type ISeriesMarkersPluginApi, type Logical, type SeriesMarkerShape, type Time, type UTCTimestamp,
} from 'lightweight-charts';
import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { AlertLine } from './AlertLine';
import styles from './AnalysisChart.module.css';
import { widenToNear } from './chartLayout';
import { CHART_LOOK, DOT, VOLUME_COLOUR, zoomChart, type ChartHandle } from './chartSetup';

export interface ChartDay {
  /** Such as `2026-01-31`. */
  date: string;
  value: number;
}

export interface ChartCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface AnalysisLine {
  id: string;
  colour: string;
  look: 'filled' | 'solid' | 'thin' | 'dashed' | 'steps';
  values: readonly ChartDay[];
  /** Stretches the scale only when it is near. Otherwise the line may be off the chart. */
  isOptional?: boolean;
}

export type ChartMarkLook = 'buy' | 'sell' | 'held';

export interface AnalysisChartProps {
  ref?: Ref<ChartHandle>;
  label: string;
  /** Names what is shown. The user's zoom is kept until this changes. */
  view: string;
  /** The first day in view to begin with. Earlier days are there to drag back to. */
  from: string;
  /** Drawn as the main line, when given. */
  candles: readonly ChartCandle[] | null;
  /** The first is the main line, unless there are candles. */
  lines: readonly AnalysisLine[];
  volumes: readonly ChartDay[] | null;
  /** RSI, in its own strip below. */
  strength: { values: readonly ChartDay[]; levels: readonly number[]; colour: string } | null;
  /** Level lines, such as an average. */
  levels: readonly { value: number; colour: string; text: string }[];
  marks: readonly { date: string; look: ChartMarkLook }[];
  /** The marked day that is open, which keeps the upright line. */
  selected: string | null;
  alerts: readonly { id: string; price: number }[];
  formatValue(value: number): string;
  onMoveAlert(id: string, price: number): void;
  onRemoveAlert(id: string): void;
  /** The day under the finger or mouse, or null once it leaves. */
  onInspect(date: string | null): void;
  /** A tap. `mark` is the day of the nearest mark, if one is close. */
  onTap(mark: string | null): void;
}

type MainSeries = ISeriesApi<'Area'> | ISeriesApi<'Line'> | ISeriesApi<'Candlestick'>;
type AnySeries = MainSeries | ISeriesApi<'Histogram'>;
type Data = Parameters<AnySeries['setData']>[0];

const UP = '#45e397';
const DOWN = '#ff8278';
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
    const wanted = new Set<string>();

    function draw<T extends AnySeries>(id: string, source: unknown, create: () => T, data: () => Data): T {
      wanted.add(id);
      const known = drawn.current.get(id);
      const series = (known?.series as T | undefined) ?? create();
      if (known?.data !== source) series.setData(data() as never);
      drawn.current.set(id, { series, data: source });
      return series;
    }

    const quiet = { priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false };
    const priceFormat = { type: 'custom' as const, minMove: 0.0001, formatter: (value: number) => latest.current.formatValue(value) };
    /** The main line sets the scale, stretched to take in whatever else is near. */
    const autoscaleInfoProvider = (original: () => AutoscaleInfo | null) => {
      const own = original();
      if (!own?.priceRange) return own;
      const shown = api.timeScale().getVisibleRange();
      const { lines: all, alerts: alertLines, levels: levelLines } = latest.current;
      const optional = all.filter((line) => line.isOptional).flatMap(({ values }) => (shown ? valuesIn(values, Number(shown.from), Number(shown.to)) : []));
      const others = [...optional, ...alertLines.map(({ price }) => price), ...levelLines.map(({ value }) => value)];
      // The library also asks for room for the marks, which on a small chart squashes the line. The margins are enough.
      return { priceRange: widenToNear(own.priceRange, others) };
    };

    let mainSeries: MainSeries | null = null;
    if (candles) {
      mainSeries = draw('candles', candles, () => api.addSeries(CandlestickSeries, {
        upColor: UP, wickUpColor: UP, downColor: DOWN, wickDownColor: DOWN, borderVisible: false, priceLineVisible: false, priceFormat, autoscaleInfoProvider,
      }), () => candles.map(({ date, open, high, low, close }) => ({ time: chartTime(date), open, high, low, close })));
    }
    for (const [index, { id, colour, look, values, isOptional }] of lines.entries()) {
      const isMain = index === 0 && !candles;
      const scaling = isMain ? { autoscaleInfoProvider } : isOptional ? { autoscaleInfoProvider: () => null } : {};
      const options = { ...quiet, priceFormat, ...scaling, ...(isMain && { lastValueVisible: true }), ...((isMain || look === 'solid') && DOT) };
      const series: ISeriesApi<'Area'> | ISeriesApi<'Line'> = look === 'filled'
        ? draw(id, values, () => api.addSeries(AreaSeries, { ...options, lineWidth: 3 }), () => lineData(values))
        : draw(id, values, () => api.addSeries(LineSeries, {
          ...options,
          lineWidth: look === 'solid' ? 3 : 2,
          lineStyle: look === 'solid' || look === 'thin' ? LineStyle.Solid : LineStyle.Dashed,
          lineType: look === 'steps' ? LineType.WithSteps : LineType.Simple,
        }), () => lineData(values));
      if (look === 'filled') series.applyOptions({ lineColor: colour, topColor: `${colour}40`, bottomColor: `${colour}0d` });
      else series.applyOptions({ color: colour });
      if (isMain) mainSeries = series;
    }
    if (volumes) {
      const bars = draw('volumes', volumes, () => api.addSeries(HistogramSeries, { ...quiet, priceScaleId: 'volumes', color: VOLUME_COLOUR }), () => lineData(volumes));
      bars.priceScale().applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    }
    if (strength) {
      const isNew = !drawn.current.has('strength');
      const line = draw('strength', strength.values, () => api.addSeries(LineSeries, {
        ...quiet, color: strength.colour, lineWidth: 2, priceFormat: { type: 'custom', minMove: 1, formatter: (value: number) => (strength.levels.includes(Math.round(value)) ? String(Math.round(value)) : '') },
        autoscaleInfoProvider: () => ({ priceRange: { minValue: 5, maxValue: 95 } }),
      }, 1), () => lineData(strength.values));
      if (isNew) {
        line.priceScale().applyOptions({ scaleMargins: { top: 0.02, bottom: 0.02 } });
        strength.levels.forEach((price) => line.createPriceLine({ price, color: '#b0b4c0', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: '' }));
      }
    }

    for (const [id, { series }] of drawn.current) {
      if (wanted.has(id)) continue;
      if (markers.current?.on === series) markers.current = null;
      api.removeSeries(series);
      drawn.current.delete(id);
    }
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

function chartTime(date: string): UTCTimestamp {
  return (Date.parse(`${date}T00:00:00Z`) / 1000) as UTCTimestamp;
}

function dateOf(time: Time): string {
  return new Date(Number(time) * 1000).toISOString().slice(0, 10);
}

function lineData(values: readonly ChartDay[]) {
  return values.map(({ date, value }) => ({ time: chartTime(date), value }));
}

/** The highest and lowest values between two moments, which is all a scale needs. */
function valuesIn(values: readonly ChartDay[], from: number, to: number): number[] {
  const inView = values.filter(({ date }) => chartTime(date) >= from && chartTime(date) <= to).map(({ value }) => value);
  return inView.length === 0 ? [] : [Math.min(...inView), Math.max(...inView)];
}

function mainValueOn({ candles, lines }: Pick<AnalysisChartProps, 'candles' | 'lines'>, date: string): number | undefined {
  return candles ? candles.find((day) => day.date === date)?.close : lines[0]?.values.find((day) => day.date === date)?.value;
}

function lastDate({ candles, lines }: Pick<AnalysisChartProps, 'candles' | 'lines'>): string | null {
  return (candles ?? lines[0]?.values)?.at(-1)?.date ?? null;
}
