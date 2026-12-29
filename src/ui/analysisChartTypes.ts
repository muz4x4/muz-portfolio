import type { Ref } from 'react';
import type { ChartHandle } from './chartSetup';

export interface ChartDay {
  /** Such as `2026-01-31`. */
  date: string;
  value: number;
}

export interface ChartCandle {
  date: string;
  open: number;
  high: number;
  low: number;
  close: number;
}

export interface AnalysisLine {
  id: string;
  colour: string;
  look: 'filled' | 'solid' | 'thin' | 'dashed' | 'steps';
  values: readonly ChartDay[];
  /** Stretches the scale only when it is near. Otherwise the line may be off the chart. */
  isOptional?: boolean;
}

export type ChartMarkLook = 'buy' | 'sell' | 'held';

export interface AnalysisChartProps {
  ref?: Ref<ChartHandle>;
  label: string;
  /** Names what is shown. The user's zoom is kept until this changes. */
  view: string;
  /** The first day in view to begin with. Earlier days are there to drag back to. */
  from: string;
  /** Drawn as the main line, when given. */
  candles: readonly ChartCandle[] | null;
  /** The first is the main line, unless there are candles. */
  lines: readonly AnalysisLine[];
  volumes: readonly ChartDay[] | null;
  /** RSI, in its own strip below. */
  strength: { values: readonly ChartDay[]; levels: readonly number[]; colour: string } | null;
  /** Level lines, such as an average. */
  levels: readonly { value: number; colour: string; text: string }[];
  marks: readonly { date: string; look: ChartMarkLook }[];
  /** The marked day that is open, which keeps the upright line. */
  selected: string | null;
  alerts: readonly { id: string; price: number }[];
  formatValue(value: number): string;
  onMoveAlert(id: string, price: number): void;
  onRemoveAlert(id: string): void;
  /** The day under the finger or mouse, or null once it leaves. */
  onInspect(date: string | null): void;
  /** A tap. `mark` is the day of the nearest mark, if one is close. */
  onTap(mark: string | null): void;
}
