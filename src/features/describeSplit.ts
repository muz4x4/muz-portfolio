import { splitRatio, type StockSplit } from '../domain';
import { formatUnits } from '../ui';

/** Such as `10-for-1 split`, or `1-for-10 reverse split`. The new units come first, as companies say it. */
export function describeSplit({ newUnits, oldUnits }: Pick<StockSplit, 'newUnits' | 'oldUnits'>): string {
  return `${formatUnits(newUnits)}-for-${formatUnits(oldUnits)} ${splitRatio({ newUnits, oldUnits }) < 1 ? 'reverse split' : 'split'}`;
}
