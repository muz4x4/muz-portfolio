import {
  AreaSeries, ColorType, createChart, HistogramSeries, LineStyle, TickMarkType, type IChartApi, type ISeriesApi, type Logical, type SingleValueData,
  type AutoscaleInfo, type Time, type UTCTimestamp, type WhitespaceData,
} from 'lightweight-charts';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { fitLabels, highAndLow } from './chartLayout';
import { formatCount } from './format';
import { Icon } from './Icon';
import styles from './PriceChart.module.css';

export interface ChartPoint {
  /** Milliseconds since 1970. */
  time: number;
  price: number;
}

export interface ChartLine {
  points: ChartPoint[];
  colour: string;
}

/** An upright line where money came in or went out. */
export interface ChartFlow {
  time: number;
  isIn: boolean;
  text: string;
}

export interface ChartHandle {
  /** Above 1 shows a shorter time in more detail, below 1 a longer one. */
  zoom(factor: number): void;
}

export interface PriceChartProps {
  ref?: Ref<ChartHandle>;
  label: string;
  /** Names what is shown. The user's zoom is kept while prices change, and dropped when this does. */
  view: string;
  lines: ChartLine[];
  /** A dashed line across the chart, such as the previous close. */
  reference: number | null;
  hasExtremes: boolean;
  hasTimeLines: boolean;
  volumes?: { time: number; volume: number }[] | undefined;
  /** The flows to show, given how much room a day has, so they can be added up when the chart shows years. */
  flowsFor?: ((pixelsPerDay: number) => ChartFlow[]) | undefined;
  /**
   * `days` for one point a day. Otherwise points sit in equal steps this many milliseconds
   * apart, and `frame` can hold space open for hours that have not traded yet.
   */
  step: number | 'days';
  frame: { start: number; end: number } | null;
  /** Shaded background, for the main trading session. */
  shade: { start: number; end: number } | null;
  formatPrice(price: number): string;
}

const GRID = '#7d8398';
const LINE_WIDTH = 3;
const VOLUME_COLOUR = '#7f8cf099';
/** The fewest points to zoom in to. */
const CLOSEST = 5;
const DAY = 86_400_000;
const AREA = { hasVolumes: { top: 0.13, bottom: 0.26 }, plain: { top: 0.13, bottom: 0.13 }, /* Room for the amounts beyond the high and low. */ hasFlows: { top: 0.2, bottom: 0.2 } };

/**
 * A chart of prices over time: a filled line, bright vertical time lines, and labels on the
 * highest and lowest points. Loaded only when a chart is first opened, as the library is large.
 */
