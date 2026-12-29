// @vitest-environment jsdom
import { act, renderHook, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { addToWatchlist, createInstrument, EMPTY_PORTFOLIO, exchangeTime, saveSplit, splitId, type Portfolio } from '../domain';
import { useIntraday } from './useIntraday';

const stock = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
const watched = addToWatchlist(EMPTY_PORTFOLIO, stock);
const points = [{ time: exchangeTime('2026-01-05', 15, 0), price: 100 }, { time: exchangeTime('2026-01-06', 10, 0), price: 10 }];
const prices = { currency: 'USD' as const, points, savedAt: 1, isFresh: true };

let portfolio: Portfolio = watched;
const market = {
  savedIntraday: () => Promise.resolve(prices),
  rates: { latest: { version: () => 1 } },
  inOwnCurrency: () => (portfolio.splits.length === 0 ? points : points.map((point) => ({ ...point, price: 10 }))),
};
const workspace = { market };
vi.mock('./hooks', () => ({ useMarketVersion: () => 1, usePortfolio: () => portfolio, useWorkspace: () => workspace }));

it('puts a graph that is already open into today’s units as soon as a split is added', async () => {
  const wanted = [stock];
  const { result, rerender } = renderHook(() => useIntraday(wanted, 5));
  const shown = () => result.current.points.get(stock.id)?.map(({ price }) => price);
  await waitFor(() => expect(shown()).toEqual([100, 10]));

  const added = saveSplit(watched, { id: splitId(stock.id, '2026-01-06'), instrumentId: stock.id, date: '2026-01-06', newUnits: 10, oldUnits: 1, enteredAt: 1 });
  if (!added.ok) throw new Error(added.problem);
  portfolio = added.portfolio;
  act(() => { rerender(); });
  expect(shown()).toEqual([10, 10]);
});
