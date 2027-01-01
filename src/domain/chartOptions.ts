/** Parts of a chart that the user can turn on and off. The choices are backed up and synced. */
export interface ChartOptions {
  /** Green and red lines for money in and out. */
  flows: boolean;
  /** Green lines where a stock paid a dividend. */
  dividends: boolean;
  /** The highest and lowest points. */
  extremes: boolean;
  /** The dashed line, such as the previous close. */
  reference: boolean;
  /** Units traded, along the bottom of a stock's chart. */
  volumes: boolean;
  /** Upright lines that mark the times. */
  timeLines: boolean;
}

export const DEFAULT_CHART_OPTIONS: ChartOptions = { flows: true, dividends: true, extremes: true, reference: true, volumes: false, timeLines: true };