export default function PriceChart(props: PriceChartProps) {
  const { ref, lines, reference, hasExtremes, hasTimeLines, volumes, flowsFor, view, step, frame, shade, formatPrice, label } = props;
  const holder = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<'Area'>[]>([]);
  const volumeSeries = useRef<ISeriesApi<'Histogram'> | null>(null);
  const isZoomed = useRef(false);
  const shownView = useRef('');
  const [layout, setLayout] = useState<Layout>(EMPTY_LAYOUT);
  const [inspected, setInspected] = useState<string | null>(null);
  const latest = useRef(props);

  useEffect(() => {
    latest.current = props;
  });

  // Create the chart once.
  useEffect(() => {
    if (!holder.current) return;
    const api = createChart(holder.current, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: 'transparent' },
        textColor: '#b0b4c0',
        fontFamily: "'Figtree Variable', system-ui, sans-serif",
        fontSize: 13,
        // The credit and link that the library's licence asks for are on the help page.
        attributionLogo: false,
      },
      grid: { vertLines: { color: GRID }, horzLines: { visible: false } },
      rightPriceScale: { visible: false, scaleMargins: { top: 0.13, bottom: 0.13 } },
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, minBarSpacing: 0.02, timeVisible: true, tickMarkFormatter: tickLabel },
      crosshair: { horzLine: { visible: false, labelVisible: false }, vertLine: { color: '#fff', labelVisible: false } },
      // Sideways drags move the chart. Up and down ones, and the mouse wheel, still scroll the page.
      handleScroll: { horzTouchDrag: true, pressedMouseMove: true, vertTouchDrag: false, mouseWheel: false },
      handleScale: { pinch: true, mouseWheel: false, axisPressedMouseMove: false, axisDoubleClickReset: false },
    });
    chart.current = api;
    let frameRequest = 0;
    // After the library's own redraw, so the labels use the scale it settled on.
    const place = () => {
      cancelAnimationFrame(frameRequest);
      frameRequest = requestAnimationFrame(() => setLayout(measure(api, series.current, latest.current)));
    };
    api.timeScale().subscribeSizeChange(place);
    api.timeScale().subscribeVisibleLogicalRangeChange((shown) => {
      const count = series.current[0]?.data().length ?? 0;
      isZoomed.current = shown !== null && shown.to - shown.from < count - 2;
      place();
    });
    api.subscribeCrosshairMove(({ time, seriesData }) => {
      const valueOf = (line: ISeriesApi<'Area' | 'Histogram'> | null | undefined) => {
        const data = line && seriesData.get(line);
        return data && 'value' in data ? data : undefined;
      };
      const point = series.current.map(valueOf).find((value) => value !== undefined);
      const volume = valueOf(volumeSeries.current);
      const isOut = time === undefined || !point;
      setInspected(isOut ? null : `${momentLabel(time, latest.current.step)}, ${latest.current.formatPrice(point.value)}${volume ? `, ${formatCount(volume.value)} traded` : ''}`);
    });
    return () => {
      cancelAnimationFrame(frameRequest);
      api.remove();
      chart.current = null;
      series.current = [];
      volumeSeries.current = null;
    };
  }, []);

  useImperativeHandle(ref, () => ({
    zoom(factor) {
      const scale = chart.current?.timeScale();
      const shown = scale?.getVisibleLogicalRange();
      const count = series.current[0]?.data().length ?? 0;
      if (!scale || !shown || count === 0) return;
      const width = Math.max((shown.to - shown.from) / factor, CLOSEST);
      if (width >= count) return scale.fitContent();
      // Zooming keeps the right-hand edge, because the latest prices matter most.
      const to = Math.min(shown.to, count - 0.5);
      scale.setVisibleLogicalRange({ from: Math.max(to - width, -0.5), to: Math.max(to, width - 0.5) });
    },
  }));

  // Redraw when the data changes.
  useEffect(() => {
    const api = chart.current;
    if (!api) return;
    while (series.current.length > lines.length) {
      const extra = series.current.pop();
      if (extra) api.removeSeries(extra);
    }
    const visible = lines.flatMap((line) => line.points.map((point) => point.price));
    const lowest = Math.min(...visible);
    const highest = Math.max(...visible);
    // A reference far away would flatten the line, so then it is left off the chart.
    const isReferenceNear = reference !== null && reference > lowest - (highest - lowest) && reference < highest + (highest - lowest);

    lines.forEach((line, index) => {
      const area = series.current[index] ?? api.addSeries(AreaSeries);
      series.current[index] = area;
      area.applyOptions({
        lineColor: line.colour,
        topColor: `${line.colour}4d`,
        bottomColor: `${line.colour}4d`,
        lineWidth: LINE_WIDTH,
        priceLineVisible: false,
        lastValueVisible: false,
        // Zoomed in, the scale fits what can be seen. Otherwise all the lines share one.
        autoscaleInfoProvider: (original: () => AutoscaleInfo | null) =>
          visible.length === 0 ? null : isZoomed.current ? original() : {
            priceRange: {
              minValue: isReferenceNear ? Math.min(lowest, reference) : lowest,
              maxValue: isReferenceNear ? Math.max(highest, reference) : highest,
            },
          },
      });
      area.setData(toSeriesData(line.points, step, index === 0 ? frame : null));
      area.priceLines().forEach((old) => area.removePriceLine(old));
      if (index === 0 && isReferenceNear) {
        area.createPriceLine({ price: reference, color: '#ffd23f', lineStyle: LineStyle.Dashed, lineWidth: 2, axisLabelVisible: false, title: '' });
      }
    });
    if (volumes && volumes.length > 0) {
      const bars = volumeSeries.current ?? api.addSeries(HistogramSeries, { priceScaleId: 'volume', color: VOLUME_COLOUR, priceLineVisible: false, lastValueVisible: false }, 0);
      volumeSeries.current = bars;
      bars.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      bars.setData(toSeriesData(volumes.map(({ time, volume }) => ({ time, price: volume })), step, null));
    } else if (volumeSeries.current) {
      api.removeSeries(volumeSeries.current);
      volumeSeries.current = null;
    }
    api.applyOptions({
      grid: { vertLines: { visible: hasTimeLines } },
      rightPriceScale: { scaleMargins: volumeSeries.current ? AREA.hasVolumes : flowsFor ? AREA.hasFlows : AREA.plain },
    });
    if (!isZoomed.current || shownView.current !== view) {
      isZoomed.current = false;
      api.timeScale().fitContent();
    }
    shownView.current = view;
    const place = requestAnimationFrame(() => setLayout(measure(api, series.current, latest.current)));
    return () => cancelAnimationFrame(place);
  }, [lines, reference, step, frame, shade, view, volumes, flowsFor, hasExtremes, hasTimeLines]);

  return (
    <div className={styles.frame} role="img" aria-label={label}>
      {layout.shade && <div className={styles.session} style={layout.shade} />}
      <div ref={holder} className={styles.canvas} />
      {layout.flows.map(({ id, x, isIn, text, isOnLeft }) => (
        <div key={id} className={styles.flow} data-direction={isIn ? 'in' : 'out'} data-side={isOnLeft ? 'left' : 'right'} style={{ left: x }}>{text && <span>{text}</span>}</div>
      ))}
      {!inspected && layout.high && <Mark position={layout.high} arrow="down" text={`High ${formatPrice(layout.high.price)}`} />}
      {!inspected && layout.low && <Mark position={layout.low} arrow="up" text={`Low ${formatPrice(layout.low.price)}`} />}
      {inspected && <div className={styles.inspect}>{inspected}</div>}
    </div>
  );
}

