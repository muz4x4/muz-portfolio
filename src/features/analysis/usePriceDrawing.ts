import { useCallback, useMemo } from 'react';
import { averagePaidIn, bollingerBands, closeOn, movingAverage, positionsByDay, relativeStrength, type AnalysisOptions, type CurrencyCode, type DailyClose, type Instrument, type Trade } from '../../domain';
import { formatCount } from '../../ui';
import type { AnalysisLine, ChartDay } from '../../ui/AnalysisChart';
import { changeFromStart } from '../charts/changeFromStart';
import { showPrice } from '../showPrice';
import { BARE, COLOURS, datedValues, valueOn, type Drawing, type ReadoutItem } from './drawing';
import type { DailyPrices } from './useDailyPrices';

const RSI_LEVELS = [70, 30];
/** Older days may have been saved with only their close. A few of those are drawn as flat candles. */
const ENOUGH_CANDLES = 0.9;

/**
 * The price, with whichever extras are on. Averages, bands and RSI come from the whole history of
 * daily closes, so they are right from the first day on screen, and don't change with each live price.
 */
export function usePriceDrawing({ history, days }: DailyPrices, instrument: Instrument, trades: readonly Trade[], from: string, options: AnalysisOptions): Drawing & { hasCandles: boolean } {
  const { shortAverage, longAverage, bands, strength, averageCost, volumes: hasVolumes } = options;
  // The scale can reach below zero, where no price is.
  const formatValue = useCallback((price: number) => (price > 0 ? showPrice(instrument, price) : ''), [instrument]);

  const extras = useMemo((): AnalysisLine[] => {
    const closes = history.map(({ close }) => close);
    const average = (id: string, colour: string, length: number): AnalysisLine => ({ id, colour, look: 'thin', values: datedValues(history, movingAverage(closes, length), (value) => value) });
    const found = bands ? bollingerBands(closes) : [];
    return [
      ...(bands ? (['upper', 'lower', 'middle'] as const).map((part): AnalysisLine => (
        { id: part, colour: COLOURS.bands, look: part === 'middle' ? 'dashed' : 'thin', values: datedValues(history, found, (band) => band[part]) }
      )) : []),
      ...(shortAverage ? [average('short', COLOURS.shortAverage, 50)] : []),
      ...(longAverage ? [average('long', COLOURS.longAverage, 200)] : []),
    ].map((line) => ({ ...line, isOptional: true }));
  }, [history, bands, shortAverage, longAverage]);

  const strengthLine = useMemo(
    () => (strength ? { values: datedValues(history, relativeStrength(history.map(({ close }) => close)), (value) => value), levels: RSI_LEVELS, colour: COLOURS.strength } : null),
    [history, strength],
  );
  const volumes = useMemo(() => (hasVolumes ? history.flatMap(({ date, volume }) => (volume ? [{ date, value: volume }] : [])) : null), [history, hasVolumes]);
  const paid = useMemo(() => (averageCost ? averagePaid(days, trades, instrument.currency) : []), [days, trades, averageCost, instrument.currency]);
  const hasCandles = useMemo(() => canDrawCandles(history, from), [history, from]);

  return useMemo(() => {
    const prices = days.map(({ date, close }) => ({ date, value: close }));
    const start = closeOn({ currency: instrument.currency, closes: [...days] }, from) ?? prices[0]?.value;
    const colour = (prices.at(-1)?.value ?? 0) < (start ?? 0) ? COLOURS.down : COLOURS.up;
    const candles = options.candles && hasCandles
      ? days.map(({ date, close, open = close, high = close, low = close }) => ({ date, open, high, low, close }))
      : null;
    const lines = [...(candles ? [] : [{ id: 'price', colour, look: 'filled' as const, values: prices }]), ...extras, ...paid];

    function readout(date: string | null): ReadoutItem[] {
      const day = date === null ? days.at(-1) : days.find((candidate) => candidate.date === date);
      const item = (name: string, values: readonly ChartDay[] | undefined, itemColour: string, show = formatValue): ReadoutItem[] => {
        const value = values && valueOn(values, date);
        return value === null || value === undefined ? [] : [{ name, value: show(value), colour: itemColour }];
      };
      const line = (name: string, id: string) => {
        const found = extras.find((extra) => extra.id === id);
        return found ? item(name, found.values, found.colour) : [];
      };
      const others = candles && day?.open !== undefined && day.high !== undefined && day.low !== undefined
        ? [{ name: 'Open', value: formatValue(day.open) }, { name: 'High', value: formatValue(day.high) }, { name: 'Low', value: formatValue(day.low) }]
        : [];
      // The user can drag back to days before the start.
      const change = day && day.date >= from ? changeFromStart(day.close, start) : '';
      return [
        ...others,
        ...(day ? [{ name: others.length > 0 ? 'Close' : 'Price', value: formatValue(day.close), colour }] : []),
        ...(change ? [{ name: 'From start', value: change }] : []),
        ...line('50-day', 'short'),
        ...line('200-day', 'long'),
        ...line('Upper band', 'upper'),
        ...line('Lower band', 'lower'),
        // While nothing was held there is no average, so it must not carry on from before.
        ...paid.flatMap(({ values }) => (values.some((value) => value.date === (day?.date ?? '')) ? item('Average paid', values, COLOURS.paid) : [])),
        ...(strengthLine ? item('RSI', strengthLine.values, strengthLine.colour, (value) => value.toFixed(0)) : []),
        ...(volumes && day?.volume ? [{ name: 'Volume', value: formatCount(day.volume), colour: '#7f8cf0' }] : []),
      ];
    }
    return { ...BARE, from, candles, lines, volumes, strength: strengthLine, formatValue, readout, hasCandles };
  }, [days, from, extras, paid, strengthLine, volumes, options.candles, hasCandles, formatValue, instrument.currency]);
}

/** Stepped lines of the average cost, one for each time something was held. */
function averagePaid(days: readonly DailyClose[], trades: readonly Trade[], currency: CurrencyCode): AnalysisLine[] {
  const runs: ChartDay[][] = [];
  let run: ChartDay[] | null = null;
  positionsByDay(days, trades).forEach((position, index) => {
    const date = days[index]?.date;
    const value = position ? averagePaidIn(currency, position) : null;
    if (date === undefined || value === null) {
      run = null;
      return;
    }
    if (!run) runs.push((run = []));
    run.push({ date, value });
  });
  return runs.map((values, index) => ({ id: `paid ${index}`, colour: COLOURS.paid, look: 'steps', values, isOptional: true }));
}

function canDrawCandles(days: readonly DailyClose[], from: string): boolean {
  const shown = days.filter(({ date }) => date >= from);
  return shown.length > 0 && shown.filter(({ open }) => open !== undefined).length >= shown.length * ENOUGH_CANDLES;
}
