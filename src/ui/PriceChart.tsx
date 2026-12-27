import {
  AreaSeries, ColorType, createChart, LineStyle, TickMarkType, type IChartApi, type ISeriesApi, type SingleValueData,
  type Time, type UTCTimestamp, type WhitespaceData,
} from 'lightweight-charts';
import { useEffect, useRef, useState } from 'react';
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

export interface PriceChartProps {
  label: string;
  lines: ChartLine[];
  /** A dashed line across the chart, such as the previous close. */
  reference: number | null;
  high: ChartPoint | null;
  low: ChartPoint | null;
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
const LOCALE = 'en-AU';

/**
 * A chart of prices over time: a filled line, bright vertical time lines, and labels on the
 * highest and lowest points. Loaded only when a chart is first opened, as the library is large.
 */
export default function PriceChart(props: PriceChartProps) {
  const { lines, reference, high, low, step, frame, shade, formatPrice, label } = props;
  const holder = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<'Area'>[]>([]);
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
      timeScale: { borderVisible: false, fixLeftEdge: true, fixRightEdge: true, timeVisible: true, tickMarkFormatter: tickLabel },
      crosshair: { horzLine: { visible: false, labelVisible: false }, vertLine: { color: '#fff', labelVisible: false } },
      handleScroll: false,
      handleScale: false,
    });
    chart.current = api;
    const place = () => setLayout(measure(api, series.current, latest.current));
    api.timeScale().subscribeSizeChange(place);
    api.subscribeCrosshairMove(({ time, seriesData }) => {
      const point = [...seriesData.values()].find((value): value is SingleValueData<Time> => 'value' in value);
      const isOut = time === undefined || !point;
      setInspected(isOut ? null : `${momentLabel(time, latest.current.step)}, ${latest.current.formatPrice(point.value)}`);
    });
    return () => {
      api.remove();
      chart.current = null;
      series.current = [];
    };
  }, []);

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
        autoscaleInfoProvider: () =>
          visible.length === 0 ? null : {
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
    api.timeScale().fitContent();
    const place = requestAnimationFrame(() => setLayout(measure(api, series.current, latest.current)));
    return () => cancelAnimationFrame(place);
  }, [lines, reference, step, frame, shade, high, low]);

  return (
    <div className={styles.frame} role="img" aria-label={label}>
      {layout.shade && <div className={styles.session} style={layout.shade} />}
      <div ref={holder} className={styles.canvas} />
      {!inspected && high && layout.high && <Mark position={layout.high} arrow="down" text={`High ${formatPrice(high.price)}`} />}
      {!inspected && low && layout.low && <Mark position={layout.low} arrow="up" text={`Low ${formatPrice(low.price)}`} />}
      {inspected && <div className={styles.inspect}>{inspected}</div>}
    </div>
  );
}

interface Position {
  x: number;
  y: number;
  /** The label goes on whichever side has room, so it fits at any width. */
  isOnLeft: boolean;
}

interface Layout {
  high: Position | null;
  low: Position | null;
  shade: { left: number; width: number } | null;
}

const EMPTY_LAYOUT: Layout = { high: null, low: null, shade: null };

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

function measure(api: IChartApi, series: ISeriesApi<'Area'>[], { high, low, shade, step }: PriceChartProps): Layout {
  const scale = api.timeScale();
  const main = series[0];
  const width = scale.width();
  const place = (point: ChartPoint | null): Position | null => {
    if (!point || !main) return null;
    const x = scale.timeToCoordinate(chartTime(point.time, step));
    const y = main.priceToCoordinate(point.price);
    return x === null || y === null ? null : { x, y, isOnLeft: x > width / 2 };
  };
  const left = shade && scale.timeToCoordinate(chartTime(shade.start, step));
  const right = shade && scale.timeToCoordinate(chartTime(shade.end, step));
  return {
    high: place(high),
    low: place(low),
    shade: typeof left === 'number' && typeof right === 'number' ? { left, width: right - left } : null,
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
  const show = (options: Intl.DateTimeFormatOptions) => date.toLocaleString(LOCALE, { ...options, timeZone: 'UTC' });
  switch (type) {
    case TickMarkType.Year:
      return show({ year: 'numeric' });
    case TickMarkType.Month:
      return show({ month: 'short' });
    case TickMarkType.DayOfMonth:
      return show({ day: 'numeric', month: 'short' });
    default:
      return date.getUTCMinutes() === 0
        ? show({ hour: 'numeric' }).replace(' ', '')
        : show({ hour: 'numeric', minute: '2-digit' }).replace(' ', '');
  }
}

function momentLabel(time: Time, step: PriceChartProps['step']): string {
  const options: Intl.DateTimeFormatOptions = step === 'days'
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { weekday: 'short', hour: 'numeric', minute: '2-digit' };
  return new Date(Number(time) * 1000).toLocaleString(LOCALE, { ...options, timeZone: 'UTC' });
}