interface Position {
  x: number;
  y: number;
  price: number;
  /** The label goes on whichever side has room, so it fits at any width. */
  isOnLeft: boolean;
}

interface Layout {
  high: Position | null;
  low: Position | null;
  shade: { left: number; width: number } | null;
  flows: { id: string; x: number; isIn: boolean; /** Blank where there is no room. */ text: string; isOnLeft: boolean }[];
}

const EMPTY_LAYOUT: Layout = { high: null, low: null, shade: null, flows: [] };

function Mark({ position, arrow, text }: { position: Position; arrow: 'up' | 'down'; text: string }) {
  const { x, y, isOnLeft } = position;
  return (
    <div
      className={styles.mark}
      style={{
        left: x,
        top: arrow === 'down' ? y - 25 : y + 6,
        flexDirection: isOnLeft ? 'row-reverse' : 'row',
        transform: isOnLeft ? 'translateX(calc(-100% + 10px))' : 'translateX(-10px)',
      }}
    >
      <Icon name={arrow} size={13} weight={3.5} />
      <span>{text}</span>
    </div>
  );
}

function measure(api: IChartApi, series: ISeriesApi<'Area'>[], { lines, hasExtremes, flowsFor, shade, step }: PriceChartProps): Layout {
  const scale = api.timeScale();
  const main = series[0];
  const width = scale.width();
  const shown = scale.getVisibleRange();
  if (!main || !shown || width === 0) return EMPTY_LAYOUT;

  const place = (point: ChartPoint): Position | null => {
    const x = scale.timeToCoordinate(chartTime(point.time, step));
    const y = main.priceToCoordinate(point.price);
    return x === null || y === null ? null : { x, y, price: point.price, isOnLeft: x > width / 2 };
  };
  const from = Number(shown.from);
  const to = Number(shown.to);
  const extremes = hasExtremes
    ? highAndLow(lines.flatMap((line) => line.points).filter(({ time }) => chartTime(time, step) >= from && chartTime(time, step) <= to))
    : null;

  /** Nothing may have traded at that very moment, so it takes the nearest point after. */
  const nearest = (time: number): number | null => {
    const index = scale.timeToIndex(chartTime(time, step), true);
    return index === null ? null : scale.logicalToCoordinate(index as unknown as Logical);
  };
  const pixelsPerDay = (width * DAY) / Math.max((to - from) * 1000, DAY);
  const flows = (flowsFor?.(pixelsPerDay) ?? []).flatMap(({ time, isIn, text }, index) => {
    const x = nearest(time);
    return x === null || x < 0 || x > width || chartTime(time, step) < from ? [] : [{ id: `${index} ${time} ${isIn}`, x, isIn, text }];
  });

  const left = shade && scale.timeToCoordinate(chartTime(shade.start, step));
  const right = shade && scale.timeToCoordinate(chartTime(shade.end, step));
  return {
    high: extremes && place(extremes.high),
    low: extremes && place(extremes.low),
    shade: typeof left === 'number' && typeof right === 'number' ? { left: Math.max(left, 0), width: Math.min(right, width) - Math.max(left, 0) } : null,
    flows: [...fitLabels(flows.filter((flow) => flow.isIn), width), ...fitLabels(flows.filter((flow) => !flow.isIn), width)],
  };
}

