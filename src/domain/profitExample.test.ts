import { expect, it } from 'vitest';
import { brokerCheck } from './brokerCheck';
import { createInstrument } from './instrument';
import { EMPTY_PORTFOLIO } from './portfolio';
import { currentPoint, splitProfit } from './portfolioHistory';
import { summarise, type MarketView } from './portfolioSummary';
import type { Trade } from './types';

/** The example on the help page. If this changes, the help is wrong. */
it('gives the profits that the help page explains', () => {
  const stock = createInstrument('stock', 'DEMO1', 'Demo Company 1', 'USD');
  const trade = (id: string, side: Trade['side'], units: number, priceEach: number, totalHome: number): Trade =>
    ({ id, instrumentId: stock.id, side, units, priceEach, totalHome, date: `2026-01-0${id}`, reference: null, source: 'typed', enteredAt: Number(id) });
  const portfolio = {
    ...EMPTY_PORTFOLIO,
    instruments: { [stock.id]: stock },
    trades: [trade('5', 'buy', 100, 10, 1_500), trade('6', 'sell', 40, 12, 720)],
  };
  const market: MarketView = {
    quoteOf: () => ({ price: 12, previousClose: null, time: 0, delivery: 'live', extended: null }),
    rateOf: (currency) => (currency === 'AUD' ? 1 : 1.4),
    rateOn: () => null,
    historyOf: () => null,
  };

  const { sold, held, total } = splitProfit(portfolio, currentPoint(portfolio, market, Date.UTC(2026, 1, 1)));
  const { profit, difference } = brokerCheck(summarise(portfolio, market, 'ALL', '2026-02-01').holdings, market);

  expect([sold, held, total, profit, difference].map((amount) => Math.round(amount * 100) / 100)).toEqual([120, 108, 228, 168, -60]);
});
