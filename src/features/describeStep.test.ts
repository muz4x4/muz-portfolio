import { expect, it } from 'vitest';
import { addToWatchlist, createInstrument, deleteAsset, deleteTrade, deleteValuation, moveAsset, saveAsset, saveValuation, EMPTY_PORTFOLIO, moveInWatchlist, saveSplit, saveTrade, setTypedPrice, typeCash, type EditResult, type Trade } from '../domain';
import { MASK } from '../ui';
import { describeStep } from './describeStep';

const demo = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const other = createInstrument('stock', 'DEMO2', 'Demo Company 2', 'USD');
const buy: Trade = { id: 'a', instrumentId: demo.id, side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: null, source: 'file', enteredAt: 1 };
const must = (result: EditResult) => {
  if (!result.ok) throw new Error(result.problem);
  return result.portfolio;
};
const start = must(saveTrade(EMPTY_PORTFOLIO, demo, buy));

it('names one trade, whatever happened to it', () => {
  expect(describeStep(EMPTY_PORTFOLIO, start, false)).toBe('Added: Bought 100 DEMO1');
  expect(describeStep(start, must(saveTrade(start, demo, { ...buy, units: 110 })), false)).toBe('Changed: Bought 100 DEMO1, now 110');
  expect(describeStep(start, must(deleteTrade(start, 'a')), false)).toBe('Deleted: Bought 100 DEMO1');
  expect(describeStep(EMPTY_PORTFOLIO, start, true)).toBe(`Added: Bought ${MASK} DEMO1`);
});

it.each([[10, 1, '10-for-1 split'], [1, 10, '1-for-10 reverse split']])('names a %i-for-%i split', (newUnits, oldUnits, words) => {
  const split = must(saveSplit(start, { id: 's', instrumentId: demo.id, date: '2026-01-06', newUnits, oldUnits, enteredAt: 1 }));
  expect(describeStep(start, split, false)).toBe(`Added: DEMO1 ${words}`);
  expect(describeStep(split, start, false)).toBe(`Deleted: DEMO1 ${words}`);
});

it('counts what a file brought in', () => {
  const loaded = {
    ...must(saveTrade(start, demo, { ...buy, id: 'b' })),
    movements: [{ id: 'm', kind: 'money-in' as const, amount: 500, date: '2026-01-01', note: null, reference: null, source: 'file' as const, enteredAt: 1 }],
  };
  expect(describeStep(EMPTY_PORTFOLIO, loaded, false)).toBe('2 trades added. Added money in or out: $500.00');
});

it('covers cash, the watchlist and typed prices', () => {
  expect(describeStep(start, typeCash(start, { id: 'c', balance: 1234.5, enteredAt: 1, note: null }), false)).toBe('Cash set to $1,234.50');
  const watched = addToWatchlist(addToWatchlist(start, demo), other);
  expect(describeStep(start, watched, false)).toBe('Watching DEMO1, DEMO2');
  expect(describeStep(watched, moveInWatchlist(watched, other.id, -1), false)).toBe('Watchlist put in a new order');
  expect(describeStep(start, setTypedPrice(start, demo.id, { price: 2, enteredAt: 1 }), false)).toBe('Price typed for DEMO1');
});

it('covers assets and valuations, and never calls a new valuation a rename', () => {
  const car = must(saveAsset(start, { id: 'car', name: 'Car', enteredAt: 1 }));
  const worth = (value: number) => ({ id: 'v', assetId: 'car', date: '2026-01-05', value, comment: null, enteredAt: 1 });
  const valued = saveValuation(car, worth(5000));
  expect(describeStep(start, valued, false)).toBe('Added asset: Car');
  expect(describeStep(car, valued, false)).toMatch(/^Valued Car \$5,000, .*2026$/);
  expect(describeStep(valued, saveValuation(valued, worth(4000)), false)).toMatch(/^Changed valuation: Car \$4,000/);
  expect(describeStep(valued, deleteValuation(valued, 'v'), false)).toMatch(/^Deleted valuation: Car \$5,000/);
  expect(describeStep(valued, must(saveAsset(valued, { id: 'car', name: 'Van', enteredAt: 1 })), false)).toBe('Renamed Car to Van');
  expect(describeStep(valued, deleteAsset(valued, 'car'), false)).toBe('Deleted asset: Car');
  const two = must(saveAsset(valued, { id: 'van', name: 'Van', enteredAt: 2 }));
  expect(describeStep(two, moveAsset(two, 'van', -1), false)).toBe('Assets put in a new order');
  expect(describeStep(car, valued, true)).not.toMatch(/5,000/);
});
