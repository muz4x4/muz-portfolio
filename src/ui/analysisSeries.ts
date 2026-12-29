import {
  AreaSeries, CandlestickSeries, HistogramSeries, LineSeries, LineStyle, LineType, type AutoscaleInfo, type IChartApi, type ISeriesApi,
  type ISeriesMarkersPluginApi, type Time,
} from 'lightweight-charts';
import { chartTime, lineData, valuesIn } from './analysisChartData';
import type { AnalysisChartProps } from './analysisChartTypes';
import { widenToNear } from './chartLayout';
import { DOT, VOLUME_COLOUR } from './chartSetup';

export type MainSeries = ISeriesApi<'Area'> | ISeriesApi<'Line'> | ISeriesApi<'Candlestick'>;
export type AnySeries = MainSeries | ISeriesApi<'Histogram'>;
type Data = Parameters<AnySeries['setData']>[0];

/** What the chart holds between redraws. */
export interface Drawn {
  /** Every series by name, with the data it was last given. */
  drawn: Map<string, { series: AnySeries; data: unknown }>;
  markers: { current: { on: MainSeries; plugin: ISeriesMarkersPluginApi<Time> } | null };
  latest: { readonly current: AnalysisChartProps };
}

const UP = '#45e397';
const DOWN = '#ff8278';

/** Adds, updates and removes series to match what is wanted, and gives the main one. */
export function drawSeries(api: IChartApi, { drawn, markers, latest }: Drawn, { candles, lines, volumes, strength }: AnalysisChartProps): MainSeries | null {
  const wanted = new Set<string>();

  function draw<T extends AnySeries>(id: string, source: unknown, create: () => T, data: () => Data): T {
    wanted.add(id);
    const known = drawn.get(id);
    const series = (known?.series as T | undefined) ?? create();
    if (known?.data !== source) series.setData(data() as never);
    drawn.set(id, { series, data: source });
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
    const isNew = !drawn.has('strength');
    const line = draw('strength', strength.values, () => api.addSeries(LineSeries, {
      ...quiet, color: strength.colour, lineWidth: 2, priceFormat: { type: 'custom', minMove: 1, formatter: (value: number) => (strength.levels.includes(Math.round(value)) ? String(Math.round(value)) : '') },
      autoscaleInfoProvider: () => ({ priceRange: { minValue: 5, maxValue: 95 } }),
    }, 1), () => lineData(strength.values));
    if (isNew) {
      line.priceScale().applyOptions({ scaleMargins: { top: 0.02, bottom: 0.02 } });
      strength.levels.forEach((price) => line.createPriceLine({ price, color: '#b0b4c0', lineStyle: LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: '' }));
    }
  }

  for (const [id, { series }] of drawn) {
    if (wanted.has(id)) continue;
    if (markers.current?.on === series) markers.current = null;
    api.removeSeries(series);
    drawn.delete(id);
  }
  return mainSeries;
}
