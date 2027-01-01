import type { Ref } from 'react';
import type { ChartHandle } from './chartSetup';

export interface ChartPoint {
  /** Milliseconds since 1970. */
  time: number;
  price: number;
}

export interface ChartLine {
  points: ChartPoint[];
  colour: string;
  /** Drawn thinner and paler, for prices that count for less. */
  isFaint?: boolean;
}

/** An upright line where money came in or went out. */
export interface ChartFlow {
  time: number;
  isIn: boolean;
  text: string;
  /** A second line under the words, such as a date. */
  under?: string;
  /** Said in full while a finger is on the line. */
  detail?: string;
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
  /** Each value holds until the next point, so the line moves in steps. */
  isStepped?: boolean;
  /** Times to put a dot on. */
  dots?: number[] | undefined;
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
  /** The change since the graph's start, such as `+4.2%`, shown with the price under a finger. Left out where money in or out moves the line too. */
  formatChange?: ((price: number) => string) | undefined;
}
