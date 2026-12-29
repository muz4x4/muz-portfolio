import type { Instrument, IntradaySpan, PricePoint } from '../domain';
import { asPrice, asRecord, getJson } from './http';
import { ProviderError, type HistoryProvider } from './provider';

/** Kraken answers with its latest 720 bars, however far apart they are. */
const BARS = {
  hours: [1],
  // Five minutes apart reaches back two and a half days, and a quarter of an hour a whole week.
  5: [15, 5],
} as const satisfies Record<IntradaySpan, readonly number[]>;

/** A coin's prices within the day, in US dollars. Needs no account. */
export async function krakenIntraday({ symbol }: Instrument, span: IntradaySpan): ReturnType<HistoryProvider['intraday']> {
  const answers = await Promise.all(BARS[span].map((minutes) => bars(symbol, minutes)));
  // The finer bars replace the coarser ones from where they begin.
  const points = answers.reduce((coarser, finer) => [...coarser.filter(({ time }) => time < (finer[0]?.time ?? Infinity)), ...finer]);
  return { currency: 'USD', points };
}

async function bars(symbol: string, minutes: number): Promise<PricePoint[]> {
  const pair = encodeURIComponent(`${symbol}USD`);
  const { error, result } = asRecord(await getJson(`https://api.kraken.com/0/public/OHLC?pair=${pair}&interval=${minutes}`));
  if (Array.isArray(error) && error.length > 0) {
    throw new ProviderError(String(error[0]).includes('Unknown asset pair') ? 'not-covered' : 'unreachable');
  }
  // Kraken files the bars under its own name for the coin, such as XXBTZUSD, beside `last`.
  const rows = Object.values(asRecord(result)).find((value) => Array.isArray(value));
  const points = (Array.isArray(rows) ? rows : []).flatMap((row: unknown): PricePoint[] => {
    if (!Array.isArray(row)) return [];
    const price = asPrice(row[4]);
    return typeof row[0] === 'number' && price !== null ? [{ time: row[0] * 1000, price }] : [];
  });
  if (points.length === 0) throw new ProviderError('not-covered');
  return points;
}
