import type { Range } from './range';

export const ANALYSIS_MODES = ['price', 'holding', 'compare', 'ratio'] as const;
export type AnalysisMode = (typeof ANALYSIS_MODES)[number];

/** Parts of the analysis chart that the user can turn on and off. */
export interface AnalysisSwitches {
  candles: boolean;
  volumes: boolean;
  shortAverage: boolean;
  longAverage: boolean;
  bands: boolean;
  strength: boolean;
  trades: boolean;
  averageCost: boolean;
  alerts: boolean;
}

/** The user's choices for the analysis chart. Kept on the device, and shared by every stock. */
export interface AnalysisOptions extends AnalysisSwitches {
  mode: AnalysisMode;
  /** Instrument ids. Some may belong to the other workspace, or no longer be followed. */
  compareWith: readonly string[];
  ratioWith: string | null;
}

export const DEFAULT_ANALYSIS_SWITCHES: AnalysisSwitches = {
  candles: false, volumes: false, shortAverage: false, longAverage: false, bands: false, strength: false, trades: true, averageCost: true, alerts: true,
};

export const DEFAULT_ANALYSIS_OPTIONS: AnalysisOptions = { ...DEFAULT_ANALYSIS_SWITCHES, mode: 'price', compareWith: [], ratioWith: null };

export const MOST_COMPARED = 3;

/** Averages and RSI are made from daily closes, so ranges shorter than a month say too little. */
export const ANALYSIS_RANGES: readonly Range[] = ['1M', '6M', 'YTD', '1Y', '5Y', 'ALL'];
