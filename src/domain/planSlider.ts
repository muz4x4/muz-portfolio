import { SMALLEST_TRADE, type PlanSide } from './tradePlan';

/**
 * The slider that chooses how much to sell or buy. Zero is in the middle, with selling on the left and buying on
 * the right, and each side reaches its own limit. Small amounts get more of the track, because they are the ones
 * that need care.
 */
export const SLIDER_END = 2000;
/** An amount to place about here on the track, where that helps. */
const FAMILIAR = { amount: 10_000, at: 0.4 };
const STEEPEST = 3;
/** What a tap on an arrow moves it by. */
const STEP = 500;

export interface SliderLimits {
  /** What everything held is worth, and the cash to buy with. */
  sell: number;
  buy: number;
}

export interface SliderChoice {
  side: PlanSide;
  amount: number;
  /** Set at either end, where it means everything there is, however prices or cash move. */
  isAll?: boolean;
}

export const NOTHING_PLANNED: SliderChoice = { side: 'sell', amount: 0 };

/** Null if what was saved can't be trusted. */
export function readSliderChoice(value: unknown): SliderChoice | null {
  if (typeof value !== 'object' || value === null) return null;
  const { side, amount, isAll } = value as Partial<Record<keyof SliderChoice, unknown>>;
  if ((side !== 'sell' && side !== 'buy') || typeof amount !== 'number' || !(amount >= 0 && amount < Infinity)) return null;
  return isAll === true ? { side, amount, isAll } : { side, amount };
}

/** What a choice comes to now. Prices and cash move, so there may be less than was chosen. */
export function amountNow({ side, amount, isAll }: SliderChoice, limits: SliderLimits): number {
  return isAll ? limits[side] : Math.min(amount, limits[side]);
}

export function amountAt(position: number, limits: SliderLimits): SliderChoice {
  const side = position < 0 ? 'sell' : 'buy';
  const most = limits[side];
  const share = Math.min(1, Math.abs(position) / SLIDER_END);
  if (most < SMALLEST_TRADE) return { side, amount: 0 };
  if (share === 1) return { side, amount: most, isAll: true };
  const rough = most * share ** steepness(most);
  const step = stepAt(rough);
  const amount = Math.round(rough / step) * step;
  return { side, amount: amount < SMALLEST_TRADE ? 0 : Math.min(amount, most) };
}

export function sliderPosition({ side, amount }: SliderChoice, limits: SliderLimits): number {
  const most = limits[side];
  if (most <= 0 || amount <= 0) return 0;
  const share = Math.min(1, amount / most) ** (1 / steepness(most));
  return Math.round(share * SLIDER_END) * (side === 'sell' ? -1 : 1);
}

/** The next $500 up or down: to sell more (−1), or to buy more (1). A typed amount between two goes to the nearest one that way. */
export function stepFrom({ side, amount }: SliderChoice, direction: -1 | 1, limits: SliderLimits): SliderChoice {
  const steps = ((side === 'sell' ? -1 : 1) * amount) / STEP;
  const signed = (direction > 0 ? Math.floor(steps + 1e-9) + 1 : Math.ceil(steps - 1e-9) - 1) * STEP;
  const next = signed < 0 || (signed === 0 && side === 'sell') ? 'sell' : 'buy';
  const most = limits[next];
  if (Math.abs(signed) < SMALLEST_TRADE || most < SMALLEST_TRADE) return { side: next, amount: 0 };
  return Math.abs(signed) >= most ? { side: next, amount: most, isAll: true } : { side: next, amount: Math.abs(signed) };
}

function steepness(most: number): number {
  return Math.min(STEEPEST, Math.max(1, Math.log(FAMILIAR.amount / most) / Math.log(FAMILIAR.at)));
}

function stepAt(amount: number): number {
  if (amount < 5_000) return 100;
  if (amount < 50_000) return 500;
  if (amount < 200_000) return 1_000;
  return amount < 500_000 ? 5_000 : 10_000;
}
