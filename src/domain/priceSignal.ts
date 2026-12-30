import { averageAndSpread, relativeStrength } from './indicators';

/** How stretched a price is, and which way it has been heading for most of a year. A weak guide, never a forecast. */
export interface PriceSignal {
  /** 0 to 100. */
  rsi: number;
  /** Where the price sits in its Bollinger Bands: −1 is the lower band, 0 the middle and 1 the upper. It can go past them. */
  band: number;
  /** The two together, from −1 (oversold) to 1 (overbought). */
  stretch: number;
  /** Null until there are enough days. */
  trend: LongTrend | null;
}

export interface LongTrend {
  /** A rise needs both the price above its 200-day average and that average climbing. A fall needs the opposite of both. */
  direction: 'rise' | 'fall' | 'neither';
  /** How far the price is from that average, in %. */
  fromAverage: number;
}

const BAND_DAYS = 20;
const TREND_DAYS = 200;
/** How far back to look to see which way the 200-day average is going. */
const SLOPE_DAYS = 20;
/** RSI of 70 and 30, the usual marks for overbought and oversold, count as fully stretched. */
const RSI_REACH = 20;

/** Takes every close, oldest first, ending at the price now. Null when there are too few to say. */
export function readSignal(closes: readonly number[]): PriceSignal | null {
  const price = closes.at(-1);
  const rsi = relativeStrength(closes).at(-1) ?? null;
  const spread = averageAndSpread(closes.slice(-BAND_DAYS));
  if (price === undefined || rsi === null || !spread || closes.length < BAND_DAYS) return null;
  // Prices that don't move have no bands to be stretched against.
  const band = spread.deviation < spread.average * 1e-9 ? 0 : (price - spread.average) / (2 * spread.deviation);
  return { rsi, band, stretch: (within((rsi - 50) / RSI_REACH) + within(band)) / 2, trend: readTrend(closes, price) };
}

function readTrend(closes: readonly number[], price: number): LongTrend | null {
  if (closes.length < TREND_DAYS + SLOPE_DAYS) return null;
  const average = averageOf(closes.slice(-TREND_DAYS));
  const before = averageOf(closes.slice(-TREND_DAYS - SLOPE_DAYS, -SLOPE_DAYS));
  const direction = price > average && average > before ? 'rise' : price < average && average < before ? 'fall' : 'neither';
  return { direction, fromAverage: (price / average - 1) * 100 };
}

const averageOf = (values: readonly number[]): number => values.reduce((sum, value) => sum + value, 0) / values.length;
const within = (value: number): number => Math.min(1, Math.max(-1, value));
