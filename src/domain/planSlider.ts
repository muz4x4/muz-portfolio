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

export interface SliderLimits {
  /** What everything held is worth, and the cash to buy with. */
  sell: number;
  buy: number;
}

export interface SliderChoice {
  side: PlanSide;
  amount: number;
}

export function amountAt(position: number, limits: SliderLimits): SliderChoice {
  const side = position < 0 ? 'sell' : 'buy';
  const most = limits[side];
  const share = Math.min(1, Math.abs(position) / SLIDER_END);
  if (most < SMALLEST_TRADE) return { side, amount: 0 };
  if (share === 1) return { side, amount: most };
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

/** One step more to sell (−1) or to buy (1), from whatever is chosen now. */
export function stepFrom({ side, amount }: SliderChoice, direction: -1 | 1, limits: SliderLimits): number {
  const signed = (side === 'sell' ? -1 : 1) * amount;
  const step = stepAt(Math.max(0, amount + (Math.sign(signed) === -direction ? -1 : 0)));
  const moved = direction > 0 ? Math.floor(signed / step + 1e-9) * step + step : Math.ceil(signed / step - 1e-9) * step - step;
  // Nothing smaller than one trade is worth stopping at, and zero always is.
  const next = Math.abs(moved) < SMALLEST_TRADE ? (amount === 0 ? direction * SMALLEST_TRADE : 0) : moved;
  return sliderPosition({ side: next < 0 ? 'sell' : 'buy', amount: Math.abs(next) }, limits);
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
