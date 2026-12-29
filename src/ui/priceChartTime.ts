import type { SingleValueData, Time, UTCTimestamp } from 'lightweight-charts';
import type { ChartPoint, PriceChartProps } from './priceChartTypes';

/**
 * The library shows every time as UTC, so moments are shifted to read as local time.
 * Points are also lined up to equal steps, because the library spaces points evenly.
 */
export function chartTime(time: number, step: PriceChartProps['step']): UTCTimestamp {
  const local = time - new Date(time).getTimezoneOffset() * 60_000;
  const size = step === 'days' ? 86_400_000 : step;
  // Daily points are already midnight UTC on their own date.
  const isDate = step === 'days' && time % 86_400_000 === 0;
  return (Math.floor((isDate ? time : local) / size) * (size / 1000)) as UTCTimestamp;
}

export function toSeriesData(points: ChartPoint[], step: PriceChartProps['step']) {
  const byTime = new Map<UTCTimestamp, SingleValueData<UTCTimestamp>>();
  for (const point of points) {
    const time = chartTime(point.time, step);
    byTime.set(time, { time, value: point.price });
  }
  return [...byTime.values()].sort((a, b) => a.time - b.time);
}

export function momentLabel(time: Time, step: PriceChartProps['step']): string {
  const options: Intl.DateTimeFormatOptions = step === 'days'
    ? { day: 'numeric', month: 'short', year: 'numeric' }
    : { weekday: 'short', hour: 'numeric', minute: '2-digit' };
  return new Date(Number(time) * 1000).toLocaleString(undefined, { ...options, timeZone: 'UTC' });
}
