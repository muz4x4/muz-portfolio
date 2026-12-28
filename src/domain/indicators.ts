/**
 * Indicators for the analysis chart. Each takes every close, oldest first, and gives one answer
 * per close: null until there are enough days. Give them the full history, not only what is on
 * screen, or the first answers on screen would be missing or wrong.
 */
type PerDay<T> = (T | null)[];

export function movingAverage(values: readonly number[], length: number): PerDay<number> {
  let sum = 0;
  return values.map((value, index) => {
    sum += value - (index >= length ? (values[index - length] ?? 0) : 0);
    return index < length - 1 ? null : sum / length;
  });
}

/** The average, and the population standard deviation around it. */
export function averageAndSpread(values: readonly number[]): { average: number; deviation: number } | null {
  if (values.length === 0) return null;
  const average = values.reduce((sum, value) => sum + value, 0) / values.length;
  const variance = values.reduce((sum, value) => sum + (value - average) ** 2, 0) / values.length;
  return { average, deviation: Math.sqrt(variance) };
}

export interface Band {
  middle: number;
  upper: number;
  lower: number;
}

export function bollingerBands(values: readonly number[], length = 20, width = 2): PerDay<Band> {
  return values.map((_, index) => {
    const spread = index < length - 1 ? null : averageAndSpread(values.slice(index - length + 1, index + 1));
    return spread && { middle: spread.average, upper: spread.average + width * spread.deviation, lower: spread.average - width * spread.deviation };
  });
}

/** RSI, from 0 to 100, with Wilder's smoothing: each day's move counts for one part in `length`. */
export function relativeStrength(values: readonly number[], length = 14): PerDay<number> {
  let gain = 0;
  let loss = 0;
  return values.map((value, index) => {
    if (index === 0) return null;
    const change = value - (values[index - 1] ?? value);
    const up = Math.max(change, 0);
    const down = Math.max(-change, 0);
    if (index <= length) {
      // The first answer is a plain average of the first moves.
      gain += up / length;
      loss += down / length;
      if (index < length) return null;
    } else {
      gain = (gain * (length - 1) + up) / length;
      loss = (loss * (length - 1) + down) / length;
    }
    return gain + loss === 0 ? 50 : (100 * gain) / (gain + loss);
  });
}
