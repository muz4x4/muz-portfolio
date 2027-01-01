import {
  AreaSeries, createChart, createSeriesMarkers, HistogramSeries, LineStyle, LineType,
  type AutoscaleInfo, type IChartApi, type ISeriesApi, type ISeriesMarkersPluginApi, type Time,
} from 'lightweight-charts';
import { useEffect, useImperativeHandle, useRef, useState } from 'react';
import { Amounts } from './Amounts';
import { isNear } from './chartLayout';
import { CHART_LOOK, DOT, VOLUME_COLOUR, zoomChart } from './chartSetup';
import { Icon } from './Icon';
import styles from './PriceChart.module.css';
import { EMPTY_LAYOUT, measure, type Layout, type Position } from './priceChartLabels';
import { chartTime, momentLabel, toSeriesData } from './priceChartTime';
import type { PriceChartProps } from './priceChartTypes';

export type { ChartHandle } from './chartSetup';
export type { ChartFlow, ChartLine, ChartPoint, PriceChartProps } from './priceChartTypes';

/** The line, and how solid it and the fill under it are, as the last two digits of a colour. */
const SOLID = { width: 3, line: 'ff', fill: '4d' } as const;
const FAINT = { width: 2, line: '8c', fill: '1f' } as const;
const AREA = { hasVolumes: { top: 0.13, bottom: 0.26 }, plain: { top: 0.13, bottom: 0.13 }, /* Room for the amounts beyond the high and low. */ hasFlows: { top: 0.2, bottom: 0.2 } };
/** In pixels: two lines of words, then the label of the highest price. */
const TALL_FLOWS = 64;
/** How near a finger must be to a line for its words to show. */
const REACH = 12;

/**
 * Flows with a second line of words need more room above the prices, so that the highest price's label fits under them,
 * and none below as they are all money in. That room is the same on any screen, so its share depends on the height.
 */
function marginsFor({ volumes, flowsFor }: PriceChartProps, height: number) {
  const margins = volumes && volumes.length > 0 ? AREA.hasVolumes : flowsFor ? AREA.hasFlows : AREA.plain;
  if (!flowsFor?.(Infinity).some(({ under }) => under)) return margins;
  return { top: Math.min(Math.max(TALL_FLOWS / Math.max(height, 1), AREA.plain.top), 0.4), bottom: volumes && volumes.length > 0 ? margins.bottom : AREA.plain.bottom };
}

/**
 * A chart of prices over time: a filled line, bright vertical time lines, and labels on the
 * highest and lowest points. Loaded only when a chart is first opened, as the library is large.
 */
export default function PriceChart(props: PriceChartProps) {
  const { ref, lines, reference, referenceName, isStepped = false, dots, hasExtremes, hasTimeLines, volumes, flowsFor, view, step, shade, formatPrice, label } = props;
  const holder = useRef<HTMLDivElement>(null);
  const chart = useRef<IChartApi | null>(null);
  const series = useRef<ISeriesApi<'Area'>[]>([]);
  const volumeSeries = useRef<ISeriesApi<'Histogram'> | null>(null);
  const markers = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const isZoomed = useRef(false);
  const shownView = useRef('');
  const [layout, setLayout] = useState<Layout>(EMPTY_LAYOUT);
  const [inspected, setInspected] = useState<{ text: string; x: number } | null>(null);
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
    // The library's own size event leaves out a change of height alone. Its observer was set up first, so it has resized by then.
    const resizes = new ResizeObserver(() => {
      api.applyOptions({ rightPriceScale: { scaleMargins: marginsFor(latest.current, api.paneSize().height) } });
      place();
    });
    resizes.observe(holder.current);
    api.timeScale().subscribeSizeChange(place);
    api.timeScale().subscribeVisibleLogicalRangeChange((shown) => {
      const count = series.current[0]?.data().length ?? 0;
      isZoomed.current = shown !== null && shown.to - shown.from < count - 2;
      place();
    });
    api.subscribeCrosshairMove(({ time, seriesData, point: finger }) => {
      const valueOf = (line: ISeriesApi<'Area'>) => {
        const data = seriesData.get(line);
        return data && 'value' in data ? data : undefined;
      };
      const point = series.current.map(valueOf).find((value) => value !== undefined);
      if (time === undefined || !point) return setInspected(null);
      const { step: size, formatPrice: priceText, formatChange } = latest.current;
      const change = formatChange?.(point.value);
      setInspected({ text: `${momentLabel(time, size)}, ${priceText(point.value)}${change ? `, ${change} from start` : ''}`, x: finger?.x ?? -REACH });
    });
    return () => {
      cancelAnimationFrame(frameRequest);
      resizes.disconnect();
      api.remove();
      chart.current = null;
      series.current = [];
      volumeSeries.current = null;
      markers.current = null;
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
      const look = line.isFaint ? FAINT : SOLID;
      area.applyOptions({
        ...DOT,
        lineColor: `${line.colour}${look.line}`,
        topColor: `${line.colour}${look.fill}`,
        bottomColor: `${line.colour}${look.fill}`,
        lineWidth: look.width,
        lineType: isStepped ? LineType.WithSteps : LineType.Simple,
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
    const [main] = series.current;
    if (main && (dots || markers.current)) {
      markers.current ??= createSeriesMarkers(main, []);
      const times = [...new Set((dots ?? []).map((time) => chartTime(time, step)))].sort((a, b) => a - b);
      markers.current.setMarkers(times.map((time) => ({ time, position: 'inBar', shape: 'circle', color: '#fff', size: 0.6 })));
    }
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
      rightPriceScale: { scaleMargins: marginsFor(latest.current, api.paneSize().height) },
    });
    if (!wasZoomed) {
      isZoomed.current = false;
      api.timeScale().fitContent();
    }
    shownView.current = view;
    const place = requestAnimationFrame(() => setLayout(measure(api, series.current, latest.current)));
    return () => cancelAnimationFrame(place);
  }, [lines, reference, referenceName, step, shade, view, volumes, flowsFor, isStepped, dots, hasExtremes, hasTimeLines]);

  const touched = inspected && layout.flows
    .filter(({ x, detail }) => detail && Math.abs(x - inspected.x) <= REACH)
    .sort((a, b) => Math.abs(a.x - inspected.x) - Math.abs(b.x - inspected.x))[0];

  return (
    <div className={styles.frame} role="img" aria-label={label}>
      {layout.shade && <div className={styles.session} style={layout.shade} />}
      <div ref={holder} className={styles.canvas} />
      {layout.flows.map(({ id, x, isIn, text, under, isOnLeft }) => (
        <div key={id} className={styles.flow} data-direction={isIn ? 'in' : 'out'} data-side={isOnLeft ? 'left' : 'right'} style={{ left: x }}>{text && <span>{text}{under && <small>{under}</small>}</span>}</div>
      ))}
      {!inspected && layout.high && <Mark position={layout.high} arrow="down" text={`High ${formatPrice(layout.high.price)}`} />}
      {!inspected && layout.low && <Mark position={layout.low} arrow="up" text={`Low ${formatPrice(layout.low.price)}`} />}
      {layout.reference && <div className={styles.reference} style={{ left: layout.reference.left, top: layout.reference.top }}><Amounts>{layout.reference.text}</Amounts>{layout.reference.beyond && <Icon name={layout.reference.beyond} size={13} weight={3.5} />}</div>}
      {inspected && <div className={styles.inspect}><Amounts>{inspected.text}</Amounts>{touched?.detail && <small>{touched.detail}</small>}</div>}
    </div>
  );
}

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
