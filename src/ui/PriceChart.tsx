import {
  AreaSeries, createChart, HistogramSeries, LineStyle, type IChartApi, type ISeriesApi, type Logical, type SingleValueData,
  type AutoscaleInfo, type Time, type UTCTimestamp,
} from 'lightweight-charts';
import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react';
import { Amounts } from './Amounts';
import { fitLabels, highAndLow, isNear, lengthOf, placeLabel, type Box } from './chartLayout';
import { CHART_LOOK, DOT, VOLUME_COLOUR, zoomChart, type ChartHandle } from './chartSetup';
import { formatCount } from './format';
import { Icon } from './Icon';
import styles from './PriceChart.module.css';

export type { ChartHandle } from './chartSetup';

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

export interface PriceChartProps {
  ref?: Ref<ChartHandle>;
  label: string;
  /** Names what is shown. The user's zoom is kept while prices change, and dropped when this does. */
  view: string;
  lines: ChartLine[];
  /** A dashed line across the chart, such as the previous close. */
  reference: number | null;
  /** What the dashed line is, such as `Avg price`. Shown beside it with its price. */
  referenceName?: string | undefined;
  hasExtremes: boolean;
  hasTimeLines: boolean;
  volumes?: { time: number; volume: number }[] | undefined;
  /** The flows to show, given how much room a day has, so they can be added up when the chart shows years. */
  flowsFor?: ((pixelsPerDay: number) => ChartFlow[]) | undefined;
  /**
   * `days` for one point a day. Otherwise points are grouped into steps of this many milliseconds.
   * A step without a price takes no room, so the prices there are always fill the width.
   */
  step: number | 'days';
  /** Shaded background, for the main trading session. */
  shade: { start: number; end: number } | null;
  formatPrice(price: number): string;
}

const LINE_WIDTH = 3;
/** The room its arrow takes in a high or low label. */
const MARK_ARROW = 16;
const DAY = 86_400_000;
const AREA = { hasVolumes: { top: 0.13, bottom: 0.26 }, plain: { top: 0.13, bottom: 0.13 }, /* Room for the amounts beyond the high and low. */ hasFlows: { top: 0.2, bottom: 0.2 } };

/**
 * A chart of prices over time: a filled line, bright vertical time lines, and labels on the
 * highest and lowest points. Loaded only when a chart is first opened, as the library is large.
 */
export default function PriceChart(props: PriceChartProps) {
  const { ref, lines, reference, referenceName, hasExtremes, hasTimeLines, volumes, flowsFor, view, step, shade, formatPrice, label } = props;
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
      ...CHART_LOOK,
      rightPriceScale: { visible: false, scaleMargins: { top: 0.13, bottom: 0.13 } },
      // Otherwise a chart that gets narrower, as when a phone is turned, cuts off its latest prices.
      timeScale: { ...CHART_LOOK.timeScale, lockVisibleTimeRangeOnResize: true },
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
      if (chart.current) zoomChart(chart.current, factor, series.current[0]?.data().length ?? 0);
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
    const isReferenceNear = reference !== null && isNear(reference, lowest, highest);
    // More prices arriving at once can look like zooming in, until the chart is fitted to them below.
    const wasZoomed = isZoomed.current && shownView.current === view;

    lines.forEach((line, index) => {
      const area = series.current[index] ?? api.addSeries(AreaSeries);
      series.current[index] = area;
      area.applyOptions({
        ...DOT,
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
      area.setData(toSeriesData(line.points, step));
      area.priceLines().forEach((old) => area.removePriceLine(old));
      if (index === 0 && isReferenceNear) {
        area.createPriceLine({ price: reference, color: '#ffd23f', lineStyle: LineStyle.Dashed, lineWidth: 2, axisLabelVisible: false, title: '' });
      }
    });
    if (volumes && volumes.length > 0) {
      const bars = volumeSeries.current ?? api.addSeries(HistogramSeries, { priceScaleId: 'volume', color: VOLUME_COLOUR, priceLineVisible: false, lastValueVisible: false }, 0);
      volumeSeries.current = bars;
      bars.priceScale().applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
      bars.setData(toSeriesData(volumes.map(({ time, volume }) => ({ time, price: volume })), step));
    } else if (volumeSeries.current) {
      api.removeSeries(volumeSeries.current);
      volumeSeries.current = null;
    }
    api.applyOptions({
      grid: { vertLines: { visible: hasTimeLines } },
      rightPriceScale: { scaleMargins: volumeSeries.current ? AREA.hasVolumes : flowsFor ? AREA.hasFlows : AREA.plain },
    });
    if (!wasZoomed) {
      isZoomed.current = false;
      api.timeScale().fitContent();
    }
    shownView.current = view;
    const place = requestAnimationFrame(() => setLayout(measure(api, series.current, latest.current)));
    return () => cancelAnimationFrame(place);
  }, [lines, reference, referenceName, step, shade, view, volumes, flowsFor, hasExtremes, hasTimeLines]);

  return (
    <div className={styles.frame} role="img" aria-label={label}>
      {layout.shade && <div className={styles.session} style={layout.shade} />}
      <div ref={holder} className={styles.canvas} />
      {layout.flows.map(({ id, x, isIn, text, isOnLeft }) => (
        <div key={id} className={styles.flow} data-direction={isIn ? 'in' : 'out'} data-side={isOnLeft ? 'left' : 'right'} style={{ left: x }}>{text && <span>{text}</span>}</div>
      ))}
      {!inspected && layout.high && <Mark position={layout.high} arrow="down" text={`High ${formatPrice(layout.high.price)}`} />}
      {!inspected && layout.low && <Mark position={layout.low} arrow="up" text={`Low ${formatPrice(layout.low.price)}`} />}
      {layout.reference && <div className={styles.reference} style={{ left: layout.reference.left, top: layout.reference.top }}><Amounts>{layout.reference.text}</Amounts>{layout.reference.beyond && <Icon name={layout.reference.beyond} size={13} weight={3.5} />}</div>}
      {inspected && <div className={styles.inspect}><Amounts>{inspected}</Amounts></div>}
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
  /** `beyond` says which way the dashed line lies when it is too far off to draw. */
  reference: { text: string; left: number; top: number; beyond: 'up' | 'down' | null } | null;
  flows: { id: string; x: number; isIn: boolean; /** Blank where there is no room. */ text: string; isOnLeft: boolean }[];
}

const EMPTY_LAYOUT: Layout = { high: null, low: null, shade: null, reference: null, flows: [] };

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
      <span><Amounts>{text}</Amounts></span>
    </div>
  );
}

