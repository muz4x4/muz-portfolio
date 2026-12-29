import { expect, it } from 'vitest';
import { listUserChanges, putBack } from './brokerTrades';
import { createInstrument } from './instrument';
import { deleteTrade, EMPTY_PORTFOLIO, saveTrade, type EditResult } from './portfolio';
import type { Portfolio, Trade } from './types';

const demo = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const buy: Trade = { id: 'a', instrumentId: demo.id, side: 'buy', units: 100, priceEach: 10, totalHome: 1500, date: '2026-01-05', reference: 'X1001~1001', source: 'file', enteredAt: 1 };
const must = (result: EditResult): Portfolio => {
  if (!result.ok) throw new Error(result.problem);
  return result.portfolio;
};
const start = must(saveTrade(EMPTY_PORTFOLIO, demo, buy));

it('keeps the broker’s figures through any number of corrections, and puts them back', () => {
  const once = must(saveTrade(start, demo, { ...buy, units: 110 }));
  const twice = must(saveTrade(once, demo, { ...(once.trades[0] as Trade), units: 120, totalHome: 1600 }));
  expect(listUserChanges(twice)).toMatchObject([{ broker: { units: 100, totalHome: 1500 }, yours: { units: 120, totalHome: 1600 } }]);
  expect(must(putBack(twice, 'a'))).toEqual(start);
});

it('forgets the change when the user types the broker’s figures again', () => {
  const corrected = must(saveTrade(start, demo, { ...buy, units: 110 }));
  expect(must(saveTrade(corrected, demo, { ...(corrected.trades[0] as Trade), units: 100 }))).toEqual(start);
});

it('puts back a deleted trade as the broker gave it, with its stock', () => {
  const corrected = must(saveTrade(start, demo, { ...buy, units: 110 }));
  const gone = must(deleteTrade(corrected, 'a'));
  expect(gone.instruments).toEqual({});
  expect(listUserChanges(gone)).toMatchObject([{ broker: { units: 100 }, yours: null }]);
  expect(must(putBack(gone, 'a'))).toEqual(start);
});

it('lists nothing for typed trades, or for a deleted one that a file brought back', () => {
  const typed = must(saveTrade(EMPTY_PORTFOLIO, demo, { ...buy, source: 'typed' }));
  expect(listUserChanges(must(saveTrade(typed, demo, { ...buy, source: 'typed', units: 5 })))).toEqual([]);
  expect(must(deleteTrade(typed, 'a')).removedTrades).toEqual({});
  const gone = must(deleteTrade(start, 'a'));
  expect(listUserChanges({ ...gone, ...must(saveTrade(gone, demo, { ...buy, id: 'b', reference: '1001~1001' })) })).toEqual([]);
});

it('refuses to put back what the other trades no longer allow', () => {
  const more = must(saveTrade(start, demo, { ...buy, units: 200 }));
  const sold = must(saveTrade(more, demo, { ...buy, id: 's', side: 'sell', units: 150, date: '2026-01-06', reference: null, source: 'typed' }));
  expect(putBack(sold, 'a')).toMatchObject({ ok: false });
});
