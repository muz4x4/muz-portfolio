import { describe, expect, it } from 'vitest';
import { readValuationEntry, unusualBeside } from './assetEntry';
import { assetHistory, assetsChange, assetsNow, assetStarts, deleteAsset, deleteValuation, listAssets, moveAsset, saveAsset, saveValuation, valuationLines, valuationsOf } from './assets';
import { EMPTY_PORTFOLIO } from './portfolio';
import { currentPoint, dailyHistory, splitProfit } from './portfolioHistory';
import type { Portfolio, Valuation } from './types';

const add = (portfolio: Portfolio, id: string, name = id, enteredAt = 1): Portfolio => {
  const result = saveAsset(portfolio, { id, name, enteredAt });
  if (!result.ok) throw new Error(result.problem);
  return result.portfolio;
};
const valued = (portfolio: Portfolio, assetId: string, date: string, value: number, more: Partial<Valuation> = {}) =>
  saveValuation(portfolio, { id: `${assetId} ${date}`, assetId, date, value, comment: null, enteredAt: 1, ...more });

/** A flat worth $1,000, then $1,200, then $1,100, and a car worth $50. */
const flat = valued(valued(valued(add(EMPTY_PORTFOLIO, 'flat'), 'flat', '2026-03-01', 1_100), 'flat', '2026-01-01', 1_000), 'flat', '2026-02-01', 1_200);
const both = valued(add(flat, 'car', 'Car', 2), 'car', '2026-02-10', 50);
const noPrices = { quoteOf: () => undefined, rateOf: () => null, rateOn: () => null, historyOf: () => null };
const at = (date: string) => Date.parse(`${date}T00:00:00Z`);

describe('valuations', () => {
  it('list newest first, each with its change, whatever order they were entered in', () => {
    expect(valuationLines(flat, 'flat').map(({ valuation, change, since }) => [valuation.date, valuation.value, change, since])).toEqual([
      ['2026-03-01', 1_100, -100, '2026-02-01'], ['2026-02-01', 1_200, 200, '2026-01-01'], ['2026-01-01', 1_000, null, null],
    ]);
  });
  it('count the one entered later when two share a day', () => {
    const twice = valued(both, 'car', '2026-02-10', 60, { id: 'again', enteredAt: 2 });
    expect(assetsNow(twice)).toBe(1_160);
  });
  it('replace the one with the same id, and delete', () => {
    const corrected = valued(flat, 'flat', '2026-03-01', 1_150);
    expect(corrected.valuations).toHaveLength(3);
    expect(assetsNow(corrected)).toBe(1_150);
    expect(assetsNow(deleteValuation(corrected, 'flat 2026-03-01'))).toBe(1_200);
  });
  it('are refused for an asset that isn’t there', () => expect(valued(flat, 'gone', '2026-01-01', 5)).toBe(flat));
});

describe('assets', () => {
  it('add up to what they are worth now, and one without a valuation adds nothing', () => {
    expect(assetsNow(both)).toBe(1_150);
    expect(assetsNow(add(both, 'boat'))).toBe(1_150);
    expect(assetsNow(EMPTY_PORTFOLIO)).toBe(0);
  });
  it('can’t share a name', () => {
    expect(saveAsset(both, { id: 'x', name: 'CAR', enteredAt: 3 }).ok).toBe(false);
    expect(saveAsset(both, { id: 'car', name: 'CAR', enteredAt: 2 }).ok).toBe(true);
  });
  it('keep their history when renamed, and their place in the order', () => {
    const renamed = add(moveAsset(both, 'car', -1), 'car', 'Van', 2);
    expect(listAssets(renamed).map(({ name }) => name)).toEqual(['Van', 'flat']);
    expect(valuationsOf(renamed, 'car')).toHaveLength(1);
  });
  it('move only within the list, and new ones go last', () => {
    expect(moveAsset(both, 'flat', -1)).toBe(both);
    expect(moveAsset(both, 'car', 1)).toBe(both);
    expect(listAssets(add(moveAsset(both, 'car', -1), 'boat', 'Boat', 3)).map(({ id }) => id)).toEqual(['car', 'flat', 'boat']);
  });
  it('leave every total once deleted, now and in the past', () => {
    const without = deleteAsset(both, 'flat');
    expect(assetsNow(without)).toBe(50);
    expect(assetHistory(without, null, '2026-02-11').map(({ value }) => value)).toEqual([50, 50]);
  });
});

