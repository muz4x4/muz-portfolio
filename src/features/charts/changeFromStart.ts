import { formatPercent } from '../../ui';

/** How far a price is from where the graph starts, such as `+4.2%`. Empty when the start can't be a base. */
export function changeFromStart(price: number, start: number | undefined): string {
  return start !== undefined && start > 0 ? formatPercent((price / start - 1) * 100) : '';
}
