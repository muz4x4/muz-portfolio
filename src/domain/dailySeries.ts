import type { CurrencyCode, DailyClose, DailySeries, IsoDate } from './types';

/** The close on a date, or on the last trading day before it. Null before the series starts. */
export function closeOn(series: DailySeries, date: IsoDate): number | null {
  const { closes } = series;
  let low = 0;
  let high = closes.length;
  while (low < high) {
    const middle = (low + high) >> 1;
    if ((closes[middle]?.date ?? '') <= date) low = middle + 1;
    else high = middle;
  }
  return closes[low - 1]?.close ?? null;
}

/** Adds newer closes to stored ones. Where both have a day, the newer download wins. */
export function mergeSeries(stored: DailySeries, fresh: DailySeries): DailySeries {
  const byDate = new Map([...stored.closes, ...fresh.closes].map((entry) => [entry.date, entry]));
  const closes = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  return { currency: fresh.currency, closes };
}

const DISAGREEMENT = 0.02;

/**
 * True when a day both series hold has clearly different closes. Providers restate old
 * closes after a share split, so the stored series must then be downloaded again in full.
 * The latest stored day is skipped: it may have been saved before that day's close.
 */
export function seriesDisagree(stored: DailySeries, fresh: DailySeries): boolean {
  const lastStored = stored.closes.at(-1)?.date;
  const byDate = new Map(stored.closes.map((entry) => [entry.date, entry.close]));
  return fresh.closes.some(({ date, close }) => {
    const before = byDate.get(date);
    return before !== undefined && date !== lastStored && Math.abs(close / before - 1) > DISAGREEMENT;
  });
}

function scaleDay({ open, high, low, ...entry }: DailyClose, rate: number): DailyClose {
  const others = open === undefined || high === undefined || low === undefined ? {} : { open: open * rate, high: high * rate, low: low * rate };
  return { ...entry, close: entry.close * rate, ...others };
}

/** Restates a series in another currency, using the rate on each day. */
export function convertSeries(series: DailySeries, currency: CurrencyCode, rateOn: (date: IsoDate) => number | null): DailySeries {
  if (series.currency === currency) return series;
  const closes = series.closes.flatMap((entry) => {
    const rate = rateOn(entry.date);
    return rate === null ? [] : [scaleDay(entry, rate)];
  });
  return { currency, closes };
}

/** Units of `to` for one unit of `from`. Prices in their own currency never wait for an exchange rate. */
export function crossRate(from: CurrencyCode, to: CurrencyCode, toHome: (currency: CurrencyCode) => number | null): number | null {
  if (from === to) return 1;
  const a = toHome(from);
  const b = toHome(to);
  return a === null || b === null ? null : a / b;
}