describe('the value over time', () => {
  it('holds each value until the next, and starts with the first', () => {
    const points = assetHistory(both, '2026-01-30', '2026-02-11');
    expect(points[0]).toEqual({ time: at('2026-01-30'), value: 1_000 });
    expect(points.map(({ value }) => value)).toEqual([1_000, 1_000, ...Array<number>(9).fill(1_200), 1_250, 1_250]);
    expect(assetHistory(both, null, '2026-02-11', 'car')).toHaveLength(2);
    expect(assetHistory(add(EMPTY_PORTFOLIO, 'boat'), null, '2026-02-11')).toEqual([]);
  });
  it('never counts adding an asset as a gain', () => {
    expect(assetsChange(both, '2026-02-01')).toBe(-100);
    expect(assetsChange(both, '2026-01-15')).toBe(100);
    expect(assetsChange(both, null)).toBe(100);
    expect(assetsChange(both, '2025-01-01')).toBe(100);
    expect(assetStarts(both).map(({ asset, date, value }) => [asset.id, date, value])).toEqual([['flat', '2026-01-01', 1_000], ['car', '2026-02-10', 50]]);
  });
});

describe('beside the portfolio', () => {
  const invested: Portfolio = {
    ...both, cashFileOn: '2026-02-04',
    movements: [{ id: 'm', kind: 'money-in', amount: 500, date: '2026-02-03', note: null, reference: null, source: 'file', enteredAt: 1 }],
  };
  it('adds to the total, and never to the portfolio’s value or profit', () => {
    const now = currentPoint(invested, noPrices, at('2026-03-02'));
    expect(now).toMatchObject({ value: 500, assets: 1_150, total: 1_650, profit: 0 });
    expect(splitProfit(invested, now).total).toBe(0);
  });
  it('starts the total at the first valuation, and the portfolio at its first record', () => {
    const total = dailyHistory(invested, noPrices, null, '2026-02-12', true).points;
    expect(total[0]).toMatchObject({ time: at('2026-01-01'), value: 0, total: 1_000 });
    expect(total.at(-1)).toMatchObject({ value: 500, assets: 1_250, total: 1_750 });
    expect(dailyHistory(invested, noPrices, null, '2026-02-12').points[0]).toMatchObject({ time: at('2026-02-03'), value: 500 });
  });
  it('gives the portfolio no history of its own when there are only assets', () => {
    expect(dailyHistory(both, noPrices, null, '2026-02-12').points).toEqual([]);
    expect(dailyHistory(both, noPrices, null, '2026-02-12', true).points[0]?.total).toBe(1_000);
  });
});

describe('the form', () => {
  const entry = { value: '$400,000', date: '2026-01-05', comment: '  Online estimate ' };
  it('reads what was typed', () => {
    expect(readValuationEntry(entry, '2026-01-05')).toEqual({ ok: true, values: { value: 400_000, date: '2026-01-05', comment: 'Online estimate' } });
    expect(readValuationEntry({ ...entry, value: '0', comment: ' ' }, '2026-01-05')).toMatchObject({ values: { value: 0, comment: null } });
  });
  it.each([[{ value: '' }, 'value'], [{ value: '-5' }, 'value'], [{ value: '40,00' }, 'value'], [{ date: '' }, 'date'], [{ date: '2026-01-06' }, 'date']])('refuses %o', (wrong, field) => {
    const result = readValuationEntry({ ...entry, ...wrong }, '2026-01-05');
    expect(result.ok ? [] : Object.keys(result.problems)).toEqual([field]);
  });
  it('asks about a value far from the one before it', () => {
    const others = valuationsOf(flat, 'flat');
    const beside = (value: number, date: string) => unusualBeside({ value, date }, others)?.date;
    expect(beside(11_000, '2026-04-01')).toBe('2026-03-01');
    expect(beside(110, '2026-04-01')).toBe('2026-03-01');
    expect(beside(1_300, '2026-04-01')).toBeUndefined();
    expect(beside(10_000, '2025-12-01')).toBe('2026-01-01');
    expect(beside(0, '2026-04-01')).toBe('2026-03-01');
    expect(unusualBeside({ value: 5, date: '2026-01-01' }, [])).toBeNull();
  });
});