/** Where a high or low is drawn, so other labels can keep clear of it. */
function boxOf({ x, y, isOnLeft }: Position, arrow: 'up' | 'down', text: string): Box {
  const width = lengthOf(text) + MARK_ARROW;
  return { left: isOnLeft ? x + 10 - width : x - 10, top: arrow === 'down' ? y - 25 : y + 6, width, height: 20 };
}

function measure(api: IChartApi, series: ISeriesApi<'Area'>[], { lines, reference, referenceName, hasExtremes, flowsFor, shade, step, formatPrice }: PriceChartProps): Layout {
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

  const left = shade && nearest(shade.start);
  const right = shade && nearest(shade.end);
  const high = extremes && place(extremes.high);
  const low = extremes && place(extremes.low);
  const shownFlows = [...fitLabels(flows.filter((flow) => flow.isIn), width), ...fitLabels(flows.filter((flow) => !flow.isIn), width)];

  function nameReference(): Layout['reference'] {
    if (reference === null || !referenceName || !main) return null;
    const visible = lines.flatMap((line) => line.points);
    if (visible.length === 0) return null;
    const text = `${referenceName} ${formatPrice(reference)}`;
    const height = api.paneSize().height;
    // Only the first line has it, and only when it is near enough to be drawn. Zooming can also leave it out of view.
    const level = main.priceLines().length > 0 ? main.priceToCoordinate(reference) : null;
    const isAbove = level === null ? reference > Math.max(...visible.map(({ price }) => price)) : level < 0;
    const beyond = level !== null && level >= 0 && level <= height ? null : isAbove ? 'up' : 'down';
    const labels = [
      ...(high ? [boxOf(high, 'down', `High ${formatPrice(high.price)}`)] : []),
      ...(low ? [boxOf(low, 'up', `Low ${formatPrice(low.price)}`)] : []),
      ...shownFlows.filter((flow) => flow.text).map((flow): Box => ({
        left: flow.isOnLeft ? flow.x - lengthOf(flow.text) : flow.x, top: flow.isIn ? 0 : height - 20, width: lengthOf(flow.text), height: 20,
      })),
    ];
    const prices = visible.flatMap((point) => place(point) ?? []);
    const box = placeLabel(lengthOf(text) + (beyond ? MARK_ARROW : 0), beyond === 'up' ? 'above' : beyond === 'down' || level === null ? 'below' : level, { width, height }, labels, prices);
    return box && { text, left: box.left, top: box.top, beyond };
  }

  return {
    high,
    low,
    reference: nameReference(),
    shade: typeof left === 'number' && typeof right === 'number' && right > left ? { left: Math.max(left, 0), width: Math.min(right, width) - Math.max(left, 0) } : null,
    flows: shownFlows,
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

function toSeriesData(points: ChartPoint[], step: PriceChartProps['step']) {
  const byTime = new Map<UTCTimestamp, SingleValueData<UTCTimestamp>>();
  for (const point of points) {
    const time = chartTime(point.time, step);
    byTime.set(time, { time, value: point.price });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

function momentLabel(time: Time, step: PriceChartProps['step']): string {
  const options: Intl.DateTimeFormatOptions = step === 'days'
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { weekday: 'short', hour: 'numeric', minute: '2-digit' };
  return new Date(Number(time) * 1000).toLocaleString(undefined, { ...options, timeZone: 'UTC' });
}
