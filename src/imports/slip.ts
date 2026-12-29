import type { IsoDate, Timestamp, TradeEntry } from '../domain';
import type { FileTrade } from './importedRecords';

/** One trade as read from a screenshot of a broker's slip. Nothing here is saved until the user approves it. */
export interface Slip {
  /** The stock's name on the slip. */
  stock: string;
  /** In US$ each. A field that couldn't be read is blank. */
  entry: TradeEntry;
  /** When the trade happened. Null if that couldn't be read. */
  time: Timestamp | null;
  /** What the user must look at, in words they can act on. Empty when every check passed. */
  doubts: string[];
  /** The first and last lines the slip covers, for showing that part of the picture. */
  lines: { first: number; last: number };
}

export type SlipReading = { ok: true; slip: Slip } | { ok: false; problem: string };

/** One broker's layout. Returns null if the text isn't one of its slips. */
export type SlipFormat = (lines: readonly string[]) => SlipReading | null;

/** A trade the user has approved. */
export type SlipValues = Pick<FileTrade, 'stock' | 'units' | 'priceEach' | 'date' | 'reference'> & { side: 'buy' | 'sell'; totalHome: number };

/** Starts the id of every trade that came from a slip. Unlike one typed by hand, its `enteredAt` is when it happened. */
export const FROM_SLIP = 'slip:';

export function tradeFromSlip(values: SlipValues, { entry, time }: Slip): FileTrade {
  const { stock, side, units, date, totalHome } = values;
  const reference = values.reference?.replace(/\s/g, '').toUpperCase() || null;
  return {
    ...values, reference, currency: 'USD',
    // Without a reference, its details still give the same trade the same id each time.
    id: FROM_SLIP + (reference ?? [stock, side, units, date, totalHome].join(' ')),
    time: time !== null && entry.date === date ? time : midday(date),
  };
}

function midday(date: IsoDate): Timestamp {
  return Date.parse(`${date}T12:00:00Z`);
}
