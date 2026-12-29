import { addDays } from './dates';
import type { EditResult } from './portfolio';
import type { Asset, IsoDate, Portfolio, Timestamp, Valuation } from './types';

/**
 * Things the user owns and values by hand. A value holds until the next valuation, so an asset's
 * graph moves in steps. Before its first valuation an asset counts as nothing.
 */

/** In the user's own order, then any newer ones in the order they were added. */
export function listAssets({ assets, assetOrder }: Pick<Portfolio, 'assets' | 'assetOrder'>): Asset[] {
  const placeOf = ({ id }: Asset) => {
    const place = assetOrder.indexOf(id);
    return place < 0 ? assetOrder.length : place;
  };
  return [...assets].sort((a, b) => placeOf(a) - placeOf(b) || a.enteredAt - b.enteredAt || (a.id < b.id ? -1 : 1));
}

/** One asset's valuations, oldest first. Of two on one day, the one entered later counts. */
export function valuationsOf({ valuations }: Pick<Portfolio, 'valuations'>, assetId: string): Valuation[] {
  return valuations
    .filter((valuation) => valuation.assetId === assetId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.enteredAt - b.enteredAt || (a.id < b.id ? -1 : 1));
}

export interface ValuationLine {
  valuation: Valuation;
  /** Against the valuation before it. Null for the first. */
  change: number | null;
  /** The date of the valuation before it. */
  since: IsoDate | null;
}

/** With the change each one made, newest first. */
export function valuationLines(portfolio: Pick<Portfolio, 'valuations'>, assetId: string): ValuationLine[] {
  return valuationsOf(portfolio, assetId)
    .map((valuation, index, all): ValuationLine => {
      const before = all[index - 1];
      return { valuation, change: before ? valuation.value - before.value : null, since: before?.date ?? null };
    })
    .reverse();
}

/** What all the assets are worth now. */
export function assetsNow(portfolio: Pick<Portfolio, 'assets' | 'valuations'>): number {
  return portfolio.assets.reduce((total, { id }) => total + (valuationsOf(portfolio, id).at(-1)?.value ?? 0), 0);
}

/** The assets' values replayed, so any past day can be looked up. */
export function readAssets(portfolio: Pick<Portfolio, 'assets' | 'valuations'>, onlyId?: string) {
  const histories = portfolio.assets.filter(({ id }) => onlyId === undefined || id === onlyId).map(({ id }) => valuationsOf(portfolio, id));
  const firstDate = histories.flatMap(([first]) => first?.date ?? []).sort()[0] ?? null;
  const worthOn = (date: IsoDate) => histories.reduce((total, history) => total + (history.findLast((each) => each.date <= date)?.value ?? 0), 0);
  return { firstDate, worthOn };
}

export interface AssetPoint {
  time: Timestamp;
  value: number;
}

/** One point for every day, from the start of a range (or the first valuation) to today. `onlyId` picks one asset. */
export function assetHistory(portfolio: Pick<Portfolio, 'assets' | 'valuations'>, from: IsoDate | null, today: IsoDate, onlyId?: string): AssetPoint[] {
  const { firstDate, worthOn } = readAssets(portfolio, onlyId);
  if (firstDate === null) return [];
  const points: AssetPoint[] = [];
  for (let date = from !== null && from > firstDate ? from : firstDate; date <= today; date = addDays(date, 1)) {
    points.push({ time: Date.parse(`${date}T00:00:00Z`), value: worthOn(date) });
  }
  return points;
}

/**
 * How far the assets' values have moved since a date, or since the first valuation of each. An asset
 * first valued after that date counts from its first valuation, so adding one never looks like a gain.
 */
export function assetsChange(portfolio: Pick<Portfolio, 'assets' | 'valuations'>, from: IsoDate | null): number {
  return portfolio.assets.reduce((total, { id }) => {
    const history = valuationsOf(portfolio, id);
    const start = (from === null ? undefined : history.findLast(({ date }) => date <= from)) ?? history[0];
    return total + (history.at(-1)?.value ?? 0) - (start?.value ?? 0);
  }, 0);
}

export interface AssetStart {
  asset: Asset;
  date: IsoDate;
  value: number;
}

/** When each asset first counted, and at what value. */
export function assetStarts(portfolio: Pick<Portfolio, 'assets' | 'valuations'>): AssetStart[] {
  return portfolio.assets.flatMap((asset) => {
    const [first] = valuationsOf(portfolio, asset.id);
    return first ? [{ asset, date: first.date, value: first.value }] : [];
  });
}

/** Adds or renames an asset. Two with one name couldn't be told apart. */
export function saveAsset(portfolio: Portfolio, asset: Asset): EditResult {
  const isTaken = portfolio.assets.some(({ id, name }) => id !== asset.id && name.toLowerCase() === asset.name.toLowerCase());
  if (isTaken) return { ok: false, problem: `You already have an asset called ${asset.name}.` };
  return { ok: true, portfolio: { ...portfolio, assets: [...portfolio.assets.filter(({ id }) => id !== asset.id), asset] } };
}

/**
 * Its valuations stay behind, out of every total. If another device valued the asset in the meantime, the user is
 * asked which was meant, and the asset must then be able to come back with its whole history.
 */
export function deleteAsset(portfolio: Portfolio, assetId: string): Portfolio {
  return { ...portfolio, assets: portfolio.assets.filter(({ id }) => id !== assetId) };
}

export function moveAsset(portfolio: Portfolio, assetId: string, steps: number): Portfolio {
  const order = listAssets(portfolio).map(({ id }) => id);
  const from = order.indexOf(assetId);
  const to = from + steps;
  if (from < 0 || steps === 0 || to < 0 || to >= order.length) return portfolio;
  order.splice(from, 1);
  order.splice(to, 0, assetId);
  return { ...portfolio, assetOrder: order };
}

/**
 * Adds a valuation, or replaces the one with the same id. The asset counts as changed too, so if another
 * device deleted it without seeing this valuation, the user is asked instead of losing it.
 */
export function saveValuation(portfolio: Portfolio, valuation: Valuation): Portfolio {
  if (!portfolio.assets.some(({ id }) => id === valuation.assetId)) return portfolio;
  return {
    ...portfolio,
    assets: portfolio.assets.map((asset) => (asset.id === valuation.assetId ? { ...asset } : asset)),
    valuations: [...portfolio.valuations.filter(({ id }) => id !== valuation.id), valuation],
  };
}

export function deleteValuation(portfolio: Portfolio, valuationId: string): Portfolio {
  return { ...portfolio, valuations: portfolio.valuations.filter(({ id }) => id !== valuationId) };
}