/**
 * The library shows every time as UTC, so moments are shifted to read as local time.
 * Points are also lined up to equal steps, because the library spaces points evenly.
 */
function chartTime(time: number, step: PriceChartProps['step']): UTCTimestamp {
  const local = time - new Date(time).getTimezoneOffset() * 60_000;
  const size = step === 'days' ? 86_400_000 : step;
  // Daily points are already midnight UTC on their own date.
  const isDate = step === 'days' && time % 86_400_000 === 0;
  return (Math.floor((isDate ? time : local) / size) * (size / 1000)) as UTCTimestamp;
}

function toSeriesData(points: ChartPoint[], step: PriceChartProps['step'], frame: PriceChartProps['frame']) {
  const byTime = new Map<UTCTimestamp, SingleValueData<UTCTimestamp> | WhitespaceData<UTCTimestamp>>();
  if (frame && step !== 'days') {
    for (let time = frame.start; time <= frame.end; time += step) byTime.set(chartTime(time, step), { time: chartTime(time, step) });
  }
  for (const point of points) {
    const time = chartTime(point.time, step);
    byTime.set(time, { time, value: point.price });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

function tickLabel(time: Time, type: TickMarkType): string {
  const date = new Date(Number(time) * 1000);
  const show = (options: Intl.DateTimeFormatOptions) => date.toLocaleString(undefined, { ...options, timeZone: 'UTC' }).replace(/\s(?=[ap]m$)/i, '');
  switch (type) {
    case TickMarkType.Year:
      return show({ year: 'numeric' });
    case TickMarkType.Month:
      return show({ month: 'short' });
    case TickMarkType.DayOfMonth:
      return show({ day: 'numeric', month: 'short' });
    default:
      return date.getUTCMinutes() === 0
        ? show({ hour: 'numeric' })
        : show({ hour: 'numeric', minute: '2-digit' });
  }
}

function momentLabel(time: Time, step: PriceChartProps['step']): string {
  const options: Intl.DateTimeFormatOptions = step === 'days'
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { weekday: 'short', hour: 'numeric', minute: '2-digit' };
  return new Date(Number(time) * 1000).toLocaleString(undefined, { ...options, timeZone: 'UTC' });
}
